import { Category } from "../models/Category.js";
import { DEFAULT_CATEGORIES } from "../constants.js";

const FALLBACK_MAP = Object.fromEntries(DEFAULT_CATEGORIES.map((category) => [category.key, category]));

/** Insert any missing default categories. Idempotent. */
export async function ensureDefaultCategories() {
  for (const category of DEFAULT_CATEGORIES) {
    await Category.updateOne({ key: category.key }, { $setOnInsert: category }, { upsert: true });
  }
  return listCategories();
}

export async function listCategories({ activeOnly = false } = {}) {
  const filter = activeOnly ? { isActive: true } : {};
  return Category.find(filter).sort({ order: 1, createdAt: 1 });
}

/**
 * Category metadata for a key: from DB when available, otherwise built-in
 * defaults (so scoring works before the DB is seeded).
 */
export async function getCategoryMeta(key) {
  const fromDb = await Category.findOne({ key }).lean();
  if (fromDb) return fromDb;
  return FALLBACK_MAP[key] || { key, name: key, color: "#4f46e5", icon: "Sparkles" };
}

export default { ensureDefaultCategories, listCategories, getCategoryMeta };
