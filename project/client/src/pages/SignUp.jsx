import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, Mail, User } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { getErrorMessage } from "../api/client.js";
import { getGoogleIdToken, googleSignInAvailable } from "../lib/firebase.js";
import AuthShell from "../components/AuthShell.jsx";
import { GoogleButton } from "./Login.jsx";
import { Button, Field, Input } from "../components/ui.jsx";

export default function SignUpPage() {
  const { register, loginWithGoogle, meta } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (!form.name.trim()) return setError("Please enter your full name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return setError("Enter a valid email address.");
    if (form.password.length < 8) return setError("Password must be at least 8 characters.");
    if (form.password !== form.confirm) return setError("Passwords do not match.");
    setLoading(true);
    try {
      await register({ name: form.name.trim(), email: form.email.trim(), password: form.password });
      toast.success("Account created! Let's set up your profile.");
      navigate("/onboarding", { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, "Unable to create your account."));
    } finally {
      setLoading(false);
    }
  };

  const google = async () => {
    setError("");
    if (!googleSignInAvailable()) {
      setError("Google sign-up needs Firebase keys in client/.env. Use email and password for now.");
      return;
    }
    setGoogleLoading(true);
    try {
      const idToken = await getGoogleIdToken();
      const user = await loginWithGoogle(idToken);
      toast.success("Signed in with Google.");
      navigate(user.isOnboarded ? "/dashboard" : "/onboarding", { replace: true });
    } catch (err) {
      if (err?.code !== "auth/popup-closed-by-user") {
        setError(err?.code === "not-configured" ? err.message : getErrorMessage(err, "Google sign-up failed. Please try again."));
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const strength = (() => {
    let score = 0;
    if (form.password.length >= 8) score += 1;
    if (/[A-Z]/.test(form.password) && /[a-z]/.test(form.password)) score += 1;
    if (/\d/.test(form.password)) score += 1;
    if (/[^A-Za-z0-9]/.test(form.password)) score += 1;
    return score;
  })();

  return (
    <AuthShell
      title="Create your free account"
      subtitle="Set up your profile in under two minutes and get matched opportunities right away."
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className="link">Log in</Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error ? (
          <div className="rounded-xl border border-rose-100 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700" role="alert">
            {error}
          </div>
        ) : null}

        <Field label="Full name" htmlFor="signup-name" required>
          <div className="relative">
            <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              id="signup-name"
              autoComplete="name"
              placeholder="e.g. Aarav Sharma"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              className="pl-10"
              maxLength={100}
              required
            />
          </div>
        </Field>

        <Field label="Email address" htmlFor="signup-email" required>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              id="signup-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              className="pl-10"
              required
            />
          </div>
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Password" htmlFor="signup-password" required>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="signup-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="At least 8 characters"
                value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
                className="pl-10 pr-10"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </Field>
          <Field label="Confirm password" htmlFor="signup-confirm" required>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="signup-confirm"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Repeat password"
                value={form.confirm}
                onChange={(event) => setForm({ ...form, confirm: event.target.value })}
                className="pl-10"
                required
              />
            </div>
          </Field>
        </div>

        {form.password ? (
          <div>
            <div className="flex gap-1">
              {[1, 2, 3, 4].map((level) => (
                <span
                  key={level}
                  className={`h-1.5 flex-1 rounded-full transition ${
                    level <= strength ? (strength <= 2 ? "bg-amber-400" : "bg-emerald-500") : "bg-slate-200"
                  }`}
                />
              ))}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              {strength <= 1 ? "Weak — add upper & lower case letters, numbers and symbols." : strength === 2 ? "Okay — add a number or symbol to strengthen it." : "Good password strength."}
            </p>
          </div>
        ) : null}

        <Button type="submit" loading={loading} className="w-full" size="lg">
          Create account
        </Button>

        <div className="relative py-1 text-center">
          <span className="relative z-10 bg-slate-50 px-3 text-xs font-medium uppercase tracking-wider text-slate-400">or</span>
          <span className="absolute left-0 right-0 top-1/2 h-px bg-slate-200" />
        </div>

        <GoogleButton onClick={google} loading={googleLoading} />
        {!meta.googleAuthEnabled ? (
          <p className="text-center text-[11px] text-slate-400">
            Google sign-in is optional and can be enabled with Firebase keys in the environment.
          </p>
        ) : null}
      </form>
    </AuthShell>
  );
}
