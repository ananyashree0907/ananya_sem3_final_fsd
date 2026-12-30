import { CATEGORY_KEYS, SKILL_ALIASES, SKILLS } from "../constants.js";
import { extractDeadlineFromText, extractOpenDateFromText, parseDateField } from "../utils/dates.js";
import { normalizeText, truncate } from "../utils/url.js";

const ALLOWED_SHORT = new Set(["c++", "c#", ".net"]);
const SKIP_DETECTION = new Set(["next", "go", "js", "ts", "ui", "ux", "ml", "restful"]);

const DETECT_ALIASES = Object.entries(SKILL_ALIASES)
  .filter(([alias]) => (alias.length >= 3 || ALLOWED_SHORT.has(alias)) && !SKIP_DETECTION.has(alias))
  .sort((a, b) => b[0].length - a[0].length)
  .map(([alias, canonical]) => {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return {
      alias,
      canonical,
      regex: new RegExp(`(?<![a-z0-9+#])${escaped}(?![a-z0-9+#])`, "i"),
    };
  });

/** Canonical display name for a free-text skill ("reactjs" -> "React"). */
export function canonicalSkillName(raw) {
  const value = String(raw || "").trim();
  if (!value) return "";
  const alias = value.toLowerCase();
  if (SKILL_ALIASES[alias]) return SKILL_ALIASES[alias];
  const cleaned = alias.replace(/\s+/g, " ");
  if (SKILL_ALIASES[cleaned]) return SKILL_ALIASES[cleaned];
  return value.slice(0, 50);
}

/** Comparable lowercase key for a skill. */
export function skillKey(raw) {
  return normalizeText(canonicalSkillName(raw));
}

export function extractSkills(text) {
  const haystack = String(text || "");
  if (!haystack) return [];
  const found = new Set();
  for (const entry of DETECT_ALIASES) {
    if (entry.regex.test(haystack)) found.add(entry.canonical);
  }
  return SKILLS.filter((skill) => found.has(skill));
}

const CATEGORY_KEYWORDS = {
  hackathon: [
    "hackathon",
    "hackfest",
    "hackathon",
    "buildathon",
    "makeathon",
    "innovation challenge",
    "hack-a-thon",
    "codefest",
    "sprint challenge",
    "datathon",
  ],
  coding_competition: [
    "coding competition",
    "coding contest",
    "competitive programming",
    "programming contest",
    "codeforces",
    "codechef",
    "leetcode contest",
    "ctf",
    "capture the flag",
    "hackerrank challenge",
    "hackerearth challenge",
    "algorithm challenge",
    "coding challenge",
    "icpc",
    "olympiad in informatics",
  ],
  scholarship: [
    "scholarship",
    "scholarships",
    "financial aid",
    "tuition",
    "bursary",
    "grant for students",
    "fellowship grant",
    "merit award",
    "education grant",
  ],
  fellowship: [
    "fellowship",
    "fellows program",
    "residency program",
    "incubator program",
    "accelerator program",
    "leadership program",
    "mentorship program",
    "young leaders",
    "ambassador program",
  ],
  internship: [
    "internship",
    "intern ",
    "interns ",
    "internship program",
    "summer intern",
    "winter intern",
    "research intern",
    "software engineering intern",
    "trainee",
    "apprentice",
  ],
  part_time_job: ["part-time", "part time", "freelance", "contract role", "contractor", "hourly", "moonlight"],
};

export function classifyCategory(text, hint = "") {
  const hintKey = String(hint || "").trim().toLowerCase();
  const cleaned = String(text || "").toLowerCase();
  const scores = {};
  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    let score = 0;
    for (const keyword of keywords) {
      if (cleaned.includes(keyword)) score += 1;
    }
    scores[category] = score;
  }
  const best = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
  if (best && best[1] > 0) {
    // A strong hint wins ties only.
    if (CATEGORY_KEYS.includes(hintKey) && scores[hintKey] === best[1]) return hintKey;
    return best[0];
  }
  if (CATEGORY_KEYS.includes(hintKey)) return hintKey;
  return "full_time_job";
}

