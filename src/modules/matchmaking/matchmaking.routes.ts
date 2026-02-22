import { Router } from "express";
import { joinQueueController, leaveQueueController } from "./matchmaking.controller";
import { authMiddleware } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { JoinQueueSchema, LeaveQueueSchema } from "./matchmaking.schema";

const router = Router();

router.use(authMiddleware);

router.post("/join", validate(JoinQueueSchema), joinQueueController);
router.post("/leave", validate(LeaveQueueSchema), leaveQueueController);

export default router;