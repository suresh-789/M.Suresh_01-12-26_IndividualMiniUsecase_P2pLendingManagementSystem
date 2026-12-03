import { Router } from "express";
import * as lenderController from "../controllers/lender.controller.js";
import * as repaymentController from "../controllers/repayment.controller.js";
import * as payoffController from "../controllers/payoff.controller.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();

// All lender routes require an authenticated LENDER.
router.use(requireAuth, requireRole("lender"));

router.get("/dashboard", lenderController.dashboard);
router.get("/applications", lenderController.list);
router.get("/applications/:id", lenderController.details);
router.get("/applications/:id/funding", lenderController.funding);

router.post("/investments", lenderController.invest);
router.get("/investments", lenderController.listInvestments);
router.get("/investments/:id", lenderController.investmentDetails);
router.get("/portfolio", lenderController.portfolio);
router.get("/recommendations", lenderController.recommendations);

router.get("/repayments", repaymentController.lenderList);
router.get("/repayments/:investmentId", repaymentController.lenderDetail);

// Early payoff (prepay) requests from borrowers of your investments.
router.get("/payoffs", payoffController.lenderList);
router.post("/payoffs/:requestId/decision", payoffController.lenderDecide);

export default router;