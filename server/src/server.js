import http from "node:http";
import config from "./config/env.js";
import { connectDb, disconnectDb } from "./config/db.js";
import { createApp } from "./app.js";
import { startScheduler, stopScheduler } from "./jobs/scheduler.js";
import { ensureDefaultCategories } from "./services/categoryService.js";
import logger from "./utils/logger.js";

async function main() {
  await connectDb();
  await ensureDefaultCategories();
  const app = createApp();
  const server = http.createServer(app);

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(config.port, () => resolve());
  });
  logger.info(`OpporTrack API listening on http://localhost:${config.port} (${config.env})`);
  startScheduler();

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`${signal} received — shutting down gracefully.`);
    stopScheduler();
    server.close(async () => {
      try {
        await disconnectDb();
      } catch (error) {
        logger.warn("Error while closing MongoDB connection:", error.message);
      }
      process.exit(0);
    });
    const force = setTimeout(() => process.exit(1), 8000);
    if (typeof force.unref === "function") force.unref();
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch(async (error) => {
  logger.error("Failed to start OpporTrack server:", error);
  try {
    await disconnectDb();
  } catch {
    // ignore
  }
  process.exit(1);
});
