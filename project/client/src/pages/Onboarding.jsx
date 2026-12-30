import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, BellRing, Check, GraduationCap, LayoutGrid, Sparkles, UserRound } from "lucide-react";
import api, { getErrorMessage } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { CATEGORY_FALLBACK, cx, REFRESH_OFFSET_LABEL, REMINDER_OFFSET_OPTIONS } from "../lib/format.js";
import { GRAD_YEARS, QUALIFICATIONS, REMOTE_OPTIONS, SKILL_SUGGESTIONS } from "../lib/constants.js";
import { EXPERIENCE_LABELS } from "../lib/format.js";
import CategoryIcon from "../components/CategoryIcon.jsx";
import Logo from "../components/Logo.jsx";
import SkillPicker from "../components/SkillPicker.jsx";
import { Button, Field, Input, Select } from "../components/ui.jsx";

const STEPS = [
  { id: 0, title: "About you", icon: UserRound },
  { id: 1, title: "What you want", icon: LayoutGrid },
  { id: 2, title: "Skills & reminders", icon: Sparkles },
];

const EMPTY = {
  fullName: "",
  qualification: "",
  college: "",
  graduationYear: "",
  preferredLocation: "",
  experienceLevel: "student",
  remotePreference: "any",
  preferredCategories: [],
  skills: [],
  preferredStipendMin: "",
  remindersEnabled: true,
  reminderOffsetsDays: [7, 3, 1, 0],
};

