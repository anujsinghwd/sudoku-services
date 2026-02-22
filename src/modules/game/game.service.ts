import { Game } from "./game.model";
import { User } from "../user/user.model";
import { CreateGameDTO, MakeMoveDTO } from "./game.types";
import { generateSudokuBoard } from "../../utils/generateSudoku";
import { redis } from "../../config/redis";
import { calculateElo } from "../../utils/elo";
import logger from "../../utils/logger";

const getRedisGameKey = (gameId: string) => `game:${gameId}`;

// Check if a 9x9 board is fully filled (no zeros)
const isBoardComplete = (board: number[][]): boolean => {
    return board.every((row) => row.every((cell) => cell !== 0));
};

/**
 * Create a new game between two players
 */
export const createGame = async (
    creatorId: string,
    data: CreateGameDTO
) => {
    const { opponentId, difficulty, isPrivate = false } = data;

    const { board, solution } = generateSudokuBoard(difficulty);

    // Get both players' current ratings
    const [creator, opponent] = await Promise.all([
        User.findById(creatorId).select("rating"),
        User.findById(opponentId).select("rating"),
    ]);

    if (!creator || !opponent) {
        throw Object.assign(new Error("One or both players not found"), { statusCode: 404 });
    }

    const game = await Game.create({
        players: [
            { userId: creatorId, ratingBefore: creator.rating },
            { userId: opponentId, ratingBefore: opponent.rating },
        ],
        difficulty,
        board,
        solution,
        currentState: board,
        status: "waiting",
        isPrivate,
    });

    // Cache in Redis (24h TTL)
    await redis.set(getRedisGameKey(game.id), JSON.stringify(game.toJSON()), "EX", 86400);

    logger.info(`Game created: ${game.id} | Players: ${creatorId} vs ${opponentId} | Difficulty: ${difficulty}`);

    return game;
};

/**
 * Mark game as active when both players have joined the room
 */
export const activateGame = async (gameId: string) => {
    const redisKey = getRedisGameKey(gameId);
    let gameData: any;

    const gameStr = await redis.get(redisKey);
    if (gameStr) {
        gameData = JSON.parse(gameStr);
    } else {
        const dbGame = await Game.findById(gameId);
        if (!dbGame) throw Object.assign(new Error("Game not found"), { statusCode: 404 });
        gameData = dbGame.toJSON();
    }

    if (gameData.status !== "waiting") return gameData;

    gameData.status = "active";
    gameData.startedAt = new Date().toISOString();

    await redis.set(redisKey, JSON.stringify(gameData), "EX", 86400);
    await Game.findByIdAndUpdate(gameId, { status: "active", startedAt: new Date() });

    return gameData;
};

/**
 * Process a player's move. Returns move result and whether game is now complete.
 */
export const makeMove = async (
    gameId: string,
    userId: string,
    data: MakeMoveDTO
) => {
    const { row, col, value } = data;
    const redisKey = getRedisGameKey(gameId);

    const gameStr = await redis.get(redisKey);
    let gameData: any;

    if (!gameStr) {
        const dbGame = await Game.findById(gameId);
        if (!dbGame) throw Object.assign(new Error("Game not found"), { statusCode: 404 });
        gameData = dbGame.toJSON();
    } else {
        gameData = JSON.parse(gameStr);
    }

    if (gameData.status !== "active") {
        throw Object.assign(new Error("Game is not active"), { statusCode: 400 });
    }

    const player = gameData.players.find(
        (p: any) => p?.userId?.toString() === userId
    );

    if (!player) {
        throw Object.assign(new Error("Unauthorized: not a player in this game"), { statusCode: 403 });
    }

    if (player.completed) {
        throw Object.assign(new Error("You have already completed the board"), { statusCode: 400 });
    }

    if (gameData.currentState[row][col] !== 0) {
        throw Object.assign(new Error("Cell is already filled"), { statusCode: 400 });
    }

    const correct = gameData.solution[row][col] === value;

    if (correct) {
        gameData.currentState[row][col] = value;
        player.score += 10;
    } else {
        player.mistakes += 1;
        player.score = Math.max(0, player.score - 2); // Penalty for mistakes
    }

    // Track move
    gameData.moves = gameData.moves || [];
    gameData.moves.push({ userId, row, col, value, correct, timestamp: new Date() });

    // Check if this player has completed the board
    let playerCompleted = false;
    if (correct && isBoardComplete(gameData.currentState)) {
        player.completed = true;
        player.completedAt = new Date().toISOString();
        playerCompleted = true;
    }

    // Update Redis
    await redis.set(redisKey, JSON.stringify(gameData), "EX", 86400);

    return {
        correct,
        score: player.score,
        mistakes: player.mistakes,
        playerCompleted,
    };
};

