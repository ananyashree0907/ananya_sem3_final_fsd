import { AdminLog } from "../models/AdminLog.js";
import logger from "./logger.js";

/** Record an administrative action. Never throws (audit failures are logged). */
export async function logAdmin(adminId, action, targetType = "", targetId = "", details = {}) {
  try {
    await AdminLog.create({
      adminId,
      action,
      targetType,
      targetId: String(targetId || ""),
      details: details || {},
    });
  } catch (error) {
    logger.warn(`Failed to write AdminLog (${action}): ${error.message}`);
  }
}

export default logAdmin;
