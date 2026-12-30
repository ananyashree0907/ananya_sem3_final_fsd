// Runs before any test module is imported, so config/env.js picks up the test
// environment (dotenv never overrides variables that are already set).
process.env.NODE_ENV = "test";
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/opportrack_test";
process.env.JWT_SECRET = "test-only-secret-not-used-in-production-0123456789";
process.env.JWT_EXPIRES_IN = "1h";
process.env.CLIENT_URL = "http://localhost:5173";
process.env.ADMIN_EMAIL = "admin@opportrack.test";
process.env.ADMIN_PASSWORD = "Admin@12345";
process.env.RESEND_API_KEY = "";
process.env.LLM_ENABLED = "false";
process.env.GEMINI_API_KEY = "";
process.env.FIREBASE_PROJECT_ID = "";
process.env.FIREBASE_SERVICE_ACCOUNT_JSON = "";
process.env.LINK_VALIDATION_ENABLED = "false";
process.env.RUN_DISCOVERY_ON_START = "false";
process.env.LOG_LEVEL = "error";
