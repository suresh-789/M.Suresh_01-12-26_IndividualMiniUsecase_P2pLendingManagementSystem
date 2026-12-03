import { Router } from "express";
import * as loanController from "../controllers/loan.controller.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();

// Public: exposes the backend-owned loan policy (rate + limits) for display.
router.get("/config", loanController.config);

// Authenticated borrower-only routes.
router.post("/preview", requireAuth, requireRole("borrower"), loanController.preview);
router.post("/", requireAuth, requireRole("borrower"), loanController.apply);
router.get("/me", requireAuth, requireRole("borrower"), loanController.list);
router.get("/me/:id", requireAuth, requireRole("borrower"), loanController.getOne);

export default router;