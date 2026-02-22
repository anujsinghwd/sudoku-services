import { Request, Response, NextFunction } from "express";
import { joinQueue, leaveQueue } from "./matchmaking.service";
import { sendSuccess } from "../../utils/response";

export const joinQueueController = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        const result = await joinQueue(
            req.user.id,
            req.user.rating,
            req.body.difficulty
        );
        sendSuccess(res, 200, result.matched ? "Matched successfully" : "Added to queue", result);
    } catch (error: any) {
        next({ statusCode: 400, message: error.message });
    }
};

export const leaveQueueController = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        const result = await leaveQueue(
            req.user.id,
            req.body.difficulty
        );
        sendSuccess(res, 200, "Left queue successfully", result);
    } catch (error: any) {
        next({ statusCode: 400, message: error.message });
    }
};