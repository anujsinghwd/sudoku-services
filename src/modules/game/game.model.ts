import { Schema, model, Types } from "mongoose";

const MoveSchema = new Schema(
    {
        userId: { type: Types.ObjectId, ref: "User" },
        row: Number,
        col: Number,
        value: Number,
        correct: { type: Boolean, default: false },
        timestamp: { type: Date, default: Date.now },
    },
    { _id: false }
);

const PlayerStateSchema = new Schema(
    {
        userId: { type: Types.ObjectId, ref: "User", required: true },
        score: { type: Number, default: 0 },
        mistakes: { type: Number, default: 0 },
        completed: { type: Boolean, default: false },
        completedAt: { type: Date, default: null },
        ratingBefore: { type: Number, default: 1200 },
        ratingAfter: { type: Number, default: null },
        ratingDelta: { type: Number, default: null },
    },
    { _id: false }
);

const GameSchema = new Schema(
    {
        players: [PlayerStateSchema],
        difficulty: {
            type: String,
            enum: ["easy", "medium", "hard"],
            required: true,
        },
        board: [[Number]],
        solution: [[Number]],
        currentState: [[Number]],
        moves: [MoveSchema],
        status: {
            type: String,
            enum: ["waiting", "active", "completed", "abandoned"],
            default: "waiting",
        },
        winner: { type: Types.ObjectId, ref: "User", default: null },
        startedAt: { type: Date, default: null },
        endedAt: { type: Date, default: null },
        duration: { type: Number, default: null }, // seconds
        isPrivate: { type: Boolean, default: false },
    },
    { timestamps: true }
);

GameSchema.index({ "players.userId": 1, status: 1 });
GameSchema.index({ status: 1, createdAt: -1 });

export const Game = model("Game", GameSchema);
