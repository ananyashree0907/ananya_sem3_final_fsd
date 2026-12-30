
# OpporTrack

**OpporTrack** is a multi-user, AI-assisted opportunity discovery and tracking platform. It brings internships, full-time and part-time jobs, hackathons, coding competitions, scholarships and fellowships into one place — ranks them for each user with explainable match scores, and makes sure no deadline slips through.

> OpporTrack helps you **find, evaluate and track** opportunities. It never submits applications on your behalf.

---

## Features

### For everyone
- **Landing page, sign up, login, forgot/reset password** — email + password accounts with optional Google sign-in (Firebase).
- **Onboarding & profile setup** — full name, qualification, college, graduation year, skills, preferred categories, preferred location, remote preference, experience level and minimum stipend.
- **Dashboard** — saved count, active applications, upcoming interviews, strong matches, next 7 days of events, top matches and recent applications.
- **Discover** — search plus filters for category, skills, work mode, location, paid/unpaid, experience level and deadline range; sorts by newest, closing soon or best match; paginated results.
- **Opportunity details** — normalized listing data, eligibility text, required skills, compensation, deadline, source & verification status, explainable match breakdown, related opportunities and one-click save / track application.
- **AI Recommendations** — deterministic rule-based match score (0–100) with reasons, matching/missing skills and an eligibility note. An optional Gemini-powered explanation can rephrase the result without inventing facts.
- **Saved opportunities** — folders, tags and notes, with deadline reminders scheduled automatically.
- **My Applications** — track every opportunity through `interested → saved → applied → assessment → interview → selected / rejected / withdrawn`, with application date, deadline, interview date, follow-up date, notes and full status history. Add manual applications for anything not in the catalogue.
- **Reminders** — automatic deadline reminders (7/3/1/0 days before by default, customizable or switchable off), interview & follow-up reminders, and custom reminders. Delivered in-app and by email, with strict de-duplication.
- **Calendar** — month / week / day views (IST) combining saved-opportunity deadlines, application deadlines, interviews, follow-ups and custom reminders.
- **Notification Center** — deadline, application, new-match and account notifications; mark one/all read, delete, jump to the linked item.
- **Profile & Settings** — edit profile and preferences, tune reminder schedule and channels, review account details, send yourself a password-reset link and log out.

### For admins
- **Admin Dashboard** with tabs for:
  - **Overview** — users, live/flagged opportunities, saved entries, applications, 7-day discovery chart, category breakdown, source health and email delivery.
  - **Users** — search, filter by role, promote/demote, activate/deactivate (cannot demote/deactivate yourself; at least one active admin is always required).
  - **Opportunities** — filter by status, flagged or possible duplicates; edit category; verify/flag/unflag; remove, archive or restore; delete (cleans up related saves, reminders and applications).
  - **Sources** — add/edit/enable/disable/delete RSS feeds, JSON APIs (Remotive, Arbeitnow, Remote OK adapters) and the built-in seed source; run a single source on demand.
  - **Discovery logs** — every run with fetched/created/updated/skipped/flagged/expired counts, duration and errors.
  - **Categories** — create, edit, reorder, activate/deactivate and delete unused categories.
  - **Email logs** — sent / skipped / failed email records.
  - **Admin activity** — audit trail of every admin action with actor and timestamp.

### Automatic discovery
- Pluggable source adapters: curated **seed** data, **RSS**, **Remotive API**, **Arbeitnow API** and **Remote OK API**.
- Normalization pipeline: cleans HTML/titles, infers category, skills (canonical skill names), location, work mode, compensation, experience level, deadline and eligibility text.
- URL canonicalization + SHA-256 **dedupe keys**; same title + organization at another URL is linked as `possibleDuplicateOf` and flagged `possible_duplicate` (hidden from users until reviewed).
- Uncertain listings are **flagged, never invented**: `missing_deadline`, `missing_organization`, `possible_duplicate`, `broken_link` (with optional link validation).
- Expired listings are swept out of the user-facing catalogue; categories with no deadline stay visible.
- New matching opportunities trigger at most one `new_match` notification per user.

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, Vite, React Router, Tailwind CSS, Axios, lucide-react, Firebase Web SDK (optional Google sign-in) |
| Backend | Node.js (ESM), Express, Zod validation, JWT + bcryptjs, helmet, express-rate-limit |
| Database | MongoDB with Mongoose |
| Background jobs | node-cron (reminder delivery every minute, discovery every 30 minutes by default) |
| Email | Resend REST API (optional — logged as `skipped` when not configured) |
| AI | Deterministic rule-based scoring; optional Google Gemini explanation (grounded, JSON-only, falls back to rules) |
| Tests | Vitest + Supertest against a dedicated `opportrack_test` database |

