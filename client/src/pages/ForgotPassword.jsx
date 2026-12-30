import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CheckCircle2, KeyRound, Mail } from "lucide-react";
import api, { getErrorMessage } from "../api/client.js";
import AuthShell from "../components/AuthShell.jsx";
import { Button, Field, Input } from "../components/ui.jsx";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (!email.trim()) {
      setError("Enter the email address linked to your account.");
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.post("/auth/forgot-password", { email: email.trim() });
      setResult(data);
    } catch (err) {
      setError(getErrorMessage(err, "Could not send the reset email. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your account email and we'll send you a secure link to choose a new password. The link expires in 30 minutes."
      footer={
        <Link to="/login" className="inline-flex items-center gap-1.5 font-semibold text-brand-600 hover:text-brand-700">
          <ArrowLeft className="h-4 w-4" /> Back to log in
        </Link>
      }
    >
      {result ? (
        <div className="space-y-4">
          <div className="card p-5">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <h2 className="mt-3 text-base font-bold text-slate-900">Check your inbox</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{result.message}</p>
          </div>

          {result.devResetUrl ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
              <p className="flex items-center gap-1.5 font-bold text-amber-900">
                <KeyRound className="h-4 w-4" /> Development mode — email provider not configured
              </p>
              <p className="mt-1 text-xs leading-relaxed text-amber-800">
                No email was actually sent (Resend API key is not set). Use this one-time reset link to continue testing:
              </p>
              <Link to={`/reset-password?token=${result.devResetToken}`} className="btn btn-primary btn-sm mt-3">
                Open reset link
              </Link>
              <p className="mt-2 break-all text-[11px] text-amber-700">{result.devResetUrl}</p>
            </div>
          ) : null}

          <Button variant="secondary" className="w-full" onClick={() => { setResult(null); setEmail(""); }}>
            Use a different email
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error ? (
            <div className="rounded-xl border border-rose-100 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700" role="alert">
              {error}
            </div>
          ) : null}
          <Field label="Email address" htmlFor="forgot-email" required>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                id="forgot-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="pl-10"
                required
              />
            </div>
          </Field>
          <Button type="submit" loading={loading} className="w-full" size="lg">
            Send reset link
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
