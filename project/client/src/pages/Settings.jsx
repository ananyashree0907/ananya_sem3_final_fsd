import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BellRing,
  Check,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  Save,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import api, { getErrorMessage } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { CATEGORY_FALLBACK, cx, EXPERIENCE_LABELS, REFRESH_OFFSET_LABEL, REMINDER_OFFSET_OPTIONS } from "../lib/format.js";
import { GRAD_YEARS, QUALIFICATIONS, REMOTE_OPTIONS, SKILL_SUGGESTIONS } from "../lib/constants.js";
import CategoryIcon from "../components/CategoryIcon.jsx";
import SkillPicker from "../components/SkillPicker.jsx";
import { Button, Field, Input, SectionHeading, Select, Toggle } from "../components/ui.jsx";

const TABS = [
  { value: "profile", label: "Profile & preferences", icon: UserRound },
  { value: "notifications", label: "Reminders & notifications", icon: BellRing },
  { value: "account", label: "Account & security", icon: ShieldCheck },
];

function ProfileTab({ preferences, categories, updatePreferences }) {
  const { toast } = useToast();
  const [form, setForm] = useState(() => ({
    fullName: preferences.fullName || "",
    qualification: preferences.qualification || "",
    college: preferences.college || "",
    graduationYear: preferences.graduationYear ?? "",
    preferredLocation: preferences.preferredLocation || "",
    experienceLevel: preferences.experienceLevel || "student",
    remotePreference: preferences.remotePreference || "any",
    skills: preferences.skills || [],
    preferredCategories: preferences.preferredCategories || [],
    preferredStipendMin: preferences.preferredStipendMin ?? 0,
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const activeCategories = categories.filter((category) => category.isActive !== false);
  const qualificationOptions = QUALIFICATIONS.includes(form.qualification) || !form.qualification
    ? QUALIFICATIONS
    : [form.qualification, ...QUALIFICATIONS];

  const toggleCategory = (key) =>
    setForm((current) => ({
      ...current,
      preferredCategories: current.preferredCategories.includes(key)
        ? current.preferredCategories.filter((item) => item !== key)
        : [...current.preferredCategories, key],
    }));

  const save = async () => {
    setError("");
    if (!form.fullName.trim()) {
      setError("Full name is required.");
      return;
    }
    setSaving(true);
    try {
      await updatePreferences({
        fullName: form.fullName.trim(),
        qualification: form.qualification.trim(),
        college: form.college.trim(),
        graduationYear: form.graduationYear === "" ? null : Number(form.graduationYear),
        preferredLocation: form.preferredLocation.trim(),
        experienceLevel: form.experienceLevel,
        remotePreference: form.remotePreference,
        skills: form.skills,
        preferredCategories: form.preferredCategories,
        preferredStipendMin: form.preferredStipendMin === "" ? 0 : Number(form.preferredStipendMin),
      });
      toast.success("Profile and preferences saved. Your match scores are updated.");
    } catch (err) {
      const message = getErrorMessage(err, "Could not save your profile.");
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {error ? (
        <div className="rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error}</div>
      ) : null}

      <section className="card p-5 sm:p-6">
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-900">Personal details</h2>
          <p className="text-xs text-slate-500">Used to personalise experience and category fit.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor="set-name" required>
            <Input id="set-name" value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} maxLength={100} />
          </Field>
          <Field label="Qualification / degree" htmlFor="set-qual">
            <Select id="set-qual" value={form.qualification} onChange={(event) => setForm({ ...form, qualification: event.target.value })}>
              <option value="">Select your qualification</option>
              {qualificationOptions.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </Select>
          </Field>
          <Field label="College / university" htmlFor="set-college">
            <Input id="set-college" value={form.college} onChange={(event) => setForm({ ...form, college: event.target.value })} placeholder="e.g. IIT Bombay" maxLength={160} />
          </Field>
          <Field label="Graduation year" htmlFor="set-grad">
            <Select id="set-grad" value={form.graduationYear} onChange={(event) => setForm({ ...form, graduationYear: event.target.value })}>
              <option value="">Not sure yet</option>
              {GRAD_YEARS.map((year) => (
                <option key={year} value={year}>{year}</option>
              ))}
            </Select>
          </Field>
          <Field label="Preferred location" htmlFor="set-location" hint="City or region you'd like to work in.">
            <Input id="set-location" value={form.preferredLocation} onChange={(event) => setForm({ ...form, preferredLocation: event.target.value })} placeholder="e.g. Bengaluru, India" maxLength={100} />
          </Field>
          <Field label="Experience level" htmlFor="set-exp">
            <Select id="set-exp" value={form.experienceLevel} onChange={(event) => setForm({ ...form, experienceLevel: event.target.value })}>
              {Object.entries(EXPERIENCE_LABELS)
                .filter(([value]) => value !== "any")
                .map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
            </Select>
          </Field>
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-900">Skills &amp; match preferences</h2>
          <p className="text-xs text-slate-500">Skills drive 40 of the 100 match points — keep this list accurate.</p>
        </div>

        <div className="space-y-5">
          <Field label="Your skills" htmlFor="set-skills" hint="Type a skill and press Enter or comma. Pick suggestions or add your own.">
            <SkillPicker
              id="set-skills"
              value={form.skills}
              onChange={(skills) => setForm({ ...form, skills })}
              suggestions={SKILL_SUGGESTIONS}
            />
          </Field>

          <div>
            <p className="label">Preferred categories</p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {activeCategories.map((category) => {
                const selected = form.preferredCategories.includes(category.key);
                return (
                  <button
                    key={category.key}
                    type="button"
                    onClick={() => toggleCategory(category.key)}
                    aria-pressed={selected}
                    className={cx(
                      "flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition",
                      selected ? "border-brand-500 bg-brand-50/60 ring-2 ring-brand-500/15" : "border-slate-200 bg-white hover:border-slate-300"
                    )}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: `${category.color}18`, color: category.color }}>
                      <CategoryIcon name={category.icon} className="h-4 w-4" />
                    </span>
                    <span className="flex-1 text-sm font-semibold text-slate-800">{category.name}</span>
                    <span className={cx("flex h-5 w-5 items-center justify-center rounded-md border-2", selected ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 bg-white")}>
                      {selected ? <Check className="h-3.5 w-3.5" /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-slate-500">Selected {form.preferredCategories.length}. Leave all unselected for neutral category scoring.</p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <p className="label">Preferred work mode</p>
              <div className="flex flex-wrap gap-2">
                {REMOTE_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setForm({ ...form, remotePreference: option.value })}
                    title={option.hint}
                    className={cx(
                      "rounded-xl border px-3.5 py-2 text-sm font-semibold transition",
                      form.remotePreference === option.value ? "border-brand-500 bg-brand-600 text-white shadow-sm" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-slate-500">{REMOTE_OPTIONS.find((option) => option.value === form.remotePreference)?.hint}</p>
            </div>
            <Field label="Minimum monthly stipend / compensation (₹)" htmlFor="set-stipend" hint="0 means compensation doesn't affect your score much.">
              <Input
                id="set-stipend"
                type="number"
                min="0"
                step="1000"
                value={form.preferredStipendMin}
                onChange={(event) => setForm({ ...form, preferredStipendMin: event.target.value })}
              />
            </Field>
          </div>
        </div>
      </section>

      <div className="flex justify-end">
        <Button icon={Save} onClick={save} loading={saving}>
          Save profile &amp; preferences
        </Button>
      </div>
    </div>
  );
}

function NotificationsTab({ preferences, updatePreferences, meta }) {
  const { toast } = useToast();
  const [form, setForm] = useState(() => ({
    remindersEnabled: preferences.remindersEnabled !== false,
    reminderOffsetsDays: preferences.reminderOffsetsDays?.length ? preferences.reminderOffsetsDays : [7, 3, 1, 0],
    inAppNotifications: { ...preferences.inAppNotifications },
    emailNotifications: { ...preferences.emailNotifications },
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const toggleOffset = (offset) =>
    setForm((current) => ({
      ...current,
      reminderOffsetsDays: current.reminderOffsetsDays.includes(offset)
        ? current.reminderOffsetsDays.filter((item) => item !== offset)
        : [...current.reminderOffsetsDays, offset].sort((a, b) => b - a),
    }));

  const setInApp = (key, value) =>
    setForm((current) => ({ ...current, inAppNotifications: { ...current.inAppNotifications, [key]: value } }));
  const setEmail = (key, value) =>
    setForm((current) => ({ ...current, emailNotifications: { ...current.emailNotifications, [key]: value } }));

  const save = async () => {
    setError("");
    if (form.remindersEnabled && form.reminderOffsetsDays.length === 0) {
      setError("Choose at least one reminder time, or turn deadline reminders off.");
      return;
    }
    setSaving(true);
    try {
      await updatePreferences({
        remindersEnabled: form.remindersEnabled,
        reminderOffsetsDays: form.reminderOffsetsDays,
        inAppNotifications: form.inAppNotifications,
        emailNotifications: form.emailNotifications,
      });
      toast.success("Reminder and notification settings saved.");
    } catch (err) {
      const message = getErrorMessage(err, "Could not save notification settings.");
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const anyChannelOff = (category) =>
    !form.inAppNotifications[category] && !form.emailNotifications[category];

  return (
    <div className="space-y-6">
      {error ? (
        <div className="rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error}</div>
      ) : null}

      <section className="card p-5 sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Deadline reminders</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
              For every saved opportunity with a deadline, we schedule reminders at the times you choose below. Changing these updates existing saved opportunities too — already-sent reminders are never resent.
            </p>
          </div>
        </div>
        <Toggle
          checked={form.remindersEnabled}
          onChange={(value) => setForm((current) => ({ ...current, remindersEnabled: value }))}
          label="Automatic deadline reminders"
          description="Turn off to cancel all pending automatic deadline reminders for your saved opportunities."
        />
        {form.remindersEnabled ? (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">Remind me before the deadline</p>
            <div className="flex flex-wrap gap-2">
              {REMINDER_OFFSET_OPTIONS.map((option) => {
                const active = form.reminderOffsetsDays.includes(option.value);
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => toggleOffset(option.value)}
                    aria-pressed={active}
                    className={cx(
                      "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition",
                      active ? "border-brand-500 bg-white text-brand-700 shadow-sm" : "border-slate-200 bg-white/60 text-slate-500 hover:border-slate-300"
                    )}
                  >
                    {active ? <Check className="h-3.5 w-3.5" /> : null}
                    {REFRESH_OFFSET_LABEL(option.value)}
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
              Default is 7, 3, 1 and 0 days before the deadline. Reminders fire at 9:00 AM IST on those days (or earlier if the deadline is sooner).
            </p>
          </div>
        ) : null}
      </section>

      <section className="card p-5 sm:p-6">
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-900">Notification channels</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
            Choose what appears in your in-app Notification Center and what is also emailed to you.
          </p>
        </div>

        {!meta.emailEnabled ? (
          <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-900">
            <Mail className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>Email delivery isn&apos;t configured on this server.</strong> Email notifications will be recorded as “skipped” in the admin email log instead of being delivered. Add a <code className="rounded bg-amber-100 px-1">RESEND_API_KEY</code> to enable real emails — your preferences here are saved either way.
            </span>
          </div>
        ) : null}

        <div className="space-y-3">
          {[
            { key: "deadlineReminders", title: "Deadline reminders", text: "Saved opportunity deadlines, manual application deadlines and custom reminders." },
            { key: "newMatches", title: "New match alerts", text: "When discovery finds a new opportunity that scores 60% or higher for your profile." },
            { key: "applicationFollowUps", title: "Interview & follow-up reminders", text: "When an interview date or follow-up date arrives for a tracked application." },
          ].map((item) => (
            <div key={item.key} className="rounded-2xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-slate-900">{item.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{item.text}</p>
                  {anyChannelOff(item.key) ? (
                    <p className="mt-1.5 text-[11px] font-semibold text-amber-700">Both channels are off — these notifications will not be created.</p>
                  ) : null}
                </div>
              </div>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                <Toggle
                  checked={Boolean(form.inAppNotifications[item.key])}
                  onChange={(value) => setInApp(item.key, value)}
                  label="In-app"
                  description="Shown in Notification Center"
                />
                <Toggle
                  checked={Boolean(form.emailNotifications[item.key])}
                  onChange={(value) => setEmail(item.key, value)}
                  label="Email"
                  description={meta.emailEnabled ? "Sent via Resend" : "Will be skipped until configured"}
                />
              </div>
            </div>
          ))}

          <Toggle
            checked={Boolean(form.emailNotifications.account)}
            onChange={(value) => setEmail("account", value)}
            label="Account & security emails"
            description="Password changes and important account notices. Never used for marketing."
          />
        </div>
      </section>

      <div className="flex justify-end">
        <Button icon={Save} onClick={save} loading={saving}>
          Save notification settings
        </Button>
      </div>
    </div>
  );
}

function AccountTab({ user, logout, meta }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const sendReset = async () => {
    setError("");
    setSending(true);
    setResult(null);
    try {
      const { data } = await api.post("/auth/forgot-password", { email: user.email });
      setResult(data);
      toast.success("If email is configured, a reset link has been sent.");
    } catch (err) {
      setError(getErrorMessage(err, "Could not send the password reset email."));
    } finally {
      setSending(false);
    }
  };

  const signOut = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="space-y-6">
      <section className="card p-5 sm:p-6">
        <h2 className="text-base font-bold text-slate-900">Account overview</h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl bg-slate-50 px-4 py-3">
            <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Email address</dt>
            <dd className="mt-0.5 break-all text-sm font-semibold text-slate-800">{user.email}</dd>
          </div>
          <div className="rounded-xl bg-slate-50 px-4 py-3">
            <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Role</dt>
            <dd className="mt-0.5 text-sm font-semibold capitalize text-slate-800">{user.role === "admin" ? "Administrator" : "Registered user"}</dd>
          </div>
          <div className="rounded-xl bg-slate-50 px-4 py-3">
            <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Sign-in method</dt>
            <dd className="mt-0.5 text-sm font-semibold capitalize text-slate-800">{user.authProvider === "both" ? "Email & Google" : user.authProvider === "google" ? "Google" : "Email & password"}</dd>
          </div>
          <div className="rounded-xl bg-slate-50 px-4 py-3">
            <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Member since</dt>
            <dd className="mt-0.5 text-sm font-semibold text-slate-800">{user.createdAt ? new Date(user.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : "—"}</dd>
          </div>
        </dl>
      </section>

      <section className="card p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <KeyRound className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold text-slate-900">Change password</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              {user.authProvider === "google"
                ? "Your account currently signs in with Google. Sending a reset link will let you set a password too, so you can log in either way."
                : "We'll email you a secure link to choose a new password. The link expires in 30 minutes and signs out other sessions."}
            </p>
            {error ? <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p> : null}
            {result ? (
              <div className="mt-3 rounded-xl border border-emerald-100 bg-emerald-50 px-3.5 py-3 text-xs text-emerald-800">
                <p className="flex items-center gap-1.5 font-semibold"><CheckCircle2 className="h-4 w-4" /> {result.message}</p>
                {result.devResetUrl ? (
                  <p className="mt-2 text-emerald-700">
                    Email provider not configured — use this{" "}
                    <a href={result.devResetUrl} className="font-bold underline">development reset link</a>{" "}
                    to set a new password.
                  </p>
                ) : null}
                {!meta.emailEnabled ? <p className="mt-1 text-[11px] text-emerald-700">No email was actually sent because Resend is not configured.</p> : null}
              </div>
            ) : null}
            <Button variant="secondary" icon={Mail} onClick={sendReset} loading={sending} className="mt-4">
              Send password reset link
            </Button>
          </div>
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <Lock className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">Sign out</h2>
              <p className="mt-0.5 text-xs text-slate-500">End this session on this device. All your data stays saved for next time.</p>
            </div>
          </div>
          <Button variant="danger-soft" onClick={signOut}>Log out</Button>
        </div>
      </section>

      <p className="flex items-center justify-center gap-1.5 text-center text-xs text-slate-400">
        <Sparkles className="h-3.5 w-3.5" /> OpporTrack never asks for your portal passwords and never submits applications on your behalf.
      </p>
    </div>
  );
}

export default function SettingsPage() {
  const { user, preferences, updatePreferences, logout, meta } = useAuth();
  const [tab, setTab] = useState("profile");
  const [categories, setCategories] = useState(CATEGORY_FALLBACK);

  useEffect(() => {
    api
      .get("/categories")
      .then(({ data }) => {
        if (data.items?.length) setCategories(data.items);
      })
      .catch(() => {});
  }, []);

  if (!user || !preferences) {
    return <div className="card p-8 text-center text-sm text-slate-500">Loading your settings…</div>;
  }

  return (
    <div className="space-y-6">
      <SectionHeading
        title="Profile & Settings"
        description="Manage your profile, how match scores are calculated, and when and how OpporTrack notifies you."
      />

      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5">
        {TABS.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setTab(item.value)}
            className={cx(
              "inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition",
              tab === item.value ? "bg-brand-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"
            )}
          >
            <item.icon className="h-4 w-4" />
            <span className="hidden sm:inline">{item.label}</span>
            <span className="sm:hidden">{item.label.split(" ")[0]}</span>
          </button>
        ))}
      </div>

      {tab === "profile" ? <ProfileTab preferences={preferences} categories={categories} updatePreferences={updatePreferences} /> : null}
      {tab === "notifications" ? <NotificationsTab preferences={preferences} updatePreferences={updatePreferences} meta={meta} /> : null}
      {tab === "account" ? <AccountTab user={user} logout={logout} meta={meta} /> : null}
    </div>
  );
}
