import { DEFAULT_CATEGORIES } from "../constants.js";
import { UserPreferences } from "../models/UserPreferences.js";
import { canonicalSkillName, skillKey } from "./normalize.js";

const CATEGORY_NAME_BY_KEY = Object.fromEntries(DEFAULT_CATEGORIES.map((c) => [c.key, c.name]));

const EXPERIENCE_TEXT = {
  student: "Student",
  fresher: "Fresher",
  mid: "Mid-level",
  senior: "Senior",
  any: "Any experience",
};

const DAY_MS = 24 * 60 * 60 * 1000;

export const ELIGIBILITY_DISCLAIMER =
  "Automated match based on your profile and the listing details. It does not guarantee eligibility — always verify requirements on the official page.";

export function serializePreferences(prefs) {
  if (!prefs) return null;
  const raw = typeof prefs.toObject === "function" ? prefs.toObject() : prefs;
  return {
    fullName: raw.fullName || "",
    qualification: raw.qualification || "",
    college: raw.college || "",
    graduationYear: raw.graduationYear ?? null,
    skills: raw.skills || [],
    preferredCategories: raw.preferredCategories || [],
    preferredLocation: raw.preferredLocation || "",
    remotePreference: raw.remotePreference || "any",
    experienceLevel: raw.experienceLevel || "student",
    preferredStipendMin: raw.preferredStipendMin ?? 0,
    remindersEnabled: raw.remindersEnabled !== false,
    reminderOffsetsDays: raw.reminderOffsetsDays || [7, 3, 1, 0],
    timezone: raw.timezone || "Asia/Kolkata",
    emailNotifications: {
      deadlineReminders: raw.emailNotifications?.deadlineReminders !== false,
      newMatches: raw.emailNotifications?.newMatches !== false,
      applicationFollowUps: raw.emailNotifications?.applicationFollowUps !== false,
      account: raw.emailNotifications?.account !== false,
    },
    inAppNotifications: {
      deadlineReminders: raw.inAppNotifications?.deadlineReminders !== false,
      newMatches: raw.inAppNotifications?.newMatches !== false,
      applicationFollowUps: raw.inAppNotifications?.applicationFollowUps !== false,
    },
    updatedAt: raw.updatedAt,
  };
}

export async function getPreferences(userId) {
  let prefs = await UserPreferences.findOne({ userId });
  if (!prefs) {
    try {
      prefs = await UserPreferences.create({ userId });
    } catch (error) {
      if (error?.code === 11000) prefs = await UserPreferences.findOne({ userId });
      else throw error;
    }
  }
  return prefs;
}

