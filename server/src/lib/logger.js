import pino from "pino";
import { randomUUID } from "crypto";

export const logger = pino({
  level: process.env.LOG_LEVEL || (process.env.NODE_ENV === "test" ? "silent" : "info"),
  base: undefined,
});

export function requestLogger(req, res, next) {
  const requestId = req.get("x-vercel-id") || req.get("x-request-id") || randomUUID();
  req.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);

  const start = Date.now();
  res.on("finish", () => {
    logger.info({
      requestId,
      method: req.method,
      path: req.originalUrl?.split("?")[0],
      status: res.statusCode,
      latencyMs: Date.now() - start,
    });
  });
  next();
}
