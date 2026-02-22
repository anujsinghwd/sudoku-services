import { Response, NextFunction } from "express";
import {
    findUserById,
    getUserProfile,
    getLeaderboard,
    searchUsers,
    updateUserProfile,
} from "./user.service";
import { AuthRequest } from "../../middlewares/auth.middleware";
import { sendSuccess } from "../../utils/response";

export const getMeController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const user = await findUserById(req.user!.id);
        if (!user) return next(Object.assign(new Error("User not found"), { statusCode: 404 }));
        sendSuccess(res, 200, "User fetched", user);
    } catch (err) {
        next(err);
    }
};

export const getUserProfileController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const user = await getUserProfile(String(req.params.id));
        if (!user) return next(Object.assign(new Error("User not found"), { statusCode: 404 }));
        sendSuccess(res, 200, "User profile fetched", user);
    } catch (err) {
        next(err);
    }
};

export const getLeaderboardController = async (
    _req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const leaders = await getLeaderboard(50);
        sendSuccess(res, 200, "Leaderboard fetched", leaders);
    } catch (err) {
        next(err);
    }
};

export const searchUsersController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const query = String(req.query.q || "").trim();
        if (!query || query.length < 2) {
            return sendSuccess(res, 200, "Search results", []);
        }
        const users = await searchUsers(query, req.user!.id);
        sendSuccess(res, 200, "Search results", users);
    } catch (err) {
        next(err);
    }
};

export const updateProfileController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const { avatarUrl, username } = req.body;
        const user = await updateUserProfile(req.user!.id, { avatarUrl, username });
        sendSuccess(res, 200, "Profile updated", user);
    } catch (err) {
        next(err);
    }
};
