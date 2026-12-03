import "dotenv/config";
import app from "./backend/app.js";
import { connectDB } from "./backend/config/db.js";

const PORT = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/p2p_lender";

connectDB(MONGO_URI)
  .then(() => {
    app.listen(PORT, () => {
      console.log(`P2P Lender API running at http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Failed to connect to MongoDB:", err.message);
    process.exit(1);
  });