export function classifyExperience(text, category = "") {
  const cleaned = String(text || "").toLowerCase();
  if (/\b(senior|staff|principal|lead engineer|head of|director|architect|5\+ years|7\+ years|8\+ years)\b/.test(cleaned)) {
    return "senior";
  }
  if (/\b(mid[- ]level|3\+ years|4\+ years|2\+ years|intermediate)\b/.test(cleaned)) return "mid";
  if (/\b(fresher|fresh graduate|entry[- ]level|graduate|junior|0[-–]1 year|0[-–]2 years|recent graduate)\b/.test(cleaned)) {
    return "fresher";
  }
  if (category === "internship" || /\b(students?|intern|undergraduate|pursuing|currently enrolled)\b/.test(cleaned)) {
    return "student";
  }
  return "any";
}

const CITY_PATTERNS = [
  "Bengaluru",
  "Bangalore",
  "Hyderabad",
  "Mumbai",
  "Pune",
  "Chennai",
  "Delhi",
  "New Delhi",
  "Noida",
  "Gurugram",
  "Gurgaon",
  "Kolkata",
  "Ahmedabad",
  "Jaipur",
  "Indore",
  "Kochi",
  "Chandigarh",
  "Lucknow",
  "Bhubaneswar",
  "Coimbatore",
  "Remote",
  "London",
  "New York",
  "San Francisco",
  "Berlin",
  "Toronto",
  "Singapore",
  "Dubai",
  "Sydney",
];

export function detectWorkMode(text, rawLocation = "") {
  const haystack = `${String(rawLocation || "")} ${String(text || "").slice(0, 4000)}`.toLowerCase();
  if (/\bhybrid\b/.test(haystack)) return { isRemote: false, workMode: "hybrid" };
  if (/\b(remote|work from home|work-from-home|wfh|telecommute|anywhere)\b/.test(haystack)) {
    return { isRemote: true, workMode: "remote" };
  }
  return { isRemote: false, workMode: "onsite" };
}

