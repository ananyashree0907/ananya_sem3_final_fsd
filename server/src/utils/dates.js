/**
 * Date/deadline parsing utilities. All date-only values and text deadlines are
 * interpreted as 23:59:59.999 IST (Asia/Kolkata, UTC+05:30) on that day.
 */
import { IST_OFFSET_MINUTES } from "../constants.js";

const IST_MS = IST_OFFSET_MINUTES * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const MONTHS = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

const MONTH_PATTERN =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";

const DATE_TOKEN = `(?:\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}[/-]\\d{1,2}[/-]\\d{2,4}|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_PATTERN}\\.?,?\\s+\\d{4}|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_PATTERN}\\.?|${MONTH_PATTERN}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s*\\d{4})?)`;

const DEADLINE_CONTEXT =
  "(?:apply\\s+(?:by|before)|applications?\\s+(?:close|closes|deadline)(?:\\s+(?:on|is))?|last\\s+date(?:\\s+to\\s+apply)?(?:\\s+is)?|last\\s+day\\s+to\\s+apply|registration\\s+(?:(?:closes?|ends?|deadline)(?:\\s+(?:on|is))?)|register\\s+(?:by|before)|submission\\s+deadline(?:\\s+is)?|deadline(?:\\s+is)?|closes?\\s+on|ends?\\s+on|due\\s+date(?:\\s+is)?|apply\\s+within)";

const DEADLINE_RE = new RegExp(`${DEADLINE_CONTEXT}\\s*[:\\-–]?\\s*(${DATE_TOKEN})`, "i");
const OPEN_RE = new RegExp(
  `(?:applications?\\s+open(?:s)?(?:\\s+(?:on|from))?|registration\\s+opens?(?:\\s+on)?|starts?\\s+on)\\s*[:\\-–]?\\s*(${DATE_TOKEN})`,
  "i"
);

export function istParts(date) {
  const shifted = new Date(date.getTime() + IST_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
  };
}

export function istDateKey(date) {
  const { year, month, day } = istParts(date);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Convert an IST wall-clock time to a UTC Date. */
export function istToUtc(year, month, day, hour = 23, minute = 59, second = 59, ms = 999) {
  return new Date(Date.UTC(year, month - 1, day, hour, minute, second, ms) - IST_MS);
}

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function buildDate(year, month, day, now, { hasExplicitYear = true, allowRoll = true } = {}) {
  let y = year;
  if (!Number.isFinite(y) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
  if (y < 100) y += 2000;
  if (y < 1970 || y > 2200) return null;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(y, month)) return null;
  if (!hasExplicitYear && allowRoll) {
    const today = istParts(now);
    const candidateKey = y * 10000 + month * 100 + day;
    const todayKey = today.year * 10000 + today.month * 100 + today.day;
    if (candidateKey < todayKey) y += 1;
  }
  return { year: y, month, day };
}

/**
 * Parse a date token (or ISO datetime) into a UTC Date.
 * Date-only tokens return 23:59:59.999 IST. ISO datetimes with an explicit
 * timezone are kept as exact instants; naive datetimes are treated as IST.
 */
export function parseDateToken(rawToken, { now = new Date(), allowRoll = true } = {}) {
  if (!rawToken) return null;
  let token = String(rawToken).trim().replace(/\s+/g, " ");
  if (!token) return null;

  // Exact ISO instant with timezone (e.g. 2026-12-25T17:00:00Z or +05:30)
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/i.test(token)) {
    const parsed = new Date(token);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  // Naive ISO datetime: treat the clock time as IST.
  const isoDateTime = token.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (isoDateTime) {
    const [, y, m, d, hh, mm, ss] = isoDateTime;
    if (Number(hh) > 23 || Number(mm) > 59 || Number(ss || 0) > 59) return null;
    const built = buildDate(Number(y), Number(m), Number(d), now, { allowRoll: false });
    return built ? istToUtc(built.year, built.month, built.day, Number(hh), Number(mm), Number(ss || 0), 0) : null;
  }

  token = token
    .replace(/\b(\d{1,2})(?:st|nd|rd|th)\b/gi, "$1")
    .replace(/\./g, (match, offset) =>
      // keep dots only inside decimal/ISO-like tokens; month abbreviations may have a dot
      offset > 0 && /\d/.test(token[offset - 1]) ? match : " "
    )
    .replace(/,/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!token) return null;

  let match = token.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (match) {
    const built = buildDate(Number(match[1]), Number(match[2]), Number(match[3]), now, {
      allowRoll: false,
    });
    return built ? istToUtc(built.year, built.month, built.day) : null;
  }

  match = token.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/);
  if (match) {
    const first = Number(match[1]);
    const second = Number(match[2]);
    const year = Number(match[3]);
    let day = first;
    let month = second;
    if (first > 12 && second <= 12) {
      day = first;
      month = second;
    } else if (second > 12 && first <= 12) {
      month = first;
      day = second;
    }
    const built = buildDate(year, month, day, now, { allowRoll: false });
    return built ? istToUtc(built.year, built.month, built.day) : null;
  }

  // 25 Dec 2026 / 25 Dec
  match = token.match(/^(\d{1,2})(?:\s+(?:of\s+)?)?([a-z]+)\.?(?:\s+(\d{4}))?$/i);
  if (match && MONTHS[match[2].toLowerCase()]) {
    const day = Number(match[1]);
    const month = MONTHS[match[2].toLowerCase()];
    const hasYear = Boolean(match[3]);
    const year = hasYear ? Number(match[3]) : istParts(now).year;
    const built = buildDate(year, month, day, now, { hasExplicitYear: hasYear, allowRoll });
    return built ? istToUtc(built.year, built.month, built.day) : null;
  }

  // Dec 25, 2026 / Dec 25
  match = token.match(/^([a-z]+)\.?\s+(\d{1,2})(?:\s+(\d{4}))?$/i);
  if (match && MONTHS[match[1].toLowerCase()]) {
    const month = MONTHS[match[1].toLowerCase()];
    const day = Number(match[2]);
    const hasYear = Boolean(match[3]);
    const year = hasYear ? Number(match[3]) : istParts(now).year;
    const built = buildDate(year, month, day, now, { hasExplicitYear: hasYear, allowRoll });
    return built ? istToUtc(built.year, built.month, built.day) : null;
  }

  return null;
}

