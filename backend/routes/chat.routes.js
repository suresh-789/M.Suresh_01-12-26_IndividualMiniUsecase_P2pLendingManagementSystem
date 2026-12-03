import { Router } from "express";
import * as chatController from "../controllers/chat.controller.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();

// Every chat route requires an authenticated user; role is derived from the session.
router.use(requireAuth);

router.post("/message", chatController.message);
router.get("/conversations", chatController.list);
router.get("/conversations/:id", chatController.get);
router.delete("/conversations/:id", chatController.remove);

export default router;