export function detectLocation(rawLocation = "", text = "") {
  const provided = String(rawLocation || "").trim();
  if (provided) return truncate(provided, 120);
  const source = String(text || "");
  const labelled = source.match(/(?:^|\n)\s*(?:location|job location|based in|office location)\s*[:\-–]\s*([^\n]{2,80})/i);
  if (labelled) return truncate(labelled[1], 120);
  for (const city of CITY_PATTERNS) {
    const re = new RegExp(`\\b${city.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    if (re.test(source)) return city === "Remote" ? "Remote" : `${city}, India`;
  }
  return "";
}

export function detectExperienceLevel(raw, text, category) {
  const explicit = String(raw || "").trim().toLowerCase();
  if (["student", "fresher", "mid", "senior", "any"].includes(explicit)) return explicit;
  return classifyExperience(text, category);
}

/** Best-effort numeric value from a compensation string. Returns monthly-equivalent estimate or null. */
export function parseCompensationAmount(text) {
  const raw = String(text || "");
  if (!raw) return null;
  if (/\b(unpaid|no stipend|without stipend|volunteer)\b/i.test(raw)) return 0;
  const cleaned = raw.replace(/,/g, "");
  const unitMultiplier = (unitRaw) => {
    const unit = String(unitRaw || "").toLowerCase();
    if (["k", "thousand"].includes(unit)) return 1000;
    if (["lpa", "lakh", "lakhs", "lac", "lacs"].includes(unit)) return 100000 / 12; // annual -> monthly
    if (["m", "million"].includes(unit)) return 1000000 / 12;
    return 1;
  };
  const currency = "(?:₹|rs\\.?|inr|\\$|usd|€|eur|£|gbp)";
  let match = cleaned.match(new RegExp(`${currency}\\s*([\\d]+(?:\\.\\d+)?)\\s*(k|lpa|lakhs?|lacs?|million|thousand|m\\b)?`, "i"));
  if (!match) {
    match = cleaned.match(/([\d]+(?:\.\d+)?)\s*(k|lpa|lakhs?|lacs?)\b/i);
  }
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return null;
  const monthly = amount * unitMultiplier(match[2]);
  // Plain small numbers likely already represent monthly amounts in rupees or dollars.
  if (!match[2] && amount < 100) return amount * 1000; // e.g. "$50/hr" or "50" -> 50k-ish monthly; conservative bump
  return Math.round(monthly);
}

export function detectCompensation(text, raw = {}, category = "") {
  const explicitText = String(raw.compensationText || raw.salary || "").trim();
  const haystack = (explicitText || String(text || "").slice(0, 3000)).replace(/\s+/g, " ");
  const sentenceMatch = haystack.match(
    /((?:₹|rs\.?|inr|\$|usd|€|eur|£|gbp)\s*[\d.,]+\s*(?:k|lpa|lakhs?|lacs?|million|m\b|\/month|per month|\/year|per annum|per year|hour|hr)?(?:\s*[-–to]+\s*(?:₹|rs\.?|inr|\$|usd|€|eur|£|gbp)?\s*[\d.,]+\s*(?:k|lpa|lakhs?|lacs?|million|m\b)?)?(?:\s*(?:\/|per\s*)(?:month|year|annum|hour|hr))?|stipend[^.\n]{0,60}|salary[^.\n]{0,60}|prize pool[^.\n]{0,60}|unpaid)/i
  );
  const compensationText = explicitText ? truncate(explicitText, 200) : sentenceMatch ? truncate(sentenceMatch[0], 200) : "";
  const amount = parseCompensationAmount(compensationText || haystack);
  const unpaid = /\b(unpaid|no stipend|without stipend)\b/i.test(compensationText || haystack);
  const isPaid = unpaid ? false : amount !== null ? amount > 0 : /\b(paid|stipend|salary|prize|compensation)\b/i.test(compensationText || haystack);
  let compensationType = "unknown";
  if (["hackathon", "coding_competition"].includes(category)) compensationType = compensationText ? "prize" : "unknown";
  else if (category === "internship") compensationType = compensationText ? "stipend" : "unknown";
  else if (["full_time_job", "part_time_job"].includes(category)) compensationType = compensationText ? "salary" : "unknown";
  else if (["scholarship", "fellowship"].includes(category)) compensationType = compensationText ? "stipend" : "unknown";
  return { compensationText, compensationAmount: amount, isPaid, compensationType, unpaid };
}

const ENTITY_MAP = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  rsquo: "'",
  lsquo: "'",
  ldquo: '"',
  rdquo: '"',
  ndash: "–",
  mdash: "—",
  hellip: "…",
  copy: "©",
  rupee: "₹",
};

export function decodeEntities(value) {
  return String(value || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : "";
    })
    .replace(/&([a-z]+);/gi, (match, name) => ENTITY_MAP[name.toLowerCase()] ?? match);
}

export function htmlToText(html) {
  let value = String(html || "");
  if (!value) return "";
  // If it does not look like HTML, just decode entities and normalize whitespace.
  if (!/<[a-z!/][\s\S]*>/i.test(value)) {
    return decodeEntities(value).replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  }
  value = value
    .replace(/<(script|style|noscript|svg|iframe)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/?(p|div|section|article|br|hr|li|ul|ol|h[1-6]|tr|table|blockquote)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  value = decodeEntities(value);
  return value
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function extractEligibility(text) {
  const source = String(text || "");
  if (!source) return "";
  const match = source.match(
    /(?:eligibility(?: criteria)?|who can apply|who should apply|requirements?|qualifications?)\s*[:\-–]?\s*([\s\S]{10,700}?)(?:\n\s*\n|(?:how to apply|apply (?:now|here|by)|deadline|last date|benefits|perks|about)\b)/i
  );
  if (match) return truncate(match[1].replace(/\s+/g, " "), 900);
  return "";
}

export function stripTitleNoise(title) {
  return String(title || "")
    .replace(/^\s*(?:new\s+)?(?:job|internship|hackathon|opportunity)\s*(?:alert|opening|opportunity)?\s*[:\-–|]\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function guessOrganization(title, fallback = "") {
  const fromFallback = String(fallback || "").trim();
  if (fromFallback) return truncate(fromFallback, 120);
  const match = String(title || "").match(/\s+(?:at|@)\s+([A-Z][\w&.,'\- ]{1,60})$/);
  if (match) return truncate(match[1].trim(), 120);
  const hiring = String(title || "").match(/^([A-Z][\w&.'\- ]{1,60})\s+(?:is hiring|hiring|recruiting|invites)\b/);
  if (hiring) return truncate(hiring[1].trim(), 120);
  return "";
}

export function extractDeadline(raw, text, now = new Date()) {
  if (raw !== undefined && raw !== null && raw !== "") {
    const parsed = parseDateField(raw, now);
    if (parsed) return parsed;
  }
  const fromText = extractDeadlineFromText(text, now);
  if (fromText) return fromText;
  return null;
}

export function extractOpenDate(raw, text, now = new Date()) {
  if (raw !== undefined && raw !== null && raw !== "") {
    const parsed = parseDateField(raw, now);
    if (parsed) return parsed;
  }
  return extractOpenDateFromText(text, now);
}

export { extractDeadlineFromText, extractOpenDateFromText };
