import mongoose from "mongoose";
import { getConfig } from "../config/index.js";

const globalCache = globalThis.__edumindMongo || { conn: null, promise: null };
globalThis.__edumindMongo = globalCache;

/**
 * Reuses a single cached Mongoose connection across Vercel Function invocations.
 */
export async function connectMongo() {
  if (globalCache.conn && mongoose.connection.readyState === 1) {
    return globalCache.conn;
  }
  // A warm serverless instance can outlive its Atlas socket: drop the stale handle and reconnect.
  if (globalCache.conn && [0, 3].includes(mongoose.connection.readyState)) {
    globalCache.conn = null;
    globalCache.promise = null;
  }

  if (!globalCache.promise) {
    const { MONGO_URI, MONGO_DB_NAME, NODE_ENV } = getConfig();
    mongoose.set("strictQuery", true);
    mongoose.set("bufferCommands", false);

    globalCache.promise = mongoose
      .connect(MONGO_URI, {
        dbName: MONGO_DB_NAME,
        maxPoolSize: 5,
        serverSelectionTimeoutMS: 8000,
        autoIndex: NODE_ENV !== "production",
      })
      .then((conn) => {
        globalCache.conn = conn;
        return conn;
      })
      .catch((err) => {
        globalCache.promise = null;
        throw err;
      });
  }

  return globalCache.promise;
}

/**
 * Middleware that ensures MongoDB is connected before handling API routes
 * (skips liveness and OpenAPI docs).
 */
export function ensureMongo(req, res, next) {
  if (req.path === "/api/health" || req.path === "/api/docs" || req.path === "/") {
    return next();
  }
  connectMongo()
    .then(() => next())
    .catch(next);
}
