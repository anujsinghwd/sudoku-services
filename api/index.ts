import { createServer } from "http";
import type { IncomingMessage, ServerResponse } from "http";
import { Server } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";

import app from "../src/app";
import { pubClient, subClient, redis } from "../src/config/redis";
import { socketAuthMiddleware, AuthenticatedSocket } from "../src/socket/middleware";
import { registerGameHandlers } from "../src/socket/game.socket";
import { registerMatchmakingHandlers } from "../src/socket/matchmaking.socket";
import { registerFriendHandlers } from "../src/socket/friend.socket";
import { User } from "../src/modules/user/user.model";
import { ENV } from "../src/config/env";
import { connectDB } from "../src/config/db";
import logger from "../src/utils/logger";

// ─── Lazy DB connection for serverless (reuse across warm invocations) ────────
let isDbConnected = false;
const ensureDB = async () => {
    if (!isDbConnected) {
        await connectDB();
        isDbConnected = true;
    }
};

// ─── Build HTTP + Socket.IO server (module-level singleton) ──────────────────
const httpServer = createServer(app);

export const io = new Server(httpServer, {
    cors: {
        origin: ENV.ALLOWED_ORIGINS,
        methods: ["GET", "POST"],
        credentials: true,
    },
    adapter: createAdapter(pubClient, subClient),
    // ⚠️ On Vercel serverless, WebSocket upgrades aren't guaranteed.
    // Polling works reliably; add "websocket" if you're on Vercel Pro with WebSocket support.
    transports: ["polling", "websocket"],
    pingTimeout: 60_000,
    pingInterval: 25_000,
});

io.use(socketAuthMiddleware);

io.on("connection", async (socket: AuthenticatedSocket) => {
    const userId = socket.user?.id;
    if (!userId) return socket.disconnect(true);

    logger.info(`Socket connected: ${userId}`);
    socket.join(userId);

    // Mark online
    await Promise.all([
        User.findByIdAndUpdate(userId, { isOnline: true, lastSeen: new Date() }),
        redis.set(`user:socket:${userId}`, socket.id, "EX", 86400),
    ]);

    // Notify friends
    const user = await User.findById(userId).select("friends");
    if (user?.friends?.length) {
        for (const friendId of user.friends) {
            io.to(friendId.toString()).emit("friendOnline", { userId });
        }
    }

    registerGameHandlers(socket, io);
    registerMatchmakingHandlers(socket, io);
    registerFriendHandlers(socket, io);

    socket.on("disconnect", async (reason) => {
        logger.info(`Socket disconnected: ${userId} | ${reason}`);

        await Promise.all([
            redis.zrem("matchmaking:easy", userId),
            redis.zrem("matchmaking:medium", userId),
            redis.zrem("matchmaking:hard", userId),
            redis.hdel("matchmaking:ts:easy", userId),
            redis.hdel("matchmaking:ts:medium", userId),
            redis.hdel("matchmaking:ts:hard", userId),
            redis.del(`user:socket:${userId}`),
        ]);

        setTimeout(async () => {
            const activeSocket = await redis.get(`user:socket:${userId}`);
            if (!activeSocket) {
                await User.findByIdAndUpdate(userId, { isOnline: false, lastSeen: new Date() });
                if (user?.friends?.length) {
                    for (const friendId of user.friends) {
                        io.to(friendId.toString()).emit("friendOffline", { userId });
                    }
                }
            }
        }, 3_000);
    });
});

// ─── Vercel Serverless Handler ────────────────────────────────────────────────
// Vercel calls this function for every incoming request.
const handler = async (req: IncomingMessage, res: ServerResponse) => {
    await ensureDB();
    // Delegate to the underlying HTTP server (Express + Socket.IO)
    httpServer.emit("request", req, res);
};

export default handler;
