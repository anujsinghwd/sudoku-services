import httpServer from "./socket";
import { connectDB } from "./config/db";
import { ENV } from "./config/env";
import { cleanupStaleQueue } from "./modules/matchmaking/matchmaking.service";
import logger from "./utils/logger";

let cleanupInterval: NodeJS.Timeout;

const startServer = async () => {
    await connectDB();

    httpServer.listen(ENV.PORT, () => {
        logger.info(`🚀 Server running in ${ENV.NODE_ENV} mode on port ${ENV.PORT}`);
    });

    // Run stale matchmaking queue cleanup every 60 seconds
    cleanupInterval = setInterval(async () => {
        try {
            await cleanupStaleQueue();
        } catch (err: any) {
            logger.warn(`Queue cleanup error: ${err.message}`);
        }
    }, 60_000);
};

// ─── Graceful Shutdown ────────────────────────────────────────────────────────
const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}. Shutting down gracefully...`);

    clearInterval(cleanupInterval);

    httpServer.close(async (err) => {
        if (err) {
            logger.error("Error during server close:", err);
            process.exit(1);
        }

        try {
            const mongoose = await import("mongoose");
            await mongoose.default.connection.close();
            logger.info("MongoDB connection closed");
        } catch (e: any) {
            logger.warn(`MongoDB close error: ${e.message}`);
        }

        logger.info("Graceful shutdown complete");
        process.exit(0);
    });

    // Force exit after 10s if connections linger
    setTimeout(() => {
        logger.error("Forced shutdown after timeout");
        process.exit(1);
    }, 10_000);
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("uncaughtException", (err) => {
    logger.error(`Uncaught Exception: ${err.message}`, err);
    process.exit(1);
});
process.on("unhandledRejection", (reason: any) => {
    logger.error(`Unhandled Rejection: ${reason?.message || reason}`);
    process.exit(1);
});

startServer();
