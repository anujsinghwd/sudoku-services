import { Request, Response, NextFunction } from "express";
import { ZodSchema } from "zod";
import { sendError } from "../utils/response";

export const validate =
    (schema: ZodSchema) =>
        (req: Request, res: Response, next: NextFunction) => {
            const result = schema.safeParse(req.body);

            if (!result.success) {
                const errors = result.error!.issues.map((e) => ({
                    field: e.path.join("."),
                    message: e.message,
                }));

                return sendError(res, 422, "Validation failed", errors);
            }

            req.body = result.data;
            next();
        };
