import mongoose from "mongoose";
import { FriendRequest } from "./friend.model";
import { User } from "../user/user.model";

export const sendFriendRequest = async (senderId: string, receiverId: string) => {
    if (senderId === receiverId) {
        throw Object.assign(new Error("Cannot send a request to yourself"), { statusCode: 400 });
    }

    // Check receiver exists
    const receiver = await User.findById(receiverId);
    if (!receiver) {
        throw Object.assign(new Error("User not found"), { statusCode: 404 });
    }

    // Check if already friends
    const senderUser = await User.findById(senderId);
    if (senderUser?.friends.some((f) => f.toString() === receiverId)) {
        throw Object.assign(new Error("Already friends"), { statusCode: 409 });
    }

    // Check for existing pending/accepted request
    const existing = await FriendRequest.findOne({
        $or: [
            { sender: senderId, receiver: receiverId },
            { sender: receiverId, receiver: senderId },
        ],
        status: "pending",
    });

    if (existing) {
        throw Object.assign(new Error("Friend request already exists"), { statusCode: 409 });
    }

    const [request] = await FriendRequest.create([{ sender: senderId, receiver: receiverId }]);
    return request;
};

export const acceptFriendRequest = async (requestId: string, userId: string) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const request = await FriendRequest.findById(requestId).session(session);

        if (!request) throw Object.assign(new Error("Request not found"), { statusCode: 404 });
        if (request.receiver.toString() !== userId)
            throw Object.assign(new Error("Unauthorized"), { statusCode: 403 });
        if (request.status !== "pending")
            throw Object.assign(new Error("Request is no longer pending"), { statusCode: 400 });

        request.status = "accepted";
        await request.save({ session });

        await User.findByIdAndUpdate(
            request.sender,
            { $addToSet: { friends: request.receiver } },
            { session }
        );
        await User.findByIdAndUpdate(
            request.receiver,
            { $addToSet: { friends: request.sender } },
            { session }
        );

        await session.commitTransaction();
        return { message: "Friend added successfully", senderId: request.sender.toString() };
    } catch (error) {
        await session.abortTransaction();
        throw error;
    } finally {
        session.endSession();
    }
};

export const rejectFriendRequest = async (requestId: string, userId: string) => {
    const request = await FriendRequest.findById(requestId);

    if (!request) throw Object.assign(new Error("Request not found"), { statusCode: 404 });
    if (request.receiver.toString() !== userId)
        throw Object.assign(new Error("Unauthorized"), { statusCode: 403 });

    request.status = "rejected";
    await request.save();

    return { message: "Request rejected" };
};

export const unfriend = async (userId: string, friendId: string) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        await Promise.all([
            User.findByIdAndUpdate(userId, { $pull: { friends: friendId } }, { session }),
            User.findByIdAndUpdate(friendId, { $pull: { friends: userId } }, { session }),
            FriendRequest.deleteMany({
                $or: [
                    { sender: userId, receiver: friendId },
                    { sender: friendId, receiver: userId },
                ],
            }).session(session),
        ]);

        await session.commitTransaction();
        return { message: "Unfriended successfully" };
    } catch (error) {
        await session.abortTransaction();
        throw error;
    } finally {
        session.endSession();
    }
};

export const getMyFriends = async (userId: string) => {
    const user = await User.findById(userId)
        .populate("friends", "username rating avatarUrl isOnline lastSeen")
        .select("friends");

    return user?.friends || [];
};

export const getPendingRequests = async (userId: string) => {
    return FriendRequest.find({ receiver: userId, status: "pending" })
        .populate("sender", "username rating avatarUrl")
        .sort({ createdAt: -1 });
};

export const getSentRequests = async (userId: string) => {
    return FriendRequest.find({ sender: userId, status: "pending" })
        .populate("receiver", "username rating avatarUrl")
        .sort({ createdAt: -1 });
};
