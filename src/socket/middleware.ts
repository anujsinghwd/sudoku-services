import { Socket } from "socket.io";
import { verifyAccessToken, JwtPayload } from "../utils/jwt";
import logger from "../utils/logger";

export interface AuthenticatedSocket extends Socket {
    user?: JwtPayload;
}

export const socketAuthMiddleware = (
    socket: AuthenticatedSocket,
    next: (err?: Error) => void
) => {
    const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.split(" ")[1] ||
        socket.handshake.query?.token;

    if (!token) {
        logger.warn(`Socket auth failed: no token (socket: ${socket.id})`);
        return next(new Error("Authentication error: Token missing"));
    }

    try {
        const decoded = verifyAccessToken(token as string);
        socket.user = decoded;
        next();
    } catch (err: any) {
        logger.warn(`Socket auth failed: ${err.message} (socket: ${socket.id})`);
        return next(new Error(`Authentication error: ${err.message}`));
    }
};
