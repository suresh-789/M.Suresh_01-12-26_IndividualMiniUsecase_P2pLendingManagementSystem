import { Router } from "express";
import * as financialController from "../controllers/financial.controller.js";

const router = Router();

router.post("/", financialController.save);
router.get("/:userId", financialController.get);

export default router;