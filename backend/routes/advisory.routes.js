import { Router } from "express";
import * as advisoryController from "../controllers/advisory.controller.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();

router.use(requireAuth);

// Borrower-only: acceptance % + AI-recommended better loan.
router.post("/borrower", requireRole("borrower"), advisoryController.borrower);
// Lender-only: invest / cautious / skip verdict.
router.get("/lender/:id", requireRole("lender"), advisoryController.lender);
// Admin-only: approve / reject / additional-info recommendation.
router.get("/admin/:id", requireRole("admin"), advisoryController.admin);

export default router;