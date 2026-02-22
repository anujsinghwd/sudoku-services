import { Response, NextFunction } from "express";
import {
    sendFriendRequest,
    acceptFriendRequest,
    rejectFriendRequest,
    unfriend,
    getMyFriends,
    getPendingRequests,
    getSentRequests,
} from "./friend.service";
import { AuthRequest } from "../../middlewares/auth.middleware";
import { sendSuccess } from "../../utils/response";

export const sendRequestController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const request = await sendFriendRequest(req.user!.id, req.body.receiverId);
        sendSuccess(res, 201, "Friend request sent", request);
    } catch (err) {
        next(err);
    }
};

export const acceptRequestController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const result = await acceptFriendRequest(String(req.params.requestId), req.user!.id);
        sendSuccess(res, 200, result.message, result);
    } catch (err) {
        next(err);
    }
};

export const rejectRequestController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const result = await rejectFriendRequest(String(req.params.requestId), req.user!.id);
        sendSuccess(res, 200, result.message);
    } catch (err) {
        next(err);
    }
};

export const unfriendController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const result = await unfriend(req.user!.id, String(req.params.friendId));
        sendSuccess(res, 200, result.message);
    } catch (err) {
        next(err);
    }
};

export const getFriendsController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const friends = await getMyFriends(req.user!.id);
        sendSuccess(res, 200, "Friends fetched", friends);
    } catch (err) {
        next(err);
    }
};

export const getPendingRequestsController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const requests = await getPendingRequests(req.user!.id);
        sendSuccess(res, 200, "Pending requests fetched", requests);
    } catch (err) {
        next(err);
    }
};

export const getSentRequestsController = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const requests = await getSentRequests(req.user!.id);
        sendSuccess(res, 200, "Sent requests fetched", requests);
    } catch (err) {
        next(err);
    }
};