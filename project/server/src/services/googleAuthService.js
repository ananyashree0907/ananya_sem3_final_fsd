import admin from "firebase-admin";
import config from "../config/env.js";
import { HttpError } from "../utils/httpError.js";

let firebaseApp = null;

export function isGoogleAuthConfigured() {
  return Boolean(config.firebaseServiceAccountJson && String(config.firebaseServiceAccountJson).trim());
}

function getFirebaseApp() {
  if (firebaseApp) return firebaseApp;
  if (!isGoogleAuthConfigured()) {
    throw new HttpError(503, "Google sign-in is not configured on this server. Use email and password instead.");
  }
  let credentials;
  try {
    credentials = JSON.parse(config.firebaseServiceAccountJson);
  } catch {
    throw new HttpError(500, "Firebase service account configuration is invalid JSON.");
  }
  firebaseApp = admin.apps.length
    ? admin.app()
    : admin.initializeApp({
        credential: admin.credential.cert(credentials),
        projectId: credentials.project_id || config.firebaseProjectId || undefined,
      });
  return firebaseApp;
}

export async function verifyGoogleIdToken(idToken) {
  if (!isGoogleAuthConfigured()) {
    throw new HttpError(503, "Google sign-in is not configured on this server. Use email and password instead.");
  }
  try {
    const decoded = await admin.auth(getFirebaseApp()).verifyIdToken(idToken);
    if (!decoded?.email) throw new Error("Token has no email.");
    return decoded;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(401, "Google sign-in token is invalid or expired.");
  }
}

export default { isGoogleAuthConfigured, verifyGoogleIdToken };
