// friend.model.ts

import { Schema, model, Types } from "mongoose";

export type FriendRequestStatus =
    | "pending"
    | "accepted"
    | "rejected"
    | "cancelled"
    | "blocked";

const FriendRequestSchema = new Schema(
    {
        sender: {
            type: Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        receiver: {
            type: Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
        status: {
            type: String,
            enum: ["pending", "accepted", "rejected", "cancelled", "blocked"],
            default: "pending",
            index: true,
        },
    },
    { timestamps: true }
);

// Prevent duplicate requests
FriendRequestSchema.index(
    { sender: 1, receiver: 1 },
    { unique: true }
);

export const FriendRequest = model(
    "FriendRequest",
    FriendRequestSchema
);
