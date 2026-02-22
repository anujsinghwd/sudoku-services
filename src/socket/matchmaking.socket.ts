import { Server } from "socket.io";
import { AuthenticatedSocket } from "./middleware";
import { joinQueue, leaveQueue } from "../modules/matchmaking/matchmaking.service";
import { User } from "../modules/user/user.model";
import logger from "../utils/logger";

export const registerMatchmakingHandlers = (socket: AuthenticatedSocket, io: Server) => {
    const userId = socket.user!.id;

    socket.on("joinQueue", async ({ difficulty }) => {
        try {
            if (!socket.user) throw new Error("Unauthenticated socket");

            // Validate difficulty
            if (!["easy", "medium", "hard"].includes(difficulty)) {
                return socket.emit("matchmakingError", { message: "Invalid difficulty" });
            }

            const result = await joinQueue(userId, socket.user.rating, difficulty);

            if (result.matched && result.gameId && result.opponentId) {
                // Fetch opponent info to send with matchFound
                const [opponentInfo] = await Promise.all([
                    User.findById(result.opponentId).select("username rating avatarUrl"),
                ]);

                const myInfo = await User.findById(userId).select("username rating avatarUrl");

                // Emit to both players in their personal rooms
                io.to(userId).emit("matchFound", {
                    gameId: result.gameId.toString(),
                    opponent: opponentInfo
                        ? { id: result.opponentId, username: opponentInfo.username, rating: opponentInfo.rating, avatarUrl: opponentInfo.avatarUrl }
                        : { id: result.opponentId },
                });

                io.to(result.opponentId).emit("matchFound", {
                    gameId: result.gameId.toString(),
                    opponent: myInfo
                        ? { id: userId, username: myInfo.username, rating: myInfo.rating, avatarUrl: myInfo.avatarUrl }
                        : { id: userId },
                });

                logger.info(`Match found: ${userId} vs ${result.opponentId} | Game: ${result.gameId} | Difficulty: ${difficulty}`);
            } else {
                socket.emit("queueJoined", {
                    message: "Added to queue, waiting for match...",
                    queuePosition: result.queuePosition || 1,
                    difficulty,
                });
            }
        } catch (error: any) {
            logger.warn(`Matchmaking error for ${userId}: ${error.message}`);
            socket.emit("matchmakingError", { message: error.message });
        }
    });

    socket.on("leaveQueue", async ({ difficulty }) => {
        try {
            if (!socket.user) return;

            if (!["easy", "medium", "hard"].includes(difficulty)) {
                return socket.emit("matchmakingError", { message: "Invalid difficulty" });
            }

            const result = await leaveQueue(userId, difficulty);
            socket.emit("queueLeft", result);
        } catch (error: any) {
            socket.emit("matchmakingError", { message: error.message });
        }
    });
};
