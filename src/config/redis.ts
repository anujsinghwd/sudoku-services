import Redis from "ioredis";
import { ENV } from "./env";
import logger from "../utils/logger";

const redisConfig = {
    lazyConnect: false,
    maxRetriesPerRequest: 3,
    retryStrategy: (times: number) => {
        if (times > 5) {
            logger.error("Redis: max retries reached, giving up");
            return null;
        }
        const delay = Math.min(times * 500, 3000);
        logger.warn(`Redis: retrying connection in ${delay}ms (attempt ${times})`);
        return delay;
    },
};

export const redis = new Redis(ENV.REDIS_URL, redisConfig);
export const pubClient = new Redis(ENV.REDIS_URL, redisConfig);
export const subClient = new Redis(ENV.REDIS_URL, redisConfig);

redis.on("connect", () => logger.info("Redis (main) connected"));
redis.on("error", (err) => logger.error(`Redis error: ${err.message}`));

pubClient.on("connect", () => logger.info("Redis (pub) connected"));
pubClient.on("error", (err) => logger.error(`Redis pub error: ${err.message}`));

subClient.on("connect", () => logger.info("Redis (sub) connected"));
subClient.on("error", (err) => logger.error(`Redis sub error: ${err.message}`));
