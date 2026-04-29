import "dotenv/config"; 
import express from "express";
import cors from "cors";
import appointmentRoutes from "./routes/appointment.routes";
 
const app = express();
const PORT = process.env.PORT || 3001;
 
// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(cors({ origin: "http://localhost:5173" })); // Vite default port
app.use(express.json());
 
// ─── Routes ──────────────────────────────────────────────────────────────────
app.use("/api/appointment", appointmentRoutes);
 
// ─── Health check ─────────────────────────────────────────────────────────────
app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});
 
// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
 
export default app;