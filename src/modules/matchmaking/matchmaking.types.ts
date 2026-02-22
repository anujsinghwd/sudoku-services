export interface JoinQueueDTO {
    difficulty: "easy" | "medium" | "hard";
}

export interface MatchResult {
    gameId: string;
    opponentId: string;
}