The repository is an npm-workspaces monorepo:

```
Nexus AI/
├─ client/                  React + Vite + Tailwind frontend
│  └─ src/
│     ├─ pages/             Landing, Login, SignUp, ForgotPassword, ResetPassword, Onboarding,
│     │  └─ admin/          Dashboard, Discover, OpportunityDetails, Recommendations, Saved,
│     │                     Applications, Calendar, Notifications, Settings, Admin (+ admin tabs)
│     ├─ components/        Shared UI, AppLayout, OpportunityCard, MatchBreakdown, modals…
│     ├─ context/           AuthContext, ToastContext
│     └─ lib/               formatters, constants, firebase helper
├─ server/                  Express API + jobs + seed
│  └─ src/
│     ├─ routes/            auth, preferences, categories, opportunities, recommendations,
│     │                     saved, applications, reminders, notifications, calendar, dashboard, admin
│     ├─ services/          discovery, normalize, recommendation, reminder, notification,
│     │                     calendar, email, llm, googleAuth, category
│     ├─ models/            12 Mongoose models
│     ├─ jobs/              node-cron scheduler
│     ├─ seed/              seed script + curated seed opportunities
│     ├─ validation/        Zod schemas
│     └─ tests/             Vitest + Supertest suites
├─ .env.example
├─ vitest.config.js
└─ package.json
```

---

## Quick start

### Prerequisites
- Node.js 18+ (tested on Node 22)
- MongoDB running locally (e.g. `mongodb://127.0.0.1:27017/opportrack`) or a MongoDB Atlas URI

### Setup

```bash
npm install

# Copy the environment template and adjust if needed
cp .env.example .env          # Windows PowerShell: Copy-Item .env.example .env

# Seed categories, sources, 22 curated opportunities, an admin and a demo account
npm run seed

# Start API (port 5000) + Vite dev server (port 5173, proxies /api to 5000)
npm run dev
```

Open <http://localhost:5173> and log in with one of the demo accounts below.

### Single-server mode

```bash
npm run build     # builds client/dist
npm start         # Express serves the API and the built SPA at http://localhost:5000
```

### Demo accounts (created by `npm run seed`)

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@opportrack.dev` | `Admin@12345` |
| Demo user | `demo@opportrack.dev` | `Demo@12345` |

The demo user comes with saved opportunities, scheduled reminders and a tracked application at the `interview` stage. Change these credentials before deploying.

### Useful seed options

```bash
npm run seed                 # idempotent: updates curated seed data, keeps user data
npm run seed -- --feeds      # also fetch the public feeds/APIs once during seeding
```

Public sources are registered by the seed but are not fetched until you run discovery (admin **Sources → Run** / **Run discovery now**) or the scheduled job fires.

---

## Scripts (run from the repository root)

| Script | Description |
| --- | --- |
| `npm run dev` | Run API and Vite dev server together |
| `npm run dev:server` | Run only the API with `node --watch` (port 5000) |
| `npm run dev:client` | Run only the Vite dev server (port 5173) |
| `npm run build` | Build the production frontend into `client/dist` |
| `npm start` | Start the API in production-style mode, serving `client/dist` when present |
| `npm run seed` | Seed/update the database (add `-- --feeds` to fetch public feeds) |
| `npm test` | Run the backend test suite (`server/src/tests`) |
| `npm run test:watch` | Run tests in watch mode |

Tests need a local MongoDB; they use `mongodb://127.0.0.1:27017/opportrack_test` (override with `TEST_MONGODB_URI`). The test database is dropped and rebuilt before each suite.

