export function notFound(req, res) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(err, req, res, _next) {
  // res.statusCode is still 200 unless a handler changed it, so fall back to 500.
  const status = err.status || (res.statusCode && res.statusCode !== 200 ? res.statusCode : 500);
  if (process.env.NODE_ENV !== "production") console.error(err);

  if (err.code === "AI_UNAVAILABLE" || err.name === "AIUnavailable") {
    return res.status(503).json({
      code: "AI_UNAVAILABLE",
      message: err.message || "AI provider is temporarily unavailable. Please retry.",
      retryAfter: err.retryAfter ?? 30,
    });
  }
  if (err.name === "ZodError") {
    return res.status(400).json({
      code: "VALIDATION_ERROR",
      message: err.issues?.map((i) => i.message).join("; ") || "Invalid request input",
    });
  }
  if (err.name === "CastError") {
    return res.status(400).json({ message: "Invalid identifier or value in request." });
  }
  if (err.code === 11000) {
    return res.status(409).json({ message: "Duplicate record conflict" });
  }
  if (err.name === "ValidationError") {
    return res.status(400).json({ message: Object.values(err.errors).map((e) => e.message).join(", ") });
  }
  res.status(status || 500).json({ message: err.message || "Something went wrong on the server" });
}

/** Wraps async route handlers so rejected promises reach errorHandler. */
export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
