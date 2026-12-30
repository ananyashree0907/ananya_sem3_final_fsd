import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2, Eye, EyeOff, Lock } from "lucide-react";
import api, { getErrorMessage } from "../api/client.js";
import AuthShell from "../components/AuthShell.jsx";
import { Button, Field, Input } from "../components/ui.jsx";

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get("token") || "";
  const [form, setForm] = useState({ password: "", confirm: "" });
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const tokenLooksValid = useMemo(() => token.length >= 10, [token]);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (form.password.length < 8) return setError("Password must be at least 8 characters.");
    if (form.password !== form.confirm) return setError("Passwords do not match.");
    setLoading(true);
    try {
      await api.post("/auth/reset-password", { token, password: form.password });
      setDone(true);
    } catch (err) {
      setError(getErrorMessage(err, "Could not reset your password. Request a new link and try again."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Your new password must be at least 8 characters. All other active sessions will be signed out."
      footer={
        <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-700">
          Back to log in
        </Link>
      }
    >
      {done ? (
        <div className="card p-6 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-6 w-6" />
          </span>
          <h2 className="mt-3 text-lg font-bold text-slate-900">Password updated</h2>
          <p className="mt-1.5 text-sm text-slate-600">You can now log in with your new password.</p>
          <Button className="mt-5 w-full" onClick={() => navigate("/login", { replace: true })}>
            Go to log in
          </Button>
        </div>
      ) : !tokenLooksValid ? (
        <div className="card p-6">
          <h2 className="text-base font-bold text-slate-900">This reset link is incomplete</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            The link is missing its reset token. Open the full link from your email, or request a new one.
          </p>
          <Link to="/forgot-password" className="btn btn-primary btn-md mt-4 w-full">
            Request a new link
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error ? (
            <div className="rounded-xl border border-rose-100 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700" role="alert">
              {error}
            </div>
          ) : null}
          <Field label="New password" htmlFor="reset-password" required>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="reset-password"
                type={show ? "text" : "password"}
                autoComplete="new-password"
                placeholder="At least 8 characters"
                value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
                className="pl-10 pr-10"
                required
              />
              <button
                type="button"
                onClick={() => setShow((value) => !value)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label={show ? "Hide password" : "Show password"}
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </Field>
          <Field label="Confirm new password" htmlFor="reset-confirm" required>
            <Input
              id="reset-confirm"
              type={show ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Repeat your new password"
              value={form.confirm}
              onChange={(event) => setForm({ ...form, confirm: event.target.value })}
              required
            />
          </Field>
          <Button type="submit" loading={loading} className="w-full" size="lg">
            Update password
          </Button>
          <p className="text-center text-xs text-slate-500">
            Link expired? <Link to="/forgot-password" className="link">Request a new one</Link>
          </p>
        </form>
      )}
    </AuthShell>
  );
}