---

## Environment variables

All variables live in the root `.env` (gitignored). `server/.env` is also read and takes precedence if present. See `.env.example` for the full template.

| Variable | Default | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `development` | `production` enables stricter startup checks and CORS |
| `PORT` | `5000` | API server port |
| `CLIENT_URL` | `http://localhost:5173` | Public frontend URL used in email links; comma-separated list allowed |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/opportrack` | MongoDB connection string (required in production) |
| `JWT_SECRET` | dev placeholder | JWT signing secret — **must** be a long random string in production |
| `JWT_EXPIRES_IN` | `7d` | Session token lifetime |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | `admin@opportrack.dev` / `Admin@12345` | Admin used by the seed script |
| `SEED_DEMO_USER` | `true` | Whether `npm run seed` creates the demo user |
| `RESEND_API_KEY` | empty | Enables real email delivery through Resend |
| `EMAIL_FROM` | `OpporTrack <onboarding@resend.dev>` | Sender for outgoing email |
| `LLM_ENABLED` | `false` | Enables Gemini explanations for recommendations |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | empty / `gemini-2.5-flash` | Gemini credentials and model |
| `FIREBASE_PROJECT_ID` | empty | Firebase project id |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | empty | Firebase service-account JSON (single line) for verifying Google ID tokens |
| `DISCOVERY_CRON` | `*/30 * * * *` | Discovery schedule (IST) |
| `REMINDER_CRON` | `* * * * *` | Reminder delivery schedule (IST) |
| `LINK_VALIDATION_ENABLED` | `false` | HEAD-check incoming apply links (flags `broken_link`) |
| `RUN_DISCOVERY_ON_START` | `false` | Run discovery once when the server boots |

Frontend variables (also in the root `.env` template; copy values into `client/.env` for Vite):

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | API base URL; leave empty to use the same origin / Vite proxy |
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` | Firebase Web App config, needed only to show/use Google sign-in |

---

## Optional integrations

Everything works out of the box without paid services; optional providers degrade gracefully.

- **Resend email** — set `RESEND_API_KEY` and `EMAIL_FROM`. Without it, emails are recorded in the email log with status `skipped` and delivery stays in-app. Email types: password reset, deadline reminders, interview/follow-up reminders, custom reminders, new matches, application updates.
- **Google sign-in (Firebase)** — set server `FIREBASE_SERVICE_ACCOUNT_JSON` (and `FIREBASE_PROJECT_ID`) and the `VITE_FIREBASE_*` variables on the client. The login/sign-up pages show **Continue with Google**; clicking it calls `POST /api/auth/google` with a Firebase ID token. Without server credentials the endpoint returns `503` and the UI explains that email sign-in should be used. The client fetches `GET /api/auth/config` to know which providers are enabled.
- **Gemini explanations** — set `LLM_ENABLED=true` and `GEMINI_API_KEY`. On the Recommendations page the user can request a natural-language explanation (`POST /api/recommendations/explain`); the prompt only includes the listing's own fields and the computed match data, and answers are validated to ensure they stay grounded. If the call fails or returns invalid output, the response falls back to the deterministic rule-based explanation (`source: "rules"`).
- **Public discovery feeds** — seeded sources: Remotive, Arbeitnow, Remote OK and We Work Remotely (Programming RSS). Admins can add more RSS feeds or JSON sources (Remotive / Arbeitnow / Remote OK adapters).

---

## How matching works

`scoreMatch(preferences, opportunity, now)` is pure and deterministic and returns a 0–100 score with reasons, matching skills, missing skills, a component breakdown and an eligibility disclaimer:

