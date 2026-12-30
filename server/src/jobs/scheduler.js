import cron from "node-cron";
import config from "../config/env.js";
import { runDiscoveryAll } from "../services/discoveryService.js";
import { processDueReminders } from "../services/reminderService.js";
import logger from "../utils/logger.js";

let tasks = [];
const inFlight = { discovery: false, reminders: false };

export async function runReminderTick(now = new Date()) {
  if (inFlight.reminders) return null;
  inFlight.reminders = true;
  try {
    const stats = await processDueReminders(now);
    if (stats.processed || stats.failed) {
      logger.info(
        `Reminder tick: processed=${stats.processed} notifications=${stats.notifications} emails=${stats.emailsAttempted} failed=${stats.failed}`
      );
    }
    return stats;
  } catch (error) {
    logger.error("Reminder tick failed:", error);
    return null;
  } finally {
    inFlight.reminders = false;
  }
}

export async function runDiscoveryTick() {
  if (inFlight.discovery) return null;
  inFlight.discovery = true;
  try {
    const logs = await runDiscoveryAll({ triggeredBy: "scheduler", notify: true });
    if (logs.length) {
      logger.info(
        `Discovery tick: ${logs.length} source(s) run — ${logs
          .map((log) => `${log.sourceName}: ${log.created} new`)
          .join(", ")}`
      );
    }
    return logs;
  } catch (error) {
    logger.error("Discovery tick failed:", error);
    return null;
  } finally {
    inFlight.discovery = false;
  }
}

export function startScheduler() {
  if (tasks.length) return;
  const timezone = "Asia/Kolkata";
  try {
    if (cron.validate(config.reminderCron)) {
      tasks.push(
        cron.schedule(config.reminderCron, () => {
          void runReminderTick();
        }, { timezone })
      );
    } else {
      logger.error(`Invalid REMINDER_CRON "${config.reminderCron}" — reminder job not scheduled.`);
    }
    if (cron.validate(config.discoveryCron)) {
      tasks.push(
        cron.schedule(config.discoveryCron, () => {
          void runDiscoveryTick();
        }, { timezone })
      );
    } else {
      logger.error(`Invalid DISCOVERY_CRON "${config.discoveryCron}" — discovery job not scheduled.`);
    }
  } catch (error) {
    logger.error("Failed to schedule background jobs:", error);
  }
  // Catch up on any reminders that fell due while the server was down.
  const kickoff = setTimeout(() => {
    void runReminderTick();
  }, 2500);
  if (typeof kickoff.unref === "function") kickoff.unref();
  logger.info(`Scheduler started (discovery: "${config.discoveryCron}", reminders: "${config.reminderCron}", tz: ${timezone})`);
}

export function stopScheduler() {
  for (const task of tasks) {
    try {
      task.stop();
    } catch (error) {
      logger.warn("Failed to stop cron task:", error.message);
    }
  }
  tasks = [];
}

export function schedulerStatus() {
  return { running: tasks.length > 0, ...inFlight };
}

export default { startScheduler, stopScheduler, runReminderTick, runDiscoveryTick, schedulerStatus };
