import { User } from "./user.model";

export const findUserById = async (id: string) => {
    return User.findById(id).select("-password -refreshToken");
};

export const getUserProfile = async (id: string) => {
    return User.findById(id)
        .select("username email rating gamesPlayed gamesWon winStreak avatarUrl isOnline lastSeen createdAt")
        .populate("friends", "username rating avatarUrl isOnline");
};

export const getLeaderboard = async (limit: number = 50) => {
    return User.find()
        .select("username rating gamesPlayed gamesWon winStreak avatarUrl")
        .sort({ rating: -1 })
        .limit(limit);
};

export const searchUsers = async (query: string, currentUserId: string, limit = 20) => {
    const regex = new RegExp(query, "i");
    return User.find({
        username: regex,
        _id: { $ne: currentUserId },
    })
        .select("username rating avatarUrl isOnline")
        .limit(limit);
};

export const updateUserProfile = async (
    userId: string,
    data: { avatarUrl?: string; username?: string }
) => {
    return User.findByIdAndUpdate(userId, data, { new: true }).select(
        "-password -refreshToken"
    );
};