| Component | Max points | Signals |
| --- | --- | --- |
| Skills | 40 | Overlap between profile skills and the listing's required skills (alias-aware, canonical names) |
| Category | 20 | Listing category is in the user's preferred categories |
| Location / remote | 15 | Remote preference, preferred location match or remote listing |
| Experience level | 10 | Listing experience level matches the user's level |
| Compensation | 8 | Paid / stipend / salary meets the minimum stipend preference |
| Deadline urgency | 7 | Live listing with an approaching deadline |

New-match notifications and the "strong matches" threshold use a score of **60**. The eligibility note always states that automated matching **does not guarantee eligibility** and that the user must verify requirements on the official page. Listings the user cannot be eligible for are never hidden solely because of a missing deadline.

## How reminders work

- Saving an opportunity schedules one reminder per configured offset day (`10, 7, 5, 3, 2, 1, 0` allowed; default `7, 3, 1, 0`). Offsets greater than `0` fire N days before the deadline at the same time of day (deadlines are treated as 23:59:59 IST). The `0`-day reminder fires at 09:00 IST on deadline day, or at the deadline itself if that is earlier. Offsets whose fire time has already passed are skipped (for offset `0`, the reminder is scheduled one minute from now instead), and deadlines without a date schedule no automatic reminders.
- Dedupe keys: `deadline:<userId>:<opportunityId>:<offset>`, `app:<applicationId>:<type>`, `custom:<uuid>`, notification `reminder:<reminderId>`. Unique indexes make duplicate deliveries impossible.
- Every minute `processDueReminders` atomically claims due pending reminders, creates exactly one in-app notification, attempts an email when the channel is enabled, and marks the reminder `sent` (or `failed` on error).
- Changing reminder preferences resyncs pending deadline reminders without ever re-sending already-sent ones. Removing a saved opportunity, rejecting/withdrawing an application, or removing/archiving an opportunity cancels pending reminders automatically.
- New matches use `new_match:<userId>:<opportunityId>` so each new opportunity notifies a user at most once.

---

## API overview

All endpoints are JSON under `/api`. Except for `/api/health`, `/api/auth/config`, `/api/auth/register`, `/api/auth/login`, `/api/auth/google`, `/api/auth/forgot-password` and `/api/auth/reset-password`, endpoints require `Authorization: Bearer <token>`.

| Area | Endpoints |
| --- | --- |
| Health / config | `GET /health`, `GET /auth/config` |
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/google`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/forgot-password`, `POST /auth/reset-password` |
| Profile & preferences | `GET /preferences`, `PUT /preferences`, `POST /preferences/complete` |
| Categories | `GET /categories` |
| Opportunities | `GET /opportunities` (search/filter/sort/paginate), `GET /opportunities/:id` (details + related) |
| Recommendations | `GET /recommendations`, `POST /recommendations/explain` |
| Saved | `GET /saved`, `POST /saved`, `PATCH /saved/:opportunityId`, `DELETE /saved/:opportunityId` |
| Applications | `GET /applications`, `POST /applications`, `PATCH /applications/:id`, `DELETE /applications/:id` |
| Reminders | `GET /reminders`, `POST /reminders`, `PATCH /reminders/:id`, `DELETE /reminders/:id` |
| Notifications | `GET /notifications`, `POST /notifications/:id/read`, `POST /notifications/read-all`, `DELETE /notifications/:id` |
| Calendar | `GET /calendar?start=&end=` |
| Dashboard | `GET /dashboard` |
| Admin (admin role only) | `/admin/stats`, `/admin/users`, `/admin/sources`, `/admin/sources/:id/run`, `/admin/discovery/run`, `/admin/discovery-logs`, `/admin/opportunities`, `/admin/categories`, `/admin/email-logs`, `/admin/logs` |

Errors use the shape `{ "error": { "message": "…", "details": [ … ] } }` with appropriate `400 / 401 / 403 / 404 / 409 / 429 / 5xx` statuses.

---

## Security & data isolation

