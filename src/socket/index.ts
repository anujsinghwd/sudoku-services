import { Server } from "socket.io";
import { createServer } from "http";
import app from "../app";
import { registerGameHandlers } from "./game.socket";
import { registerMatchmakingHandlers } from "./matchmaking.socket";
import { registerFriendHandlers } from "./friend.socket";

import { createAdapter } from "@socket.io/redis-adapter";
import { pubClient, subClient, redis } from "../config/redis";

import { socketAuthMiddleware, AuthenticatedSocket } from "./middleware";
import { User } from "../modules/user/user.model";
import logger from "../utils/logger";
import { ENV } from "../config/env";

const httpServer = createServer(app);

export const io = new Server(httpServer, {
    cors: {
        origin: ENV.ALLOWED_ORIGINS,
        methods: ["GET", "POST"],
        credentials: true,
    },
    adapter: createAdapter(pubClient, subClient),
    pingTimeout: 60_000,
    pingInterval: 25_000,
    maxHttpBufferSize: 1e6, // 1MB max message size
});

io.use(socketAuthMiddleware);

io.on("connection", async (socket: AuthenticatedSocket) => {
    const userId = socket.user?.id;
    if (!userId) return socket.disconnect(true);

    logger.info(`Socket connected: ${userId} (socket: ${socket.id})`);

    // Bind to personal user room (enables io.to(userId).emit(...))
    socket.join(userId);

    // Mark user as online and store socket ID in Redis
    await Promise.all([
        User.findByIdAndUpdate(userId, { isOnline: true, lastSeen: new Date() }),
        redis.set(`user:socket:${userId}`, socket.id, "EX", 86400),
    ]);

    // Notify friends that this user is now online
    const user = await User.findById(userId).select("friends");
    if (user?.friends?.length) {
        for (const friendId of user.friends) {
            io.to(friendId.toString()).emit("friendOnline", { userId });
        }
    }

    // Register all socket handlers
    registerGameHandlers(socket, io);
    registerMatchmakingHandlers(socket, io);
    registerFriendHandlers(socket, io);

    socket.on("disconnect", async (reason) => {
        logger.info(`Socket disconnected: ${userId} | reason: ${reason}`);

        // Clean up matchmaking queues
        await Promise.all([
            redis.zrem("matchmaking:easy", userId),
            redis.zrem("matchmaking:medium", userId),
            redis.zrem("matchmaking:hard", userId),
            redis.hdel("matchmaking:ts:easy", userId),
            redis.hdel("matchmaking:ts:medium", userId),
            redis.hdel("matchmaking:ts:hard", userId),
            redis.del(`user:socket:${userId}`),
        ]);

        // Mark offline (delayed slightly so grace period can cancel this)
        setTimeout(async () => {
            // Check user isn't reconnected via another socket
            const activeSocket = await redis.get(`user:socket:${userId}`);
            if (!activeSocket) {
                await User.findByIdAndUpdate(userId, { isOnline: false, lastSeen: new Date() });

                // Notify friends of offline status
                if (user?.friends?.length) {
                    for (const friendId of user.friends) {
                        io.to(friendId.toString()).emit("friendOffline", { userId });
                    }
                }
            }
        }, 3_000);
    });
});

export default httpServer;
