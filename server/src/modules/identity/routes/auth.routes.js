import { Router } from "express";
import { accountController, authController } from "../controllers/index.js";
import authenticate from "../middleware/authenticate.js";
import {
	validateImageContent,
	uploadAvatar as parseAvatarUpload,
} from "../../../app/index.js";

const router = Router();

/** Public authentication routes */
router.post("/register", authController.register);
router.post("/login", authController.login);
router.post("/refresh", authController.refresh);
router.post("/logout", authController.logout);
// router.post("/forgot-password", authController.forgotPassword);

/** Auth */
router.use(authenticate);
// Existing account bootstrap endpoint
router.get("/me", authController.me);

/** Account profile */
// New account endpoints
router.patch("/me", accountController.updateProfile);

/** Account avatar */
router.put(
	"/me/avatar",
	parseAvatarUpload,
	validateImageContent,
	accountController.uploadAvatar,
);
router.patch("/me/avatar", accountController.updateAvatarUrl);
router.delete("/me/avatar", accountController.removeAvatar);

/** Account preferences */
router.get("/preferences", accountController.getPreferences);
router.patch("/preferences", accountController.updatePreferences);

/** Manual account presence */
router.get("/presence", accountController.getPresence);
router.patch("/presence", accountController.updatePresence);

/** Session mng. */
router.get("/sessions", authController.sessions);
router.delete("/sessions/:sessionId", authController.revokeSession);
router.delete("/sessions", authController.revokeOtherSessions);

export default router;
