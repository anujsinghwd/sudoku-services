import { Request, Response, NextFunction } from "express";
import { sendError } from "../utils/response";
import { ENV } from "../config/env";
import logger from "../utils/logger";

export const errorMiddleware = (
    err: any,
    _req: Request,
    res: Response,
    _next: NextFunction
) => {
    const statusCode = err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    if (statusCode >= 500) {
        logger.error(`[${statusCode}] ${message}${err.stack ? `\n${err.stack}` : ""}`);
    } else {
        logger.warn(`[${statusCode}] ${message}`);
    }

    const errorDetail =
        ENV.NODE_ENV === "development" ? err.stack : undefined;

    return sendError(res, statusCode, message, errorDetail);
};

export const notFoundMiddleware = (
    req: Request,
    res: Response,
    _next: NextFunction
) => {
    return sendError(res, 404, `Route ${req.method} ${req.originalUrl} not found`);
};
