import express from "express";

const app = express();

// Middleware (to read JSON)
app.use(express.json());

// Test route
app.get("/", (req, res) => {
  res.send("Backend is running 🚀");
});

export default app;