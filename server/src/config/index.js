import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGO_URI: z.string().min(1, "MONGO_URI is required"),
  MONGO_DB_NAME: z.string().trim().min(1).default("edumind_mern"),
  JWT_SECRET: z.string().min(1, "JWT_SECRET is required"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  CLIENT_URL: z.string().default("http://localhost:5173"),
  CLIENT_VERCEL_PROJECT: z.string().default(""),
  CLIENT_VERCEL_SCOPE: z.string().default(""),
  AI_PROVIDER: z.enum(["groq", "gemini", "openrouter", "mock"]).default("groq"),
  GROQ_API_KEY: z.string().default(""),
  GEMINI_API_KEY: z.string().default(""),
  OPENROUTER_API_KEY: z.string().default(""),
  REGISTRATION_OPEN: z.string().default("true"),
  AI_RATE_LIMIT_PER_MIN: z.coerce.number().int().positive().default(60),
  AI_DAILY_USER_LIMIT: z.coerce.number().int().positive().default(500),
  AI_DAILY_DEMO_LIMIT: z.coerce.number().int().positive().default(100),
  MOCK_DAILY_SESSION_LIMIT: z.coerce.number().int().positive().default(20),
  UPSTASH_REDIS_REST_URL: z.string().default(""),
  UPSTASH_REDIS_REST_TOKEN: z.string().default(""),
  MAIL_PROVIDER: z.enum(["resend", "mock", "disabled"]).default("disabled"),
  MAIL_API_KEY: z.string().default(""),
  MAIL_FROM: z.string().default(""),
  CLOUDINARY_CLOUD_NAME: z.string().default(""),
  CLOUDINARY_API_KEY: z.string().default(""),
  CLOUDINARY_API_SECRET: z.string().default(""),
  CLOUDINARY_URL: z.string().default(""),
  SENTRY_DSN: z.string().default(""),
  SENTRY_ENVIRONMENT: z.string().default(""),
  VAPID_PUBLIC_KEY: z.string().default(""),
  VAPID_PRIVATE_KEY: z.string().default(""),
  VAPID_SUBJECT: z.string().default("mailto:support@edumind.app"),
  CRON_SECRET: z.string().default(""),
  AI_PROVIDER_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(9000),
});

let cached = null;

export function getConfig() {
  if (cached) return cached;
  const parsed = envSchema.parse(process.env);
  if (parsed.NODE_ENV === "production" && parsed.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 characters in production.");
  }
  cached = parsed;
  return cached;
}
