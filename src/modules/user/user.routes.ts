import { Router } from "express";
import {
    getMeController,
    getUserProfileController,
    getLeaderboardController,
    searchUsersController,
    updateProfileController,
} from "./user.controller";
import { authMiddleware } from "../../middlewares/auth.middleware";

const router = Router();

// All user routes require auth
router.use(authMiddleware);

router.get("/me", getMeController);
router.get("/leaderboard", getLeaderboardController);
router.get("/search", searchUsersController);
router.get("/:id", getUserProfileController);
router.put("/me", updateProfileController);

export default router;
