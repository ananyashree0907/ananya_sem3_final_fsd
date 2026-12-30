export const IST = "Asia/Kolkata";

const DAY_MS = 24 * 60 * 60 * 1000;

export function cx(...values) {
  return values.filter(Boolean).join(" ");
}

export function initials(name = "", email = "") {
  const source = (name || email || "?").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

const dateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: IST, day: "numeric", month: "short", year: "numeric" });
const dateTimeFmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: IST,
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
const timeFmt = new Intl.DateTimeFormat("en-IN", { timeZone: IST, hour: "numeric", minute: "2-digit", hour12: true });
const weekdayFmt = new Intl.DateTimeFormat("en-IN", { timeZone: IST, weekday: "short", day: "numeric", month: "short" });

export function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return dateFmt.format(date);
}

export function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return `${dateTimeFmt.format(date)} IST`;
}

export function formatTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return timeFmt.format(date);
}

export function formatWeekday(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return weekdayFmt.format(date);
}

/** YYYY-MM-DD key in IST for a Date/ISO string. */
export function istDateKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: IST, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** "yyyy-MM-ddTHH:mm" in IST for <input type="datetime-local">. */
export function toIstInputValue(value) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: IST,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type)?.value || "";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return `${get("year")}-${get("month")}-${get("day")}T${hour}:${get("minute")}`;
}

/** Parse a datetime-local value as IST wall-clock and return an ISO UTC string. */
export function fromIstInputValue(value) {
  if (!value) return null;
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!match) return null;
  const [, y, m, d, hh, mm, ss] = match;
  const date = new Date(`${y}-${m}-${d}T${hh}:${mm}:${ss || "00"}+05:30`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function daysLeft(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Math.ceil((date.getTime() - Date.now()) / DAY_MS);
}

export function deadlineLabel(value) {
  if (!value) return { text: "No deadline listed", tone: "slate" };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { text: "No deadline listed", tone: "slate" };
  const diff = date.getTime() - Date.now();
  if (diff < 0) return { text: `Closed ${formatDate(date)}`, tone: "slate" };
  const days = Math.ceil(diff / DAY_MS);
  if (days <= 1) {
    const hours = Math.max(1, Math.floor(diff / (60 * 60 * 1000)));
    return { text: days <= 0 ? "Closes today" : hours <= 24 ? `Closes in ${hours}h` : "Closes in 1 day", tone: "rose" };
  }
  if (days <= 3) return { text: `Closes in ${days} days`, tone: "rose" };
  if (days <= 7) return { text: `Closes in ${days} days`, tone: "amber" };
  return { text: `Closes in ${days} days`, tone: "emerald" };
}

export function timeAgo(value) {
  if (!value) return "";
  const date = new Date(value);
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(date);
}

export function formatNumber(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  return new Intl.NumberFormat("en-IN").format(Number(value));
}

export const STATUS_LABELS = {
  interested: "Interested",
  saved: "Saved",
  applied: "Applied",
  assessment: "Assessment",
  interview: "Interview",
  selected: "Selected",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

export const STATUS_STYLES = {
  interested: "bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/15",
  saved: "bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-600/15",
  applied: "bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-600/15",
  assessment: "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/20",
  interview: "bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-600/15",
  selected: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15",
  rejected: "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/15",
  withdrawn: "bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-500/10",
};

export const WORK_MODE_LABELS = { remote: "Remote", hybrid: "Hybrid", onsite: "On-site", unknown: "Not specified" };
export const EXPERIENCE_LABELS = {
  student: "Student",
  fresher: "Fresher (0–1 yrs)",
  mid: "Mid-level (2–5 yrs)",
  senior: "Senior (5+ yrs)",
  any: "Any experience",
};
export const COMPENSATION_TYPE_LABELS = { stipend: "Stipend", salary: "Salary", prize: "Prize", none: "Unpaid", unknown: "Not specified" };

export const CATEGORY_FALLBACK = [
  { key: "internship", name: "Internships", color: "#4f46e5", icon: "Briefcase" },
  { key: "full_time_job", name: "Full-time Jobs", color: "#0ea5e9", icon: "Building2" },
  { key: "part_time_job", name: "Part-time Jobs", color: "#14b8a6", icon: "Clock" },
  { key: "hackathon", name: "Hackathons", color: "#f97316", icon: "Rocket" },
  { key: "coding_competition", name: "Coding Competitions", color: "#8b5cf6", icon: "Trophy" },
  { key: "scholarship", name: "Scholarships", color: "#eab308", icon: "GraduationCap" },
  { key: "fellowship", name: "Fellowships", color: "#ec4899", icon: "Sparkles" },
];

export function categoryMeta(key, categories = []) {
  return (
    categories.find((category) => category.key === key) ||
    CATEGORY_FALLBACK.find((category) => category.key === key) || { key, name: key, color: "#64748b", icon: "Sparkles" }
  );
}

export const REMINDER_OFFSET_OPTIONS = [
  { value: 10, label: "10 days before" },
  { value: 7, label: "7 days before" },
  { value: 5, label: "5 days before" },
  { value: 3, label: "3 days before" },
  { value: 2, label: "2 days before" },
  { value: 1, label: "1 day before" },
  { value: 0, label: "On deadline day" },
];

export const REFRESH_OFFSET_LABEL = (offset) => {
  if (offset === 0) return "On deadline day";
  if (offset === 1) return "1 day before";
  return `${offset} days before`;
};
