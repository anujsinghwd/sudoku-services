import { redis } from "../../config/redis";
import { createGame } from "../game/game.service";
import { getQueueKey } from "../../utils/helpers";
import logger from "../../utils/logger";

const RATING_TOLERANCE_BASE = 100;
const RATING_TOLERANCE_MAX = 400;
const TOLERANCE_INCREASE_PER_20S = 50;
const QUEUE_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes

const getTimestampKey = (difficulty: string) => `matchmaking:ts:${difficulty}`;

export const joinQueue = async (
    userId: string,
    rating: number,
    difficulty: string
) => {
    const queueKey = getQueueKey(difficulty);
    const tsKey = getTimestampKey(difficulty);

    // Check if already in queue
    const existing = await redis.zscore(queueKey, userId);
    if (existing) {
        throw Object.assign(new Error("Already in matchmaking queue"), { statusCode: 409 });
    }

    const now = Date.now();

    // Find a match with dynamic rating tolerance based on opponent's wait time
    const allCandidates = await redis.zrangebyscore(queueKey, "-inf", "+inf");

    let matchedOpponentId: string | null = null;

    for (const candidateId of allCandidates) {
        if (candidateId === userId) continue;

        // Get how long this candidate has been waiting
        const joinTs = await redis.hget(tsKey, candidateId);
        const waitMs = joinTs ? now - parseInt(joinTs, 10) : 0;
        const waitIntervals = Math.floor(waitMs / 20_000);
        const tolerance = Math.min(
            RATING_TOLERANCE_BASE + waitIntervals * TOLERANCE_INCREASE_PER_20S,
            RATING_TOLERANCE_MAX
        );

        const candidateRating = await redis.zscore(queueKey, candidateId);
        if (!candidateRating) continue;

        if (Math.abs(parseFloat(candidateRating) - rating) <= tolerance) {
            matchedOpponentId = candidateId;
            break;
        }
    }

    if (matchedOpponentId) {
        // Remove opponent from queue
        await Promise.all([
            redis.zrem(queueKey, matchedOpponentId),
            redis.hdel(tsKey, matchedOpponentId),
        ]);

        // Create game
        const game = await createGame(userId, {
            opponentId: matchedOpponentId,
            difficulty: difficulty as any,
        });

        logger.info(`Match found: ${userId} vs ${matchedOpponentId} | Rating diff: ${Math.abs(rating)} | Game: ${game._id}`);

        return {
            matched: true,
            gameId: game._id,
            opponentId: matchedOpponentId,
        };
    }

    // No match — add to queue
    await Promise.all([
        redis.zadd(queueKey, rating, userId),
        redis.hset(tsKey, userId, now.toString()),
    ]);

    const position = await redis.zrank(queueKey, userId);

    return { matched: false, queuePosition: (position ?? 0) + 1 };
};

export const leaveQueue = async (userId: string, difficulty: string) => {
    const queueKey = getQueueKey(difficulty);
    const tsKey = getTimestampKey(difficulty);

    await Promise.all([
        redis.zrem(queueKey, userId),
        redis.hdel(tsKey, userId),
    ]);

    return { message: "Removed from queue" };
};

/**
 * Remove stale queue entries (users who waited > 5 minutes without a match).
 * Should be called periodically (e.g., every minute).
 */
export const cleanupStaleQueue = async () => {
    const difficulties = ["easy", "medium", "hard"];
    const now = Date.now();

    for (const difficulty of difficulties) {
        const queueKey = getQueueKey(difficulty);
        const tsKey = getTimestampKey(difficulty);

        const members = await redis.hgetall(tsKey);
        if (!members) continue;

        for (const [userId, tsStr] of Object.entries(members)) {
            const age = now - parseInt(tsStr, 10);
            if (age > QUEUE_TIMEOUT_MS) {
                logger.info(`Removing stale queue entry: ${userId} from ${difficulty} (waited ${Math.round(age / 1000)}s)`);
                await Promise.all([
                    redis.zrem(queueKey, userId),
                    redis.hdel(tsKey, userId),
                ]);
            }
        }
    }
};
