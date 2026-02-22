import { Response } from "express";

export interface ApiResponse<T> {
    success: boolean;
    message: string;
    data?: T;
    error?: any;
}

export const sendSuccess = <T>(
    res: Response,
    status: number,
    message: string,
    data?: T
) => {
    return res.status(status).json({
        success: true,
        message,
        data,
    });
};

export const sendError = (
    res: Response,
    status: number,
    message: string,
    error?: any
) => {
    return res.status(status).json({
        success: false,
        message,
        error: error || null,
    });
};
