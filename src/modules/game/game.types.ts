// game.types.ts

export type GameStatus =
    | "waiting"
    | "active"
    | "completed"
    | "abandoned";

export interface CreateGameDTO {
    opponentId: string;
    difficulty: "easy" | "medium" | "hard";
    isPrivate?: boolean;
}

export interface MakeMoveDTO {
    row: number;
    col: number;
    value: number;
}

export interface PlayerState {
    userId: string;
    score: number;
    mistakes: number;
    completed: boolean;
    ratingBefore: number;
    ratingAfter?: number;
    ratingDelta?: number;
}