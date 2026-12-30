import config from "../config/env.js";
import { EmailLog } from "../models/EmailLog.js";
import logger from "../utils/logger.js";

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderEmail({ heading, intro, items = [], ctaUrl = "", ctaLabel = "", footer = "" }) {
  const clientUrl = config.clientUrl;
  const rows = items
    .map(
      (item) => `<tr><td style="padding:10px 0;border-bottom:1px solid #e2e8f0;">
        <div style="font-weight:600;color:#0f172a;font-size:15px;">${escapeHtml(item.title)}</div>
        ${item.meta ? `<div style="color:#64748b;font-size:13px;margin-top:2px;">${escapeHtml(item.meta)}</div>` : ""}
        ${item.body ? `<div style="color:#334155;font-size:14px;margin-top:6px;line-height:1.5;">${escapeHtml(item.body)}</div>` : ""}
        ${item.url ? `<div style="margin-top:6px;"><a href="${escapeHtml(item.url)}" style="color:#4f46e5;font-size:13px;text-decoration:none;">Open in OpporTrack →</a></div>` : ""}
      </td></tr>`
    )
    .join("");

  return `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f1f5f9;font-family:Inter,Segoe UI,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
    <tr><td style="background:linear-gradient(135deg,#4f46e5,#7c3aed);padding:22px 26px;color:#fff;font-size:19px;font-weight:700;">OpporTrack</td></tr>
    <tr><td style="padding:26px;">
      <h1 style="margin:0 0 8px;font-size:20px;color:#0f172a;">${escapeHtml(heading)}</h1>
      ${intro ? `<p style="margin:0 0 14px;color:#475569;font-size:14px;line-height:1.6;">${escapeHtml(intro)}</p>` : ""}
      ${rows ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0">${rows}</table>` : ""}
      ${
        ctaUrl
          ? `<div style="margin-top:22px;"><a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;padding:11px 20px;border-radius:10px;font-size:14px;font-weight:600;">${escapeHtml(ctaLabel || "Open OpporTrack")}</a></div>`
          : ""
      }
      ${footer ? `<p style="margin:22px 0 0;color:#94a3b8;font-size:12px;line-height:1.5;">${escapeHtml(footer)}</p>` : ""}
    </td></tr>
    <tr><td style="padding:14px 26px;background:#f8fafc;color:#94a3b8;font-size:11px;">You are receiving this because of your OpporTrack notification settings. <a href="${escapeHtml(clientUrl)}/settings" style="color:#64748b;">Manage preferences</a></td></tr>
  </table>
</body></html>`;
}

async function postToResend({ to, subject, html, text }) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.resendApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: config.emailFrom, to: [to], subject, html, text: text || html }),
  });
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) {
    const message = payload?.message || payload?.error || `Resend responded with ${response.status}`;
    throw new Error(message);
  }
  return payload?.id || "";
}

/**
 * Send an email via Resend when configured; otherwise log it and record a
 * "skipped" EmailLog so the app keeps working without an API key.
 * Never throws — returns { status: "sent" | "failed" | "skipped", providerId, error }.
 */
export async function sendEmail({ to, subject, html, text, userId = null, template = "generic", dedupeKey = null }) {
  if (!to) {
    return { status: "skipped", providerId: "", error: "No recipient address." };
  }
  const log = {
    userId,
    to,
    subject,
    template,
    dedupeKey,
    status: "skipped",
    providerId: "",
    error: "",
  };

  if (!config.resendApiKey) {
    log.error = "RESEND_API_KEY is not configured; email skipped (logged only).";
    try {
      await EmailLog.create(log);
    } catch (error) {
      logger.warn("Failed to write EmailLog:", error.message);
    }
    logger.info(`[email skipped] to=${to} subject="${subject}"`);
    return { status: "skipped", providerId: "", error: log.error };
  }

  try {
    const providerId = await postToResend({ to, subject, html, text });
    log.status = "sent";
    log.providerId = providerId;
    try {
      await EmailLog.create(log);
    } catch (error) {
      logger.warn("Failed to write EmailLog:", error.message);
    }
    return { status: "sent", providerId, error: "" };
  } catch (error) {
    log.status = "failed";
    log.error = String(error.message || error).slice(0, 500);
    try {
      await EmailLog.create(log);
    } catch (logError) {
      logger.warn("Failed to write EmailLog:", logError.message);
    }
    logger.error(`Email send failed to=${to}: ${log.error}`);
    return { status: "failed", providerId: "", error: log.error };
  }
}

export default { sendEmail, renderEmail };
