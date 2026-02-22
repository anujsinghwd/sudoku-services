import { Router } from "express";
import {
    sendRequestController,
    acceptRequestController,
    rejectRequestController,
    unfriendController,
    getFriendsController,
    getPendingRequestsController,
    getSentRequestsController,
} from "./friend.controller";
import { authMiddleware } from "../../middlewares/auth.middleware";

const router = Router();

router.use(authMiddleware);

router.get("/", getFriendsController);
router.get("/requests/pending", getPendingRequestsController);
router.get("/requests/sent", getSentRequestsController);
router.post("/request", sendRequestController);
router.put("/request/:requestId/accept", acceptRequestController);
router.put("/request/:requestId/reject", rejectRequestController);
router.delete("/:friendId", unfriendController);

export default router;
