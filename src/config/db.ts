import mongoose from "mongoose";
import { ENV } from "./env";
import logger from "../utils/logger";

export const connectDB = async () => {
    try {
        const conn = await mongoose.connect(ENV.MONGO_URI, {
            serverSelectionTimeoutMS: 5000,
            maxPoolSize: 10,
        });
        logger.info(`MongoDB connected: ${conn.connection.host}`);
    } catch (error: any) {
        logger.error(`MongoDB connection failed: ${error.message}`);
        process.exit(1);
    }
};
