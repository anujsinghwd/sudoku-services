import { Server } from "socket.io";
import { AuthenticatedSocket } from "./middleware";
import { sendFriendRequest, acceptFriendRequest, rejectFriendRequest } from "../modules/friend/friend.service";
import { createGame } from "../modules/game/game.service";
import { User } from "../modules/user/user.model";
import logger from "../utils/logger";

export const registerFriendHandlers = (socket: AuthenticatedSocket, io: Server) => {
    const userId = socket.user!.id;

    /**
     * Real-time friend request notification
     */
    socket.on("sendFriendRequest", async ({ receiverId }) => {
        try {
            if (!receiverId) return;

            const [request, requester] = await Promise.all([
                sendFriendRequest(userId, receiverId),
                User.findById(userId).select("username avatarUrl rating"),
            ]);

            // Notify receiver in real-time (they may be connected in their personal room)
            io.to(receiverId).emit("friendRequestReceived", {
                requestId: (request as any)[0]?._id || (request as any)?._id,
                fromUser: {
                    id: userId,
                    username: requester?.username,
                    rating: requester?.rating,
                    avatarUrl: requester?.avatarUrl,
                },
            });

            socket.emit("friendRequestSent", {
                message: "Friend request sent",
                receiverId,
            });
        } catch (err: any) {
            socket.emit("friendError", { message: err.message });
        }
    });

    /**
     * Accept or reject a friend request with real-time notification
     */
    socket.on("respondFriendRequest", async ({ requestId, accept }) => {
        try {
            if (!requestId) return;

            if (accept) {
                await acceptFriendRequest(requestId, userId);

                // Notify the original sender
                const { FriendRequest } = await import("../modules/friend/friend.model");
                const request = await FriendRequest.findById(requestId).populate(
                    "sender",
                    "username avatarUrl rating"
                );

                if (request) {
                    const responder = await User.findById(userId).select("username avatarUrl rating");
                    io.to(request.sender.toString()).emit("friendRequestAccepted", {
                        by: {
                            id: userId,
                            username: responder?.username,
                            rating: responder?.rating,
                            avatarUrl: responder?.avatarUrl,
                        },
                    });
                }

                socket.emit("friendRequestResponseSent", { message: "Friend added", accept: true });
            } else {
                await rejectFriendRequest(requestId, userId);
                socket.emit("friendRequestResponseSent", { message: "Request rejected", accept: false });
            }
        } catch (err: any) {
            socket.emit("friendError", { message: err.message });
        }
    });

    /**
     * Challenge a friend to a private game
     */
    socket.on("challengeFriend", async ({ friendId, difficulty }) => {
        try {
            if (!friendId || !difficulty) return;
            if (!["easy", "medium", "hard"].includes(difficulty)) {
                return socket.emit("friendError", { message: "Invalid difficulty" });
            }

            const challenger = await User.findById(userId).select("username rating avatarUrl");

            // Notify friend of the challenge
            io.to(friendId).emit("challengeReceived", {
                fromUser: {
                    id: userId,
                    username: challenger?.username,
                    rating: challenger?.rating,
                    avatarUrl: challenger?.avatarUrl,
                },
                difficulty,
            });

            socket.emit("challengeSent", { to: friendId, difficulty });
        } catch (err: any) {
            socket.emit("friendError", { message: err.message });
        }
    });

    /**
     * Accept a friend challenge — creates a private game
     */
    socket.on("acceptChallenge", async ({ challengerId, difficulty }) => {
        try {
            if (!challengerId || !difficulty) return;

            const game = await createGame(userId, {
                opponentId: challengerId,
                difficulty,
                isPrivate: true,
            });

            const accepter = await User.findById(userId).select("username rating avatarUrl");

            // Notify both players
            io.to(userId).emit("matchFound", {
                gameId: game._id.toString(),
                opponent: { id: challengerId },
            });

            io.to(challengerId).emit("matchFound", {
                gameId: game._id.toString(),
                opponent: {
                    id: userId,
                    username: accepter?.username,
                    rating: accepter?.rating,
                    avatarUrl: accepter?.avatarUrl,
                },
            });

            logger.info(`Private game created: ${game._id} | ${userId} vs ${challengerId}`);
        } catch (err: any) {
            socket.emit("friendError", { message: err.message });
        }
    });

    /**
     * Decline a challenge
     */
    socket.on("declineChallenge", ({ challengerId }) => {
        if (!challengerId) return;
        io.to(challengerId).emit("challengeDeclined", { by: userId });
    });
};
