import config from "../config/env.js";

const levels = { debug: 10, info: 20, warn: 30, error: 40 };
const threshold = levels[String(config.logLevel || "info").toLowerCase()] ?? levels.info;

function log(level, args) {
  if (levels[level] < threshold) return;
  if (config.isTest && level !== "error") return;
  const stamp = new Date().toISOString();
  const fn = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
  fn(`[${stamp}] [${level.toUpperCase()}]`, ...args);
}

export const logger = {
  debug: (...args) => log("debug", args),
  info: (...args) => log("info", args),
  warn: (...args) => log("warn", args),
  error: (...args) => log("error", args),
};

export default logger;
