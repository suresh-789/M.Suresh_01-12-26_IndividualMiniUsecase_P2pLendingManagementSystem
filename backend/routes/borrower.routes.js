import { Router } from "express";
import * as repaymentController from "../controllers/repayment.controller.js";
import * as payoffController from "../controllers/payoff.controller.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();

// All borrower repayment routes require an authenticated BORROWER.
router.use(requireAuth, requireRole("borrower"));

router.get("/repayments", repaymentController.borrowerList);
router.get("/repayments/:loanId", repaymentController.borrowerDetail);
router.post("/repayments/:repaymentId/pay", repaymentController.borrowerPay);

// Early payoff (prepay) requests: request -> lender approval -> borrower pays.
router.get("/payoffs", payoffController.borrowerList);
router.post("/payoffs", payoffController.borrowerCreate);
router.post("/payoffs/:requestId/pay", payoffController.borrowerPay);

export default router;