import fs from "node:fs";
import path from "node:path";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import config, { SERVER_ROOT } from "./config/env.js";
import { errorHandler, notFound } from "./middleware/error.js";
import { apiLimiter } from "./middleware/rateLimit.js";
import adminRoutes from "./routes/admin.js";
import applicationsRoutes from "./routes/applications.js";
import authRoutes from "./routes/auth.js";
import calendarRoutes from "./routes/calendar.js";
import categoriesRoutes from "./routes/categories.js";
import dashboardRoutes from "./routes/dashboard.js";
import notificationsRoutes from "./routes/notifications.js";
import opportunitiesRoutes from "./routes/opportunities.js";
import preferencesRoutes from "./routes/preferences.js";
import recommendationsRoutes from "./routes/recommendations.js";
import remindersRoutes from "./routes/reminders.js";
import savedRoutes from "./routes/saved.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: false,
    })
  );
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (!config.isProd || config.clientUrls.includes(origin)) return callback(null, true);
        return callback(null, false);
      },
    })
  );
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (req, res) => {
    res.json({ ok: true, service: "opportrack-api", env: config.env, time: new Date().toISOString() });
  });

  app.use("/api", apiLimiter);
  app.use("/api/auth", authRoutes);
  app.use("/api/preferences", preferencesRoutes);
  app.use("/api/categories", categoriesRoutes);
  app.use("/api/opportunities", opportunitiesRoutes);
  app.use("/api/recommendations", recommendationsRoutes);
  app.use("/api/saved", savedRoutes);
  app.use("/api/applications", applicationsRoutes);
  app.use("/api/reminders", remindersRoutes);
  app.use("/api/notifications", notificationsRoutes);
  app.use("/api/calendar", calendarRoutes);
  app.use("/api/dashboard", dashboardRoutes);
  app.use("/api/admin", adminRoutes);

  app.use("/api", notFound);

  // Serve the built React app when it exists (production build or local `npm run build`).
  const clientDist = path.resolve(SERVER_ROOT, "..", "client", "dist");
  if (fs.existsSync(path.join(clientDist, "index.html"))) {
    app.use(express.static(clientDist));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api/")) return next();
      res.sendFile(path.join(clientDist, "index.html"));
    });
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

export default createApp;
