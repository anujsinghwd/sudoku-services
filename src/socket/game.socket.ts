import { Server } from "socket.io";
import { AuthenticatedSocket } from "./middleware";
import { makeMove, activateGame, completeGame, abandonGame, getGameById } from "../modules/game/game.service";
import { redis } from "../config/redis";
import logger from "../utils/logger";

const RECONNECT_GRACE_MS = 30_000; // 30 seconds
const getGraceKey = (userId: string, gameId: string) => `grace:${gameId}:${userId}`;
const getGameRoomKey = (gameId: string) => `room:${gameId}:players`;

export const registerGameHandlers = (socket: AuthenticatedSocket, io: Server) => {
    const userId = socket.user!.id;

    /**
     * Join a game room. Track connected players.
     * Emits `playerJoined` and `gameStart` when both players are in the room.
     */
    socket.on("joinGame", async ({ gameId }) => {
        if (!gameId) return;

        try {
            // Cancel any active grace period for this user in this game
            const graceKey = getGraceKey(userId, gameId);
            const graceTimer = await redis.get(graceKey);
            if (graceTimer) {
                await redis.del(graceKey);
                logger.info(`User ${userId} reconnected to game ${gameId} — grace period cancelled`);
            }

            socket.join(gameId);
            logger.info(`User ${userId} joined game room ${gameId}`);

            // Track players in the room using Redis set
            const roomKey = getGameRoomKey(gameId);
            await redis.sadd(roomKey, userId);
            await redis.expire(roomKey, 86400);

            const connectedCount = await redis.scard(roomKey);

            // Notify others that this player joined
            socket.to(gameId).emit("playerJoined", {
                userId,
                connectedPlayers: connectedCount,
            });

            // If both players are now in the room, activate the game and emit gameStart
            if (connectedCount >= 2) {
                const gameData = await activateGame(gameId);
                io.to(gameId).emit("gameStart", {
                    gameId,
                    board: gameData.board,
                    difficulty: gameData.difficulty,
                    players: gameData.players,
                    startedAt: gameData.startedAt,
                });
            } else {
                // Only one player — resync their game state
                const gameData = await getGameById(gameId);
                if (gameData) {
                    socket.emit("gameState", {
                        gameId,
                        board: gameData.board,
                        currentState: gameData.currentState,
                        difficulty: gameData.difficulty,
                        players: gameData.players,
                        status: gameData.status,
                    });
                }
                socket.emit("waitingForOpponent", { message: "Waiting for opponent to join..." });
            }
        } catch (err: any) {
            socket.emit("gameError", { message: err.message });
        }
    });

    /**
     * Process a player's move.
     * Broadcasts `moveMade` to the entire room.
     * If move completes the board, emits `playerCompleted`.
     * If it's a 1v1 and winner is determined, emits `gameOver`.
     */
    socket.on("makeMove", async ({ gameId, row, col, value }) => {
        try {
            if (!socket.user) throw new Error("Unauthenticated socket");

            const result = await makeMove(gameId, userId, { row, col, value });

            io.to(gameId).emit("moveMade", {
                userId,
                row,
                col,
                value,
                correct: result.correct,
                score: result.score,
                mistakes: result.mistakes,
            });

            // If this player just completed the board
            if (result.playerCompleted) {
                io.to(gameId).emit("playerCompleted", {
                    userId,
                    score: result.score,
                    mistakes: result.mistakes,
                });

                // Complete the game — this player wins
                const finalGame = await completeGame(gameId, userId);

                // Find ELO delta for broadcast
                const winnerPlayer = (finalGame as any)?.players?.find(
                    (p: any) => p.userId?._id?.toString() === userId || p.userId?.toString() === userId
                );
                const loserPlayer = (finalGame as any)?.players?.find(
                    (p: any) => p.userId?._id?.toString() !== userId && p.userId?.toString() !== userId
                );

                io.to(gameId).emit("gameOver", {
                    winnerId: userId,
                    players: finalGame?.get ? (finalGame as any).players : (finalGame as any)?.players,
                    winnerRatingDelta: winnerPlayer?.ratingDelta ?? 0,
                    loserRatingDelta: loserPlayer?.ratingDelta ?? 0,
                    duration: (finalGame as any)?.duration,
                });

                // Clean up room tracker
                await redis.del(getGameRoomKey(gameId));
            }
        } catch (error: any) {
            socket.emit("moveError", { message: error.message });
        }
    });

    /**
     * Player surrenders — opponent wins.
     */
    socket.on("surrender", async ({ gameId }) => {
        try {
            if (!gameId) return;

            const gameStr = await redis.get(`game:${gameId}`);
            if (!gameStr) return;

            const gameData = JSON.parse(gameStr);
            const opponent = gameData.players.find(
                (p: any) => p.userId?.toString() !== userId
            );

            if (!opponent) return;

            const finalGame = await completeGame(gameId, opponent.userId.toString());

            io.to(gameId).emit("gameOver", {
                winnerId: opponent.userId.toString(),
                reason: "surrender",
                players: (finalGame as any)?.players,
                duration: (finalGame as any)?.duration,
            });

            await redis.del(getGameRoomKey(gameId));
        } catch (err: any) {
            socket.emit("gameError", { message: err.message });
        }
    });

    /**
     * In-game chat message relay
     */
    socket.on("chatMessage", ({ gameId, message }) => {
        if (!gameId || !message || typeof message !== "string") return;

        const sanitized = message.trim().slice(0, 200); // max 200 chars
        if (!sanitized) return;

        io.to(gameId).emit("chatMessage", {
            userId,
            message: sanitized,
            timestamp: new Date().toISOString(),
        });
    });

    /**
     * Request a rematch after game ends
     */
    socket.on("requestRematch", ({ gameId, difficulty }) => {
        socket.to(gameId).emit("rematchRequested", {
            fromUserId: userId,
            gameId,
            difficulty,
        });
    });

    /**
     * Accept rematch — creates a new game and notifies both players
     */
    socket.on("acceptRematch", async ({ gameId, opponentId, difficulty }) => {
        try {
            const { createGame } = await import("../modules/game/game.service");
            const newGame = await createGame(userId, { opponentId, difficulty });

            io.to(userId).to(opponentId).emit("matchFound", {
                gameId: newGame._id,
                opponentId,
                isRematch: true,
            });
        } catch (err: any) {
            socket.emit("gameError", { message: err.message });
        }
    });

    /**
     * Handle disconnecting — start grace period before abandoning
     */
    socket.on("disconnecting", async () => {
        const gameRooms = [...socket.rooms].filter(
            (room) => room !== socket.id && room !== userId
        );

        for (const gameId of gameRooms) {
            // Notify opponent
            socket.to(gameId).emit("opponentDisconnected", {
                userId,
                reconnectWindowMs: RECONNECT_GRACE_MS,
            });

            // Set a grace period in Redis
            const graceKey = getGraceKey(userId, gameId);
            await redis.set(graceKey, gameId, "PX", RECONNECT_GRACE_MS);

            // Schedule abandonment after grace period
            setTimeout(async () => {
                const stillGrace = await redis.get(graceKey);
                if (stillGrace) {
                    logger.info(`Grace expired for ${userId} in game ${gameId} — abandoning`);
                    await redis.del(graceKey);
                    await redis.srem(getGameRoomKey(gameId), userId);

                    const finalGame = await abandonGame(gameId, userId);
                    if (finalGame) {
                        io.to(gameId).emit("gameOver", {
                            winnerId: (finalGame as any)?.winner?.toString(),
                            reason: "disconnect",
                            players: (finalGame as any)?.players,
                        });
                        await redis.del(getGameRoomKey(gameId));
                    }
                }
            }, RECONNECT_GRACE_MS);
        }
    });
};
