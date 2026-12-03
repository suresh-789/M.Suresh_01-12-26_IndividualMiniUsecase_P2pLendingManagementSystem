import { Router } from "express";
import * as adminController from "../controllers/admin.controller.js";
import * as repaymentController from "../controllers/repayment.controller.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();

// All admin review routes require an authenticated ADMIN.
router.use(requireAuth, requireRole("admin"));

router.get("/stats", adminController.stats);
router.get("/applications", adminController.list);
router.get("/applications/:id", adminController.details);
router.post("/applications/:id/decision", adminController.decide);
router.get("/applications/:id/history", adminController.history);

router.get("/repayments", repaymentController.adminList);
router.get("/repayments/stats", repaymentController.adminStats);
router.get("/repayments/:id", repaymentController.adminDetail);

// User management.
router.get("/users", adminController.listUsers);
router.get("/users/:id", adminController.userDetails);
router.patch("/users/:id/role", adminController.updateUserRole);
router.delete("/users/:id", adminController.deleteUser);

export default router;