export default function OnboardingPage() {
  const { user, preferences, updatePreferences, completeOnboarding, logout } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(EMPTY);
  const [categories, setCategories] = useState(CATEGORY_FALLBACK);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!preferences) return;
    setForm({
      fullName: preferences.fullName || user?.name || "",
      qualification: preferences.qualification || "",
      college: preferences.college || "",
      graduationYear: preferences.graduationYear ?? "",
      preferredLocation: preferences.preferredLocation || "",
      experienceLevel: preferences.experienceLevel || "student",
      remotePreference: preferences.remotePreference || "any",
      preferredCategories: preferences.preferredCategories || [],
      skills: preferences.skills || [],
      preferredStipendMin: preferences.preferredStipendMin || "",
      remindersEnabled: preferences.remindersEnabled !== false,
      reminderOffsetsDays: preferences.reminderOffsetsDays?.length ? preferences.reminderOffsetsDays : [7, 3, 1, 0],
    });
  }, [preferences, user?.name]);

  useEffect(() => {
    api
      .get("/categories")
      .then(({ data }) => {
        if (data.items?.length) setCategories(data.items);
      })
      .catch(() => {});
  }, []);

  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const toggleCategory = (key) =>
    setForm((current) => ({
      ...current,
      preferredCategories: current.preferredCategories.includes(key)
        ? current.preferredCategories.filter((item) => item !== key)
        : [...current.preferredCategories, key],
    }));

  const toggleOffset = (offset) =>
    setForm((current) => ({
      ...current,
      reminderOffsetsDays: current.reminderOffsetsDays.includes(offset)
        ? current.reminderOffsetsDays.filter((item) => item !== offset)
        : [...current.reminderOffsetsDays, offset].sort((a, b) => b - a),
    }));

  const stepOnePatch = useMemo(
    () => ({
      fullName: form.fullName.trim(),
      qualification: form.qualification.trim(),
      college: form.college.trim(),
      graduationYear: form.graduationYear === "" ? null : Number(form.graduationYear),
      preferredLocation: form.preferredLocation.trim(),
      experienceLevel: form.experienceLevel,
      remotePreference: form.remotePreference,
    }),
    [form]
  );

  const validateStep = () => {
    if (step === 0) {
      if (!form.fullName.trim()) return "Please add your full name so we know what to call you.";
      return "";
    }
    if (step === 1) {
      if (form.preferredCategories.length === 0) return "Pick at least one category you're interested in — you can change this later.";
      return "";
    }
    if (step === 2) {
      if (form.skills.length === 0) return "Add at least one skill so match scores and reasons are meaningful.";
      return "";
    }
    return "";
  };

  const saveStep = async () => {
    if (step === 0) return updatePreferences(stepOnePatch);
    if (step === 1) return updatePreferences({ preferredCategories: form.preferredCategories });
    return updatePreferences({
      skills: form.skills,
      preferredStipendMin: form.preferredStipendMin === "" ? 0 : Number(form.preferredStipendMin),
      remindersEnabled: form.remindersEnabled,
      reminderOffsetsDays: form.reminderOffsetsDays,
    });
  };

  const next = async () => {
    setError("");
    const message = validateStep();
    if (message) {
      setError(message);
      return;
    }
    setSaving(true);
    try {
      await saveStep();
      setStep((current) => Math.min(2, current + 1));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(getErrorMessage(err, "Could not save your profile. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  const back = async () => {
    setError("");
    // Persist what has been entered so far without blocking navigation.
    if (step === 0 && form.fullName.trim()) {
      try {
        await saveStep();
      } catch {
        // ignore — the user can fix it on the next attempt
      }
    }
    setStep((current) => Math.max(0, current - 1));
  };

  const finish = async () => {
    setError("");
    const message = validateStep();
    if (message) {
      setError(message);
      return;
    }
    setSaving(true);
    try {
      await saveStep();
      await completeOnboarding();
      toast.success("Profile ready! Here are your personalized matches.");
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, "Could not finish onboarding. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  const skip = async () => {
    setSaving(true);
    setError("");
    try {
      if (form.fullName.trim() && form.fullName.trim() !== (preferences?.fullName || "")) {
        await updatePreferences({ fullName: form.fullName.trim() });
      }
      await completeOnboarding();
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, "Add your full name to continue."));
    } finally {
      setSaving(false);
    }
  };

  const selectedExperience = EXPERIENCE_LABELS;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200/70 bg-white">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Logo to={user?.isOnboarded ? "/dashboard" : "/"} />
          <div className="flex items-center gap-3">
            {user?.isOnboarded ? (
              <Button variant="ghost" size="sm" onClick={() => navigate("/dashboard")}>Cancel</Button>
            ) : (
              <>
                <span className="hidden text-xs text-slate-400 sm:inline">Signed in as {user?.email}</span>
                <Button variant="ghost" size="sm" onClick={async () => { await logout(); navigate("/login"); }}>Log out</Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:py-12">
        <div className="text-center">
          <span className="chip bg-brand-50 text-brand-700">Profile setup</span>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            {user?.isOnboarded ? "Update your profile" : `Let's personalise OpporTrack for you${user?.name ? `, ${user.name.split(" ")[0]}` : ""}`}
          </h1>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-500">
            Step {step + 1} of 3 — everything here can be changed later from Profile &amp; Settings.
          </p>
        </div>

        {/* Stepper */}
        <ol className="mx-auto mt-7 flex max-w-2xl items-center">
          {STEPS.map((item, index) => {
            const active = step === item.id;
            const complete = step > item.id;
            return (
              <li key={item.id} className={cx("flex items-center", index < STEPS.length - 1 && "flex-1")}>
                <button
                  type="button"
                  onClick={() => complete && setStep(item.id)}
                  disabled={!complete && !active}
                  className="flex items-center gap-2.5 text-left"
                >
                  <span
                    className={cx(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold transition",
                      active ? "bg-brand-600 text-white shadow-md shadow-brand-600/25" : complete ? "bg-emerald-500 text-white" : "bg-white text-slate-400 ring-1 ring-slate-200"
                    )}
                  >
                    {complete ? <Check className="h-4 w-4" /> : <item.icon className="h-4 w-4" />}
                  </span>
                  <span className={cx("hidden text-sm font-semibold sm:block", active ? "text-slate-900" : complete ? "text-slate-600" : "text-slate-400")}>
                    {item.title}
                  </span>
                </button>
                {index < STEPS.length - 1 ? (
                  <span className={cx("mx-3 h-0.5 flex-1 rounded-full sm:mx-4", step > item.id ? "bg-emerald-400" : "bg-slate-200")} />
                ) : null}
              </li>
            );
          })}
        </ol>

        <div className="card mt-8 p-5 sm:p-8">
          {error ? (
            <div className="mb-5 rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">
              {error}
            </div>
          ) : null}

          {step === 0 ? (
            <div className="animate-fade-up space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Tell us about yourself</h2>
                <p className="mt-0.5 text-sm text-slate-500">This helps us judge experience fit and personalize your matches.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Full name" htmlFor="ob-name" required>
                  <Input id="ob-name" value={form.fullName} onChange={set("fullName")} placeholder="e.g. Aarav Sharma" maxLength={100} />
                </Field>
                <Field label="Qualification / degree" htmlFor="ob-qual">
                  <Select id="ob-qual" value={form.qualification} onChange={set("qualification")}>
                    <option value="">Select your qualification</option>
                    {QUALIFICATIONS.map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="College / university" htmlFor="ob-college">
                  <Input id="ob-college" value={form.college} onChange={set("college")} placeholder="e.g. IIT Bombay" maxLength={160} />
                </Field>
                <Field label="Graduation year" htmlFor="ob-grad">
                  <Select id="ob-grad" value={form.graduationYear} onChange={set("graduationYear")}>
                    <option value="">Not sure yet</option>
                    {GRAD_YEARS.map((year) => (
                      <option key={year} value={year}>{year}</option>
                    ))}
                  </Select>
                </Field>
              </div>

              <div>
                <p className="label">Where are you based / prefer to work?</p>
                <Input value={form.preferredLocation} onChange={set("preferredLocation")} placeholder="e.g. Bengaluru, India (or leave blank for anywhere)" maxLength={100} />
              </div>

              <div>
                <p className="label">Experience level</p>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {Object.entries(selectedExperience)
                    .filter(([value]) => value !== "any")
                    .map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setForm((current) => ({ ...current, experienceLevel: value }))}
                        className={cx(
                          "flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition",
                          form.experienceLevel === value
                            ? "border-brand-500 bg-brand-50/60 ring-2 ring-brand-500/20"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        )}
                      >
                        <span className={cx("flex h-4 w-4 items-center justify-center rounded-full border-2", form.experienceLevel === value ? "border-brand-600" : "border-slate-300")}>
                          {form.experienceLevel === value ? <span className="h-2 w-2 rounded-full bg-brand-600" /> : null}
                        </span>
                        <span>
                          <span className="block text-sm font-semibold text-slate-800">{label}</span>
                          <span className="text-xs text-slate-500">{value === "student" ? "Currently studying" : value === "fresher" ? "0–1 years experience" : value === "mid" ? "2–5 years experience" : "5+ years experience"}</span>
                        </span>
                      </button>
                    ))}
                </div>
              </div>

              <div>
                <p className="label">Preferred work mode</p>
                <div className="flex flex-wrap gap-2">
                  {REMOTE_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setForm((current) => ({ ...current, remotePreference: option.value }))}
                      title={option.hint}
                      className={cx(
                        "rounded-xl border px-4 py-2 text-sm font-semibold transition",
                        form.remotePreference === option.value
                          ? "border-brand-500 bg-brand-600 text-white shadow-sm"
                          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="animate-fade-up space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">What are you looking for?</h2>
                <p className="mt-0.5 text-sm text-slate-500">Choose one or more categories. Opportunities in these categories score higher for you.</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {categories.filter((category) => category.isActive !== false).map((category) => {
                  const selected = form.preferredCategories.includes(category.key);
                  return (
                    <button
                      key={category.key}
                      type="button"
                      onClick={() => toggleCategory(category.key)}
                      aria-pressed={selected}
                      className={cx(
                        "flex items-start gap-3.5 rounded-2xl border p-4 text-left transition",
                        selected ? "border-brand-500 bg-brand-50/60 ring-2 ring-brand-500/20" : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50"
                      )}
                    >
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                        style={{ backgroundColor: `${category.color}18`, color: category.color }}
                      >
                        <CategoryIcon name={category.icon} className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold text-slate-900">{category.name}</span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{category.description}</span>
                      </span>
                      <span className={cx("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition", selected ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 bg-white")}>
                        {selected ? <Check className="h-3.5 w-3.5" /> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-slate-500">Selected {form.preferredCategories.length} of {categories.length}. You can change this any time.</p>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="animate-fade-up space-y-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Skills, compensation &amp; reminders</h2>
                <p className="mt-0.5 text-sm text-slate-500">We compare your skills with each listing's required skills to explain your score.</p>
              </div>

              <Field label="Your skills" htmlFor="ob-skills" hint="Type a skill and press Enter or comma to add it. Pick from suggestions or add your own." required>
                <SkillPicker
                  id="ob-skills"
                  value={form.skills}
                  onChange={(skills) => setForm((current) => ({ ...current, skills }))}
                  suggestions={SKILL_SUGGESTIONS}
                  placeholder="e.g. React, Python, SQL…"
                />
              </Field>

              <Field label="Minimum monthly stipend / compensation (₹)" htmlFor="ob-stipend" hint="Used to flag paid opportunities below your expectation. Leave 0 if it doesn't matter.">
                <Input
                  id="ob-stipend"
                  type="number"
                  min="0"
                  step="1000"
                  value={form.preferredStipendMin}
                  onChange={set("preferredStipendMin")}
                  placeholder="e.g. 25000"
                />
              </Field>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                      <BellRing className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-slate-900">Deadline reminders</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                        For every saved opportunity we'll remind you before its deadline. You can change the timing or turn reminders off later.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={form.remindersEnabled}
                    onClick={() => setForm((current) => ({ ...current, remindersEnabled: !current.remindersEnabled }))}
                    className={cx("relative mt-1 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors", form.remindersEnabled ? "bg-brand-600" : "bg-slate-300")}
                    aria-label="Toggle deadline reminders"
                  >
                    <span className={cx("inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform", form.remindersEnabled ? "translate-x-5" : "translate-x-0.5")} />
                  </button>
                </div>
                {form.remindersEnabled ? (
                  <div className="mt-4 border-t border-slate-200/80 pt-4">
                    <p className="mb-2.5 text-xs font-semibold text-slate-600">Remind me</p>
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
                              "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition",
                              active ? "border-brand-500 bg-white text-brand-700 shadow-sm" : "border-slate-200 bg-white/60 text-slate-500 hover:border-slate-300"
                            )}
                          >
                            {active ? <Check className="h-3.5 w-3.5" /> : null}
                            {REFRESH_OFFSET_LABEL(option.value)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Footer actions */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-6">
            {step > 0 ? (
              <Button variant="secondary" icon={ArrowLeft} onClick={back} disabled={saving}>
                Back
              </Button>
            ) : (
              <span />
            )}
            <div className="flex flex-wrap items-center gap-2">
              {!user?.isOnboarded ? (
                <Button variant="ghost" onClick={skip} disabled={saving}>
                  Skip for now
                </Button>
              ) : null}
              {step < 2 ? (
                <Button onClick={next} loading={saving} iconRight={ArrowRight}>
                  Continue
                </Button>
              ) : (
                <Button onClick={finish} loading={saving} iconRight={ArrowRight}>
                  {user?.isOnboarded ? "Save & go to dashboard" : "Finish setup & see my matches"}
                </Button>
              )}
            </div>
          </div>
        </div>

        <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-xs text-slate-400">
          <GraduationCap className="h-3.5 w-3.5" /> Your profile is only visible to you. Admins can see account details, never your private notes.
        </p>
      </main>
    </div>
  );
}