/** Parse an adapter/API date field (Date object, ISO string, or text date). */
export function parseDateField(value, now = new Date()) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const parsed = parseDateToken(value, { now, allowRoll: true });
  return parsed;
}

/** Look for "Apply by <date>", "Deadline: <date>", etc. in free text. */
export function extractDeadlineFromText(text, now = new Date()) {
  if (!text) return null;
  const match = DEADLINE_RE.exec(String(text));
  if (!match) return null;
  return parseDateToken(match[1], { now, allowRoll: true });
}

export function extractOpenDateFromText(text, now = new Date()) {
  if (!text) return null;
  const match = OPEN_RE.exec(String(text));
  if (!match) return null;
  return parseDateToken(match[1], { now, allowRoll: true });
}

/**
 * Reminder time for a deadline offset.
 * Offset 0 ("on deadline day") fires at 09:00 IST on the deadline date
 * (or at the deadline itself if it is earlier that day).
 */
export function computeReminderTime(deadline, offsetDays) {
  const deadlineDate = deadline instanceof Date ? deadline : new Date(deadline);
  if (Number.isNaN(deadlineDate.getTime())) return null;
  const offset = Number(offsetDays);
  if (!Number.isFinite(offset) || offset < 0) return null;
  if (offset > 0) return new Date(deadlineDate.getTime() - offset * DAY_MS);
  const { year, month, day } = istParts(deadlineDate);
  const morning = istToUtc(year, month, day, 9, 0, 0, 0);
  return morning.getTime() <= deadlineDate.getTime() ? morning : deadlineDate;
}

export function addDays(date, days) {
  return new Date(new Date(date).getTime() + days * DAY_MS);
}

export function daysBetween(later, earlier = new Date()) {
  return (new Date(later).getTime() - new Date(earlier).getTime()) / DAY_MS;
}

export function isPast(date, now = new Date()) {
  return Boolean(date) && new Date(date).getTime() < new Date(now).getTime();
}
