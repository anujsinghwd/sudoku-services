import { z } from "zod";

export const CreateGameSchema = z.object({
    opponentId: z.string().min(1, "Opponent ID is required"),
    difficulty: z.enum(["easy", "medium", "hard"] as const, {
        message: "Difficulty must be easy, medium, or hard",
    }),
});

export const MakeMoveSchema = z.object({
    gameId: z.string().min(1),
    row: z.number().int().min(0).max(8),
    col: z.number().int().min(0).max(8),
    value: z.number().int().min(1).max(9),
});
