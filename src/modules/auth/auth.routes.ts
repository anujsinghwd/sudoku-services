import { Router } from "express";
import {
    registerController,
    loginController,
    refreshController,
    logoutController,
} from "./auth.controller";
import { validate } from "../../middlewares/validate.middleware";
import { authMiddleware } from "../../middlewares/auth.middleware";
import { RegisterSchema, LoginSchema, RefreshSchema } from "./auth.schema";

const router = Router();

router.post("/register", validate(RegisterSchema), registerController);
router.post("/login", validate(LoginSchema), loginController);
router.post("/refresh", validate(RefreshSchema), refreshController);
router.post("/logout", authMiddleware, logoutController);

export default router;
