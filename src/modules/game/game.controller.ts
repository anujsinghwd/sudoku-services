import { Response, NextFunction } from "express";
import {
    createGame,
    completeGame,
    getGameById,
    getUserGameHistory,
} from "./game.service";
import { AuthRequest } from "../../middlewares/auth.middleware";
import { sendSuccess } from "../../utils/response";

export const createGameController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const game = await createGame(req.user!.id, req.body);
        sendSuccess(res, 201, "Game created successfully", game);
    } catch (error: any) {
        next(error);
    }
};

export const completeGameController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const result = await completeGame(String(req.params.gameId), req.user!.id);
        sendSuccess(res, 200, "Game completed successfully", result);
    } catch (error: any) {
        next(error);
    }
};

export const getGameController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const game = await getGameById(String(req.params.gameId));
        if (!game) return next(Object.assign(new Error("Game not found"), { statusCode: 404 }));
        sendSuccess(res, 200, "Game fetched", game);
    } catch (error: any) {
        next(error);
    }
};

export const getHistoryController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const page = parseInt(String(req.query.page || "1"), 10);
        const limit = parseInt(String(req.query.limit || "20"), 10);
        const result = await getUserGameHistory(req.user!.id, page, Math.min(limit, 50));
        sendSuccess(res, 200, "Game history fetched", result);
    } catch (error: any) {
        next(error);
    }
};
