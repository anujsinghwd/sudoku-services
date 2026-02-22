import { Schema, model, Document, Types } from "mongoose";

export interface IUser extends Document {
    username: string;
    email: string;
    password: string;
    rating: number;
    gamesPlayed: number;
    gamesWon: number;
    winStreak: number;
    avatarUrl: string;
    refreshToken?: string;
    friends: Types.ObjectId[];
    blockedUsers: Types.ObjectId[];
    isOnline: boolean;
    lastSeen: Date;
}

const UserSchema = new Schema<IUser>(
    {
        username: { type: String, required: true, unique: true, trim: true },
        email: { type: String, required: true, unique: true, lowercase: true, trim: true },
        password: { type: String, required: true },
        rating: { type: Number, default: 1200 },
        gamesPlayed: { type: Number, default: 0 },
        gamesWon: { type: Number, default: 0 },
        winStreak: { type: Number, default: 0 },
        avatarUrl: { type: String, default: "" },
        refreshToken: { type: String, default: null },
        friends: [{ type: Types.ObjectId, ref: "User" }],
        blockedUsers: [{ type: Types.ObjectId, ref: "User" }],
        isOnline: { type: Boolean, default: false },
        lastSeen: { type: Date, default: Date.now },
    },
    { timestamps: true }
);

UserSchema.index({ username: "text" });
UserSchema.index({ rating: -1 });

export const User = model<IUser>("User", UserSchema);
