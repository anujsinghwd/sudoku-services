import { Router } from "express";
import {
    createGameController,
    completeGameController,
    getGameController,
    getHistoryController,
} from "./game.controller";
import { authMiddleware } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { CreateGameSchema } from "./game.schema";

const router = Router();

router.use(authMiddleware);

router.get("/history", getHistoryController);
router.get("/:gameId", getGameController);
router.post("/", validate(CreateGameSchema), createGameController);
router.post("/:gameId/complete", completeGameController);

export default router;
