import jwt from "jsonwebtoken";
import { ENV } from "../config/env";

export interface JwtPayload {
    id: string;
    email: string;
    rating: number;
}

export const generateAccessToken = (payload: JwtPayload): string => {
    return jwt.sign(payload, ENV.JWT_SECRET, { expiresIn: "15m" });
};

export const generateRefreshToken = (payload: JwtPayload): string => {
    return jwt.sign(payload, ENV.JWT_REFRESH_SECRET, { expiresIn: "30d" });
};

export const verifyAccessToken = (token: string): JwtPayload => {
    return jwt.verify(token, ENV.JWT_SECRET) as JwtPayload;
};

export const verifyRefreshToken = (token: string): JwtPayload => {
    return jwt.verify(token, ENV.JWT_REFRESH_SECRET) as JwtPayload;
};
