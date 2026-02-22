import { z } from "zod";

export const JoinQueueSchema = z.object({
    difficulty: z.enum(["easy", "medium", "hard"] as const, {
        message: "Difficulty must be easy, medium, or hard",
    }),
});

export const LeaveQueueSchema = z.object({
    difficulty: z.enum(["easy", "medium", "hard"] as const),
});
