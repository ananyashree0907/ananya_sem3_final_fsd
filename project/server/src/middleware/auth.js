import { User } from "../models/User.js";
import { HttpError } from "../utils/httpError.js";
import { verifyToken } from "../utils/jwt.js";

export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    if (!header.startsWith("Bearer ")) {
      throw new HttpError(401, "Authentication required.");
    }
    const token = header.slice(7).trim();
    if (!token) throw new HttpError(401, "Authentication required.");
    let payload;
    try {
      payload = verifyToken(token);
    } catch {
      throw new HttpError(401, "Invalid or expired session. Please log in again.");
    }
    const user = await User.findById(payload.sub);
    if (!user || !user.isActive) {
      throw new HttpError(401, "Account is inactive or no longer exists.");
    }
    if ((user.tokenVersion || 0) !== (payload.tv || 0)) {
      throw new HttpError(401, "Session is no longer valid. Please log in again.");
    }
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

export function requireAdmin(req, res, next) {
  if (!req.user) return next(new HttpError(401, "Authentication required."));
  if (req.user.role !== "admin") {
    return next(new HttpError(403, "Admin access required."));
  }
  next();
}
