import express from "express";
import cors from "cors";
import { config } from "./config.js";
import healthRouter from "./routes/health.js";
import accountsRouter from "./routes/accounts.js";
import graphRouter from "./routes/graph.js";
import statsRouter from "./routes/stats.js";
import authRouter from "./routes/auth.js";
import { auth } from "./middleware/auth.js";
import { notFound, errorHandler } from "./middleware/errorHandler.js";

const app = express();

// Production-safe CORS: supports comma-separated FRONTEND_ORIGIN (e.g. "https://app.vercel.app,http://localhost:5173")
// Allows requests without Origin (curl, health checks, same-origin) and rejects unknown origins in production without using wildcard "*".
const corsOptions = {
  credentials: false,
  allowedHeaders: ["Content-Type", "Authorization"],
  origin(origin, cb) {
    // Allow non-browser / same-origin requests without Origin header
    if (!origin) return cb(null, true);
    if (config.allowedOrigins.includes(origin)) return cb(null, true);
    // In development, be permissive for localhost variants if FRONTEND_ORIGIN was left at default
    if (config.nodeEnv !== "production" && origin.startsWith("http://localhost:")) return cb(null, true);
    return cb(new Error(`CORS: origin not allowed: ${origin}`));
  },
};

app.use(cors(corsOptions));
app.use(express.json());

app.use("/api/health", healthRouter);
app.use("/api/auth", authRouter);
// Protected investigation APIs — JWT required
app.use("/api/stats", auth, statsRouter);
app.use("/api/accounts", auth, accountsRouter);
app.use("/api/graph", auth, graphRouter);

// 404 for unmatched routes
app.use(notFound);
app.use(errorHandler);

export default app;