function locationMatches(preferredLocation, location) {
  const pref = String(preferredLocation || "").trim().toLowerCase();
  if (!pref) return false;
  const loc = String(location || "").toLowerCase();
  if (!loc) return false;
  return pref
    .split(/[,/]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .some((part) => loc.includes(part) || part.includes(loc.split(",")[0].trim()));
}

/**
 * Deterministic, explainable match scoring between a user's preferences and an
 * opportunity. Pure function — no DB access, no network. Returns a 0-100 score
 * with human-readable reasons, matching/missing skills, and a disclaimer.
 */
export function scoreMatch(prefsInput, opportunity, now = new Date()) {
  const prefs = prefsInput || {};
  const opp = opportunity || {};
  const reasons = [];

  // 1) Skills — 40 points
  const required = [];
  const seenRequired = new Set();
  for (const skill of opp.requiredSkills || []) {
    const canonical = canonicalSkillName(skill);
    const key = skillKey(canonical);
    if (!key || seenRequired.has(key)) continue;
    seenRequired.add(key);
    required.push(canonical);
  }
  const userSkillMap = new Map();
  for (const skill of prefs.skills || []) {
    const canonical = canonicalSkillName(skill);
    const key = skillKey(canonical);
    if (key) userSkillMap.set(key, canonical);
  }
  const matchingSkills = [];
  const missingSkills = [];
  for (const skill of required) {
    if (userSkillMap.has(skillKey(skill))) matchingSkills.push(skill);
    else missingSkills.push(skill);
  }

  let skillScore = 0;
  if (required.length === 0) {
    skillScore = 14;
  } else if (userSkillMap.size === 0) {
    skillScore = 8;
    reasons.push("Add your skills in your profile to see how well you match required skills.");
  } else {
    skillScore = Math.round((40 * matchingSkills.length) / required.length);
    if (matchingSkills.length > 0) {
      reasons.push(`You have ${matchingSkills.length} of ${required.length} required skills: ${matchingSkills.join(", ")}.`);
    } else {
      reasons.push(`None of the listed required skills (${required.slice(0, 4).join(", ")}) are on your profile yet.`);
    }
    if (missingSkills.length > 0) {
      reasons.push(`Skills to build for this role: ${missingSkills.slice(0, 5).join(", ")}.`);
    }
  }

  // 2) Category — 20 points
  const preferredCategories = prefs.preferredCategories || [];
  let categoryScore = 0;
  if (preferredCategories.length === 0) {
    categoryScore = 10;
  } else if (preferredCategories.includes(opp.category)) {
    categoryScore = 20;
    reasons.push(`Matches your preferred category: ${CATEGORY_NAME_BY_KEY[opp.category] || opp.category}.`);
  }

  // 3) Location / work mode — 15 points
  const remotePref = prefs.remotePreference || "any";
  const prefLocation = prefs.preferredLocation || "";
  let locationScore = 0;
  const matchedLocation = locationMatches(prefLocation, opp.location);
  const workMode = opp.workMode || (opp.isRemote ? "remote" : "onsite");
  if (remotePref === "remote") {
    if (opp.isRemote || workMode === "remote") {
      locationScore = 15;
      reasons.push("Remote role matches your remote-work preference.");
    } else if (workMode === "hybrid") {
      locationScore = 10;
      if (matchedLocation) reasons.push(`Hybrid role in ${opp.location}, which matches your location preference.`);
    } else if (matchedLocation) {
      locationScore = 8;
      reasons.push(`On-site role in ${opp.location}, which matches your location preference.`);
    }
  } else if (remotePref === "hybrid") {
    if (workMode === "hybrid") {
      locationScore = 15;
      reasons.push("Hybrid role matches your work-mode preference.");
      if (matchedLocation) reasons.push(`Located in ${opp.location}.`);
    } else if (matchedLocation) {
      locationScore = 12;
      reasons.push(`Located in ${opp.location}, which matches your location preference.`);
    } else if (opp.isRemote) {
      locationScore = 7;
    }
  } else if (remotePref === "onsite") {
    if (workMode === "onsite") {
      locationScore = 15;
      reasons.push("On-site role matches your work-mode preference.");
      if (matchedLocation) reasons.push(`Located in ${opp.location}.`);
    } else if (matchedLocation) {
      locationScore = 12;
      reasons.push(`Located in ${opp.location}, which matches your location preference.`);
    } else if (workMode === "hybrid") {
      locationScore = 8;
    }
  } else {
    // "any"
    if (prefLocation) {
      if (matchedLocation) {
        locationScore = 15;
        reasons.push(`Located in ${opp.location || "your preferred location"}.`);
      } else if (opp.isRemote) {
        locationScore = 12;
        reasons.push("Remote role — accessible from anywhere.");
      } else {
        locationScore = 3;
      }
    } else {
      locationScore = 10;
    }
  }

  // 4) Experience level — 10 points
  const userExp = prefs.experienceLevel || "student";
  const oppExp = opp.experienceLevel || "any";
  let experienceScore = 0;
  if (oppExp === "any") {
    experienceScore = 10;
    reasons.push("Open to all experience levels.");
  } else if (oppExp === userExp) {
    experienceScore = 10;
    reasons.push(`Experience level fits: ${EXPERIENCE_TEXT[oppExp] || oppExp}.`);
  } else if (userExp === "student" && oppExp === "fresher") {
    experienceScore = 8;
    reasons.push("Fresher-friendly role — suitable for students graduating soon.");
  } else if (userExp === "fresher" && oppExp === "student") {
    experienceScore = 9;
    reasons.push("Open to students; your profile fits this entry-level listing.");
  } else if (userExp === "mid" && oppExp === "fresher") {
    experienceScore = 4;
  }

  // 5) Compensation — 8 points
  const minComp = Number(prefs.preferredStipendMin) || 0;
  let compensationScore = 0;
  if (minComp > 0) {
    const amount = Number(opp.compensationAmount);
    if (opp.isPaid && Number.isFinite(amount) && amount > 0) {
      if (amount >= minComp) {
        compensationScore = 8;
        reasons.push(`Compensation meets your minimum (listed: ${opp.compensationText || "see listing"}).`);
      } else {
        compensationScore = 2;
        reasons.push(`Listed compensation may be below your minimum (listed: ${opp.compensationText || "not clear"}).`);
      }
    } else if (opp.compensationType === "none") {
      compensationScore = 0;
    } else {
      compensationScore = 2;
    }
  } else {
    compensationScore = 5;
  }

  // 6) Deadline urgency — 7 points
  let urgencyScore = 0;
  if (opp.deadline) {
    const deadline = new Date(opp.deadline);
    const daysLeft = (deadline.getTime() - new Date(now).getTime()) / DAY_MS;
    if (daysLeft < 0) {
      urgencyScore = 0;
    } else if (daysLeft <= 7) {
      urgencyScore = 7;
      reasons.push(`Closing soon — about ${Math.max(1, Math.ceil(daysLeft))} day(s) left to apply.`);
    } else if (daysLeft <= 30) {
      urgencyScore = 5;
      reasons.push(`Deadline coming up in about ${Math.ceil(daysLeft)} days.`);
    } else {
      urgencyScore = 3;
    }
  } else {
    urgencyScore = 2;
  }

  const total = Math.max(0, Math.min(100, Math.round(skillScore + categoryScore + locationScore + experienceScore + compensationScore + urgencyScore)));

  if (reasons.length === 0) {
    reasons.push("Complete your profile preferences to get more personalized reasons.");
  }

  return {
    score: total,
    reasons: reasons.slice(0, 6),
    matchingSkills,
    missingSkills,
    breakdown: {
      skills: skillScore,
      category: categoryScore,
      location: locationScore,
      experience: experienceScore,
      compensation: compensationScore,
      urgency: urgencyScore,
    },
    eligibilityNote: ELIGIBILITY_DISCLAIMER,
  };
}

export default { scoreMatch, getPreferences, serializePreferences, ELIGIBILITY_DISCLAIMER };
