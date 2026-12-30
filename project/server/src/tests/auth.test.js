import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EmailLog } from "../models/EmailLog.js";
import { User } from "../models/User.js";
import { app, bearer, closeDatabase, registerUser, request, resetDatabase, uniqueEmail } from "./helpers.js";

const PASSWORD = "Str0ngPass!23";

describe("Auth API", () => {
  beforeAll(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it("exposes public provider configuration", async () => {
    const res = await request(app).get("/api/auth/config");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ googleAuthEnabled: false, llmEnabled: false, emailEnabled: false });
  });

  it("registers a user, hashes the password and creates a welcome notification", async () => {
    const email = uniqueEmail("reg");
    const res = await request(app).post("/api/auth/register").send({ name: "Asha Rao", email, password: PASSWORD });
    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user).toMatchObject({ email, name: "Asha Rao", role: "user", isOnboarded: false, isActive: true });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.preferences.fullName).toBe("Asha Rao");
    expect(res.body.preferences.reminderOffsetsDays).toEqual([7, 3, 1, 0]);

    const stored = await User.findOne({ email }).select("+passwordHash");
    expect(stored.passwordHash).toBeTruthy();
    expect(stored.passwordHash).not.toBe(PASSWORD);
    expect(stored.passwordHash.startsWith("$2")).toBe(true);

    const me = await request(app).get("/api/auth/me").set(bearer(res.body.token));
    expect(me.status).toBe(200);
    expect(me.body.unreadCount).toBe(1);
    expect(me.body.meta).toEqual({ googleAuthEnabled: false, llmEnabled: false, emailEnabled: false });
  });

  it("rejects duplicate emails and invalid registration payloads", async () => {
    const email = uniqueEmail("dup");
    const first = await request(app).post("/api/auth/register").send({ name: "One", email, password: PASSWORD });
    expect(first.status).toBe(201);
    const second = await request(app).post("/api/auth/register").send({ name: "Two", email, password: PASSWORD });
    expect(second.status).toBe(409);
    expect(second.body.error.message).toMatch(/already exists/i);

    const badEmail = await request(app).post("/api/auth/register").send({ email: "not-an-email", password: PASSWORD });
    expect(badEmail.status).toBe(400);
    const shortPassword = await request(app).post("/api/auth/register").send({ email: uniqueEmail("short"), password: "short" });
    expect(shortPassword.status).toBe(400);
  });

  it("logs in with valid credentials and rejects wrong credentials", async () => {
    const account = await registerUser({ name: "Login User" });

    const ok = await request(app).post("/api/auth/login").send({ email: account.email.toUpperCase(), password: PASSWORD });
    expect(ok.status).toBe(200);
    expect(ok.body.user.email).toBe(account.email);
    expect(ok.body.token).toBeTruthy();

    const wrong = await request(app).post("/api/auth/login").send({ email: account.email, password: "WrongPass!23" });
    expect(wrong.status).toBe(401);
    expect(wrong.body.error.message).toMatch(/invalid/i);

    const unknown = await request(app).post("/api/auth/login").send({ email: uniqueEmail("ghost"), password: PASSWORD });
    expect(unknown.status).toBe(401);
  });

  it("requires authentication for /me and invalidates sessions on logout", async () => {
    expect((await request(app).get("/api/auth/me")).status).toBe(401);

    const account = await registerUser();
    expect((await request(app).get("/api/auth/me").set(account.auth)).status).toBe(200);

    const logout = await request(app).post("/api/auth/logout").set(account.auth);
    expect(logout.status).toBe(200);

    const afterLogout = await request(app).get("/api/auth/me").set(account.auth);
    expect(afterLogout.status).toBe(401);

    const relogin = await request(app).post("/api/auth/login").send({ email: account.email, password: PASSWORD });
    expect(relogin.status).toBe(200);
    expect((await request(app).get("/api/auth/me").set(bearer(relogin.body.token))).status).toBe(200);
  });

  it("supports password recovery without leaking account existence", async () => {
    const account = await registerUser({ name: "Reset User" });

    const unknown = await request(app).post("/api/auth/forgot-password").send({ email: uniqueEmail("missing") });
    expect(unknown.status).toBe(200);
    expect(unknown.body.devResetToken).toBeUndefined();
    expect(unknown.body.message).toMatch(/if an account exists/i);

    const forgot = await request(app).post("/api/auth/forgot-password").send({ email: account.email });
    expect(forgot.status).toBe(200);
    expect(forgot.body.devResetToken).toBeTruthy();
    expect(forgot.body.devResetUrl).toContain("/reset-password?token=");

    const stored = await User.findOne({ email: account.email }).select(
      "+passwordHash +resetPasswordTokenHash +resetPasswordExpires"
    );
    expect(stored.resetPasswordTokenHash).toBeTruthy();
    expect(stored.resetPasswordTokenHash).not.toBe(forgot.body.devResetToken);
    expect(stored.resetPasswordExpires.getTime()).toBeGreaterThan(Date.now());

    const emailLog = await EmailLog.findOne({ to: account.email, template: "password_reset" }).lean();
    expect(emailLog).toBeTruthy();
    expect(emailLog.status).toBe("skipped");

    const weak = await request(app).post("/api/auth/reset-password").send({ token: forgot.body.devResetToken, password: "short" });
    expect(weak.status).toBe(400);

    const badToken = await request(app).post("/api/auth/reset-password").send({ token: "a".repeat(40), password: "NewStrongPass!23" });
    expect(badToken.status).toBe(400);

    const reset = await request(app)
      .post("/api/auth/reset-password")
      .send({ token: forgot.body.devResetToken, password: "NewStrongPass!23" });
    expect(reset.status).toBe(200);

    // Old session and old password no longer work; the new password does.
    expect((await request(app).get("/api/auth/me").set(account.auth)).status).toBe(401);
    expect((await request(app).post("/api/auth/login").send({ email: account.email, password: PASSWORD })).status).toBe(401);
    expect((await request(app).post("/api/auth/login").send({ email: account.email, password: "NewStrongPass!23" })).status).toBe(200);

    // Reset tokens are single-use.
    const reuse = await request(app)
      .post("/api/auth/reset-password")
      .send({ token: forgot.body.devResetToken, password: "AnotherPass!23" });
    expect(reuse.status).toBe(400);
  });

  it("returns 503 for Google sign-in when Firebase is not configured", async () => {
    const res = await request(app).post("/api/auth/google").send({ idToken: "x".repeat(40) });
    expect(res.status).toBe(503);
    expect(res.body.error.message).toMatch(/not configured/i);
  });

  it("blocks deactivated accounts from logging in", async () => {
    const account = await registerUser({ name: "Deactivated" });
    await User.updateOne({ _id: account.user.id }, { $set: { isActive: false } });
    const res = await request(app).post("/api/auth/login").send({ email: account.email, password: PASSWORD });
    expect(res.status).toBe(403);
  });
});
