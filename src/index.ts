import cors from "cors";
import express from "express";
import { toNodeHandler } from "better-auth/node";
import { connectDB } from "./config/db.js";
import { env } from "./config/env.js";
import { auth } from "./lib/auth.js";
import adminRoutes from "./routes/admin.routes.js";
import authRoutes from "./routes/auth.routes.js";
import bookingsRoutes from "./routes/bookings.routes.js";
import paymentsRoutes, {
  stripeWebhookHandler,
} from "./routes/payments.routes.js";
import servicesRoutes from "./routes/services.routes.js";
import subscribersRoutes from "./routes/subscribers.routes.js";

const app = express();

// CORS with credentials for Better Auth & JWT client requests
app.use(
  cors({
    origin: [env.CLIENT_URL, "http://localhost:3000"],
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

import {
  signJwtForUser,
  verifyAuth,
} from "./middleware/auth.js";

// Ensure MongoDB connection on serverless cold starts
app.use(async (_req, _res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    next(err);
  }
});

// Stripe Webhook MUST receive raw body before express.json()
app.post(
  "/api/webhooks/stripe",
  express.raw({ type: "application/json" }),
  stripeWebhookHandler
);

// Must be registered BEFORE Better Auth's /api/auth/*splat wildcard
app.get("/api/auth/me", verifyAuth, (req, res) => {
  if (!req.user) {
    res.status(401).json({ message: "Unauthorized" });
    return;
  }
  const token = signJwtForUser(req.user);
  res.json({ user: req.user, token });
});

// Better Auth handler (Express v5 wildcard syntax)
app.all("/api/auth/*splat", toNodeHandler(auth));

app.use(express.json());

// Root & Health check
app.get("/", (_req, res) => {
  res.json({ status: "ok", service: "wedplan-server" });
});

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "wedplan-server" });
});

// Business Routes
app.use(authRoutes);
app.use(servicesRoutes);
app.use(bookingsRoutes);
app.use(adminRoutes);
app.use(paymentsRoutes);
app.use(subscribersRoutes);

// 404 Handler
app.use((_req, res) => {
  res.status(404).json({ message: "API route not found." });
});

// Global Error Handler
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    const message =
      err instanceof Error ? err.message : "Internal server error.";
    res.status(500).json({ message });
  }
);

async function startServer() {
  try {
    await connectDB();
    console.log("Connected to MongoDB");
    app.listen(env.PORT, () => {
      console.log(`WedPlan server listening on port ${env.PORT}`);
    });
  } catch (err) {
    console.error("Failed to start server:", err);
    process.exit(1);
  }
}

if (!process.env.VERCEL) {
  startServer();
}

export default app;
