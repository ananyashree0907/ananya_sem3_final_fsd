import crypto from "node:crypto";

const TRACKING_PARAMS = new Set([
  "gclid",
  "fbclid",
  "mc_cid",
  "mc_eid",
  "ref",
  "refid",
  "referrer",
  "trackingid",
  "trk",
  "trkinfo",
  "source",
  "src",
  "lipi",
  "licu",
  "midtoken",
  "midsig",
  "otptoken",
  "originalreferer",
]);

export function isHttpUrl(value) {
  try {
    const url = new URL(String(value));
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** Lowercase host, drop www, fragment, trailing slash, tracking params; sort query. */
export function canonicalizeUrl(raw) {
  if (!raw) return "";
  try {
    const url = new URL(String(raw).trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    url.hash = "";
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (!host || !host.includes(".")) return "";
    let port = url.port;
    if ((url.protocol === "http:" && port === "80") || (url.protocol === "https:" && port === "443")) {
      port = "";
    }
    let pathname = url.pathname.replace(/\/{2,}/g, "/");
    if (pathname.length > 1) pathname = pathname.replace(/\/+$/, "");
    if (!pathname) pathname = "/";
    const params = [...url.searchParams.entries()]
      .filter(([key]) => {
        const lower = key.toLowerCase();
        return !lower.startsWith("utm_") && !TRACKING_PARAMS.has(lower);
      })
      .sort(([a], [b]) => a.localeCompare(b));
    const query = params.length ? `?${new URLSearchParams(params).toString()}` : "";
    return `${url.protocol}//${host}${port ? `:${port}` : ""}${pathname}${query}`;
  } catch {
    return "";
  }
}

export function sha256(value, length = 64) {
  return crypto.createHash("sha256").update(String(value)).digest("hex").slice(0, length);
}

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString("hex");
}

export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function truncate(value, max = 200) {
  const clean = String(value || "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

/** Slug used for grouping possible duplicate listings (same normalized title + org). */
export function duplicateGroupKey(title, organization) {
  const group = normalizeText(`${title || ""} ${organization || ""}`);
  if (!group) return "";
  return sha256(group, 24);
}
