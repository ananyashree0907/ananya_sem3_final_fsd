import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, Mail, ShieldCheck } from "lucide-react";
import { getGoogleIdToken, googleSignInAvailable } from "../lib/firebase.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { getErrorMessage } from "../api/client.js";
import AuthShell from "../components/AuthShell.jsx";
import { Button, Field, Input } from "../components/ui.jsx";

function GoogleButton({ onClick, loading, disabled }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading || disabled}
      className="btn btn-secondary btn-md w-full disabled:cursor-not-allowed disabled:opacity-50"
    >
      <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z" />
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" />
        <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z" />
        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z" />
      </svg>
      Continue with Google
    </button>
  );
}

export { GoogleButton };

export default function LoginPage() {
  const { login, loginWithGoogle, meta } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");

  const redirectAfter = (user) => {
    const from = location.state?.from;
    if (from && from !== "/login" && from !== "/signup") navigate(from, { replace: true });
    else navigate(user.isOnboarded ? "/dashboard" : "/onboarding", { replace: true });
  };

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (!form.email.trim() || !form.password) {
      setError("Enter your email and password.");
      return;
    }
    setLoading(true);
    try {
      const user = await login(form.email.trim(), form.password);
      toast.success(`Welcome back${user.name ? `, ${user.name.split(" ")[0]}` : ""}!`);
      redirectAfter(user);
    } catch (err) {
      const message = getErrorMessage(err, "Unable to log in. Please try again.");
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const google = async () => {
    setError("");
    if (!googleSignInAvailable()) {
      setError("Google sign-in needs Firebase keys in client/.env. Use email and password for now.");
      return;
    }
    setGoogleLoading(true);
    try {
      const idToken = await getGoogleIdToken();
      const user = await loginWithGoogle(idToken);
      toast.success("Signed in with Google.");
      redirectAfter(user);
    } catch (err) {
      if (err?.code === "auth/popup-closed-by-user") {
        // user dismissed the popup — not an error worth shouting about
      } else if (err?.code === "not-configured") {
        setError(err.message);
      } else {
        setError(getErrorMessage(err, "Google sign-in failed. Please try again."));
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to see your matches, saved opportunities and upcoming deadlines."
      footer={
        <>
          New to OpporTrack?{" "}
          <Link to="/signup" className="link">Create a free account</Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error ? (
          <div className="rounded-xl border border-rose-100 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700" role="alert">
            {error}
          </div>
        ) : null}

        <Field label="Email address" htmlFor="login-email" required>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              id="login-email"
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

        <Field label="Password" htmlFor="login-password" required>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Enter your password"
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

        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-xs font-semibold text-brand-600 hover:text-brand-700 hover:underline">
            Forgot password?
          </Link>
        </div>

        <Button type="submit" loading={loading} className="w-full" size="lg">
          Log in
        </Button>

        <div className="relative py-1 text-center">
          <span className="relative z-10 bg-slate-50 px-3 text-xs font-medium uppercase tracking-wider text-slate-400">or</span>
          <span className="absolute left-0 right-0 top-1/2 h-px bg-slate-200" />
        </div>

        <GoogleButton onClick={google} loading={googleLoading} disabled={!meta.googleAuthEnabled && false} />
        {!meta.googleAuthEnabled ? (
          <p className="text-center text-[11px] text-slate-400">
            Google sign-in is optional and can be enabled with Firebase keys in the environment.
          </p>
        ) : null}
      </form>

      <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-xs text-slate-500">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
        <span>
          Demo accounts (after seeding): <strong className="text-slate-700">demo@opportrack.dev</strong> / Demo@12345 ·{" "}
          <strong className="text-slate-700">admin@opportrack.dev</strong> / Admin@12345
        </span>
      </div>
    </AuthShell>
  );
}
