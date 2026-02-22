import bcrypt from "bcryptjs";
import { User } from "../user/user.model";
import { RegisterDTO, LoginDTO } from "./auth.types";
import {
    generateAccessToken,
    generateRefreshToken,
    verifyRefreshToken,
} from "../../utils/jwt";

export const registerUser = async (data: RegisterDTO) => {
    const { username, email, password } = data;

    const existingUser = await User.findOne({
        $or: [{ email }, { username }],
    });

    if (existingUser) {
        const field = existingUser.email === email ? "Email" : "Username";
        throw Object.assign(new Error(`${field} is already taken`), { statusCode: 409 });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.create({
        username,
        email,
        password: hashedPassword,
    });

    const payload = { id: user._id.toString(), email: user.email, rating: user.rating };
    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload);

    // Store refresh token (hashed)
    user.refreshToken = await bcrypt.hash(refreshToken, 8);
    await user.save();

    return {
        user: {
            id: user._id,
            username: user.username,
            email: user.email,
            rating: user.rating,
            gamesPlayed: user.gamesPlayed,
            gamesWon: user.gamesWon,
            avatarUrl: user.avatarUrl,
        },
        accessToken,
        refreshToken,
    };
};

export const loginUser = async (data: LoginDTO) => {
    const { email, password } = data;

    const user = await User.findOne({ email });

    if (!user) {
        throw Object.assign(new Error("Invalid credentials"), { statusCode: 401 });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
        throw Object.assign(new Error("Invalid credentials"), { statusCode: 401 });
    }

    const payload = { id: user._id.toString(), email: user.email, rating: user.rating };
    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload);

    // Update stored refresh token (hashed)
    user.refreshToken = await bcrypt.hash(refreshToken, 8);
    await user.save();

    return {
        user: {
            id: user._id,
            username: user.username,
            email: user.email,
            rating: user.rating,
            gamesPlayed: user.gamesPlayed,
            gamesWon: user.gamesWon,
            avatarUrl: user.avatarUrl,
        },
        accessToken,
        refreshToken,
    };
};

export const refreshAccessToken = async (refreshToken: string) => {
    let payload: any;

    try {
        payload = verifyRefreshToken(refreshToken);
    } catch {
        throw Object.assign(new Error("Invalid or expired refresh token"), { statusCode: 401 });
    }

    const user = await User.findById(payload.id);
    if (!user || !user.refreshToken) {
        throw Object.assign(new Error("Session revoked"), { statusCode: 401 });
    }

    const isValid = await bcrypt.compare(refreshToken, user.refreshToken);
    if (!isValid) {
        throw Object.assign(new Error("Invalid refresh token"), { statusCode: 401 });
    }

    const newPayload = { id: user._id.toString(), email: user.email, rating: user.rating };
    const newAccessToken = generateAccessToken(newPayload);
    const newRefreshToken = generateRefreshToken(newPayload);

    user.refreshToken = await bcrypt.hash(newRefreshToken, 8);
    await user.save();

    return { accessToken: newAccessToken, refreshToken: newRefreshToken };
};

export const logoutUser = async (userId: string) => {
    await User.findByIdAndUpdate(userId, { refreshToken: null });
    return { message: "Logged out successfully" };
};
