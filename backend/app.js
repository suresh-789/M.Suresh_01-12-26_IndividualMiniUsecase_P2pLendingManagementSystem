import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import authRoutes from "./routes/auth.routes.js";
import financialRoutes from "./routes/financial.routes.js";
import loanRoutes from "./routes/loan.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import lenderRoutes from "./routes/lender.routes.js";
import borrowerRoutes from "./routes/borrower.routes.js";
import chatRoutes from "./routes/chat.routes.js";
import advisoryRoutes from "./routes/advisory.routes.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.use(express.json());
app.use(cors({
    origin: process.env.FRONTEND_URL,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "x-user-id"]
}));

app.use("/api/auth", authRoutes);
app.use("/api/financial", financialRoutes);
app.use("/api/loans", loanRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/lender", lenderRoutes);
app.use("/api/borrower", borrowerRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/ai", advisoryRoutes);

app.get("/api/health", (req, res) => res.json({ ok: true }));

app.use(notFound);
app.use(errorHandler);

export default app;