/**
 * Complete the game — calculate ELO, update DB, clean Redis
 */
export const completeGame = async (
    gameId: string,
    winnerId: string | null // null = draw/abandon
) => {
    const redisKey = getRedisGameKey(gameId);
    const gameStr = await redis.get(redisKey);
    let gameData: any;

    if (gameStr) {
        gameData = JSON.parse(gameStr);
    } else {
        const dbGame = await Game.findById(gameId);
        if (!dbGame) throw Object.assign(new Error("Game not found"), { statusCode: 404 });
        gameData = dbGame.toJSON();
    }

    if (gameData.status === "completed" || gameData.status === "abandoned") {
        return Game.findById(gameId);
    }

    const endedAt = new Date();
    const startedAt = gameData.startedAt ? new Date(gameData.startedAt) : endedAt;
    const duration = Math.round((endedAt.getTime() - startedAt.getTime()) / 1000);

    const isAbandoned = winnerId === null;
    const status = isAbandoned ? "abandoned" : "completed";

    // Update ELO ratings if a winner exists
    let eloUpdates: any[] = [];
    if (winnerId && gameData.players.length === 2) {
        const winner = gameData.players.find((p: any) => p.userId?.toString() === winnerId);
        const loser = gameData.players.find((p: any) => p.userId?.toString() !== winnerId);

        if (winner && loser) {
            const elo = calculateElo(winner.ratingBefore || 1200, loser.ratingBefore || 1200);

            winner.ratingAfter = elo.newWinnerRating;
            winner.ratingDelta = elo.winnerDelta;
            loser.ratingAfter = elo.newLoserRating;
            loser.ratingDelta = elo.loserDelta;

            // Persist rating changes + game stats to User documents
            eloUpdates = [
                User.findByIdAndUpdate(winner.userId, {
                    rating: elo.newWinnerRating,
                    $inc: { gamesPlayed: 1, gamesWon: 1, winStreak: 1 },
                }),
                User.findByIdAndUpdate(loser.userId, {
                    rating: elo.newLoserRating,
                    $inc: { gamesPlayed: 1 },
                    $set: { winStreak: 0 },
                }),
            ];
        }
    }

    const [updatedGame] = await Promise.all([
        Game.findByIdAndUpdate(
            gameId,
            {
                currentState: gameData.currentState,
                moves: gameData.moves,
                players: gameData.players,
                status,
                winner: winnerId,
                endedAt,
                duration,
            },
            { new: true }
        ).populate("players.userId", "username rating avatarUrl"),
        ...eloUpdates,
    ]);

    // Remove from Redis
    await redis.del(redisKey);

    logger.info(
        `Game completed: ${gameId} | Winner: ${winnerId || "none"} | Duration: ${duration}s`
    );

    return updatedGame;
};

/**
 * Abandon a game (e.g., when a player disconnects and grace period expires)
 */
export const abandonGame = async (gameId: string, disconnectedUserId: string) => {
    const redisKey = getRedisGameKey(gameId);
    const gameStr = await redis.get(redisKey);
    if (!gameStr) return null;

    const gameData = JSON.parse(gameStr);
    if (gameData.status !== "active") return null;

    // The remaining player wins
    const winner = gameData.players.find(
        (p: any) => p.userId?.toString() !== disconnectedUserId
    );

    return completeGame(gameId, winner?.userId?.toString() || null);
};

/**
 * Get a single game by ID (REST endpoint)
 */
export const getGameById = async (gameId: string) => {
    const redisKey = getRedisGameKey(gameId);
    const gameStr = await redis.get(redisKey);

    if (gameStr) {
        return JSON.parse(gameStr);
    }

    return Game.findById(gameId).populate("players.userId", "username rating avatarUrl");
};

/**
 * Get a user's game history (paginated)
 */
export const getUserGameHistory = async (
    userId: string,
    page: number = 1,
    limit: number = 20
) => {
    const skip = (page - 1) * limit;

    const [games, total] = await Promise.all([
        Game.find({ "players.userId": userId, status: { $in: ["completed", "abandoned"] } })
            .select("-board -solution -currentState -moves")
            .populate("players.userId", "username rating avatarUrl")
            .populate("winner", "username rating avatarUrl")
            .sort({ endedAt: -1 })
            .skip(skip)
            .limit(limit),
        Game.countDocuments({ "players.userId": userId, status: { $in: ["completed", "abandoned"] } }),
    ]);

    return {
        games,
        pagination: { total, page, limit, pages: Math.ceil(total / limit) },
    };
};
