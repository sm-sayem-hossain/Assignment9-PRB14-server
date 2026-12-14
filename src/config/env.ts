import dotenv from "dotenv";

dotenv.config();

export const env = {
  PORT: Number(process.env.PORT) || 5000,
  CLIENT_URL: process.env.CLIENT_URL || "http://localhost:3000",
  SERVER_URL: process.env.SERVER_URL || "http://localhost:5000",
  MONGODB_URI:
    process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/wedplan",
  DB_NAME: process.env.DB_NAME || "wedplan",
  BETTER_AUTH_SECRET:
    process.env.BETTER_AUTH_SECRET || "dev-better-auth-secret-change-in-prod",
  JWT_SECRET: process.env.JWT_SECRET || "dev-jwt-secret-change-in-prod",
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || "",
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || "",
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY || "",
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET || "",
  ADMIN_EMAIL: process.env.ADMIN_EMAIL || "admin@wedplan.com",
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || "AdminPassword123!",
};