- Passwords are hashed with **bcrypt** (cost 10) and never returned by any endpoint (`passwordHash`, password-reset token hash and expiry are `select: false`).
- Sessions are stateless **JWTs** carrying `sub`, `role` and a `tokenVersion`. Logout, password reset and admin deactivation bump `tokenVersion`, immediately invalidating existing sessions. Admin authorization always checks the current role in the database.
- Password reset tokens are random 32-byte values stored only as SHA-256 hashes with a 30-minute expiry, are single-use, and responses do not reveal whether an email exists. In non-production without Resend, the token is returned as a dev aid (`devResetToken`, `devResetUrl`).
- Every user-scoped query filters by `userId`; saved entries, applications, reminders, notifications, calendar events and dashboard data are isolated per user (verified by tests).
- All inputs are validated with **Zod** schemas; Mongo queries use escaped regexes; external URLs must be `http(s)`; the client never renders raw listing HTML.
- Rate limiting on `/api` (600 requests / 15 min) and stricter limits on auth and password-reset endpoints (disabled only in test mode). `helmet` security headers, CORS allow-list in production, 1 MB JSON body limit.
- Secrets live in gitignored `.env` files; `.env.example` documents every variable. Production startup fails fast if `JWT_SECRET` or `MONGODB_URI` is missing/invalid.
- Admin actions are recorded in an audit log; admin-only routes are protected by `requireAuth` + `requireAdmin`.

---

## Testing

```bash
npm test
```

The suite (69 tests across 6 files) covers:

- **auth** — registration, password hashing, login, sessions/logout invalidation, password recovery (single-use tokens, no account enumeration), Google 503 fallback, deactivated accounts.
- **opportunities** — preferences validation and onboarding, catalogue filtering/search/sorting/pagination, detail + related, recommendations ranking, min-score filtering and rule-based explanation.
- **tracking** — saving, reminder scheduling/dedupe/cancellation, preference resync, reminder delivery idempotence, notification center isolation, application lifecycle with reminder sync, custom reminders, per-user isolation.
- **discovery** — normalization (URL canonicalization, dedupe keys, skill extraction, flags, no invented data), seed ingestion and second-run dedupe, new-match notifications, duplicate-group flagging, expiry sweep, JSON adapter ingestion/update/flag-clear, failed source logging, scheduler interval rules.
- **calendar & dashboard** — unified events (deadlines, interviews, follow-ups, custom reminders), deduplication of saved + tracked deadlines, range validation/clamping, dashboard aggregations and empty states.
- **admin** — authentication/authorization on every endpoint, user management rules, source CRUD + guards, discovery runs and logs, opportunity moderation and cleanup, category management, email logs, audit trail.

Tests reset the `opportrack_test` database before each file and run sequentially (single fork) against a local MongoDB.

---

## Deployment notes

- **Frontend (Vercel or any static host)**: build with `npm run build` (output `client/dist`). Set `VITE_API_URL` to the deployed API origin (and the `VITE_FIREBASE_*` variables if you enable Google sign-in). For client-side routing, rewrite all paths to `/index.html`.
- **Backend (Render/Railway/Fly/VPS or similar)**: set the environment variables above, at minimum `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET` and `CLIENT_URL` (used for CORS and email links). Run `npm run seed` once to create the admin, categories, sources and curated seed listings. The Express server also serves `client/dist` if it is present, so a single host can serve both.
- Background jobs run in-process via `node-cron` (timezone `Asia/Kolkata`); keep a single API instance or move the scheduler into a separate worker if you scale horizontally.
- Run `npm test` against a disposable test database; never point `TEST_MONGODB_URI` at production data.

---

## Scope & limitations (MVP)

- Single-role model: regular users and admins. No teams, organizations or recruiter accounts.
- No automatic application submission — apply buttons always open the official listing page.
- Discovery relies on curated seed data, public RSS feeds/APIs and admin-added feeds; no unrestricted scraping.
- Match scores and eligibility notes are guidance, not guarantees; always verify on the official page.
- Email and Google sign-in require external credentials; without them the app remains fully usable with in-app notifications and email/password auth.
=======
# ananya_sem3_final_fsd
>>>>>>> ae903fe8ddd4422ff21699fb53f4f26494d0feed
