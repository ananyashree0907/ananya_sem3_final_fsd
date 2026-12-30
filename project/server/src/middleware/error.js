import config from "../config/env.js";
import { logger } from "../utils/logger.js";
import { HttpError } from "../utils/httpError.js";

export function notFound(req, res, next) {
  next(new HttpError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  let status = err.status || err.statusCode || 500;
  let message = err.message || "Internal server error.";
  let details = err.details;

  if (err.name === "ValidationError" && err.errors) {
    status = 400;
    message = "Validation failed.";
    details = Object.values(err.errors).map((entry) => ({
      path: entry.path,
      message: entry.message,
    }));
  } else if (err.name === "CastError") {
    status = 400;
    message = "Invalid identifier or value.";
  } else if (err.code === 11000) {
    status = 409;
    message = "A record with these details already exists.";
  } else if (err.type === "entity.too.large") {
    status = 413;
    message = "Request body is too large.";
  } else if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    status = 400;
    message = "Malformed JSON request body.";
  }

  if (status >= 500) {
    logger.error(`${req.method} ${req.originalUrl} failed:`, err);
    if (config.isProd) message = "Something went wrong on our side. Please try again.";
  }

  const payload = { error: { message } };
  if (details) payload.error.details = details;
  if (!config.isProd && status >= 500 && err.stack) payload.error.stack = err.stack;
  res.status(status).json(payload);
}
