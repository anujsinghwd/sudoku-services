import { Request, Response, NextFunction } from "express";
import {
    registerUser,
    loginUser,
    refreshAccessToken,
    logoutUser,
} from "./auth.service";
import { sendSuccess } from "../../utils/response";

export const registerController = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const result = await registerUser(req.body);
        sendSuccess(res, 201, "Registration successful", result);
    } catch (error: any) {
        next(error);
    }
};

export const loginController = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const result = await loginUser(req.body);
        sendSuccess(res, 200, "Login successful", result);
    } catch (error: any) {
        next(error);
    }
};

export const refreshController = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const result = await refreshAccessToken(req.body.refreshToken);
        sendSuccess(res, 200, "Token refreshed", result);
    } catch (error: any) {
        next(error);
    }
};

export const logoutController = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        const result = await logoutUser(req.user.id);
        sendSuccess(res, 200, result.message);
    } catch (error: any) {
        next(error);
    }
};
