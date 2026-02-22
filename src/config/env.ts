import dotenv from "dotenv";
import logger from "../utils/logger";

dotenv.config();

const required = (key: string): string => {
    const value = process.env[key];
    if (!value) {
        logger.error(`Missing required environment variable: ${key}`);
        process.exit(1);
    }
    return value;
};

export const ENV = {
    PORT: parseInt(process.env.PORT || "5001", 10),
    NODE_ENV: process.env.NODE_ENV || "development",
    MONGO_URI: required("MONGO_URI"),
    JWT_SECRET: required("JWT_SECRET"),
    JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || required("JWT_SECRET") + "_refresh",
    REDIS_URL: required("REDIS_URL"),
    ALLOWED_ORIGINS: (process.env.ALLOWED_ORIGINS || "http://localhost:3000,http://localhost:5173").split(","),
    CLIENT_URL: process.env.CLIENT_URL || "http://localhost:3000",
};
