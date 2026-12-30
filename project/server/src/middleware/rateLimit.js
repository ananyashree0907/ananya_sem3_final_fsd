import rateLimit from "express-rate-limit";
import config from "../config/env.js";

function makeLimiter({ windowMinutes, limit, message }) {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: () => config.isTest,
    handler: (req, res) => {
      res.status(429).json({ error: { message } });
    },
  });
}

export const apiLimiter = makeLimiter({
  windowMinutes: 15,
  limit: 600,
  message: "Too many requests. Please slow down and try again shortly.",
});

export const authLimiter = makeLimiter({
  windowMinutes: 15,
  limit: 40,
  message: "Too many authentication attempts. Please try again in a few minutes.",
});

export const passwordResetLimiter = makeLimiter({
  windowMinutes: 15,
  limit: 10,
  message: "Too many password reset requests. Please try again later.",
});
