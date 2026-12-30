import { Link } from "react-router-dom";
import { BellRing, BrainCircuit, CheckCircle2, ShieldCheck } from "lucide-react";
import Logo from "./Logo.jsx";

const HIGHLIGHTS = [
  { icon: BrainCircuit, text: "Explainable match scores with matching and missing skills" },
  { icon: BellRing, text: "Deadline reminders 7, 3, 1 and 0 days before closing" },
  { icon: ShieldCheck, text: "Your data stays private to your account — we never auto-apply" },
];

export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Brand panel */}
      <div className="relative hidden w-[44%] flex-col justify-between overflow-hidden bg-gradient-to-br from-brand-700 via-brand-600 to-violet-700 p-10 text-white lg:flex xl:p-14">
        <div className="bg-grid absolute inset-0 opacity-25" />
        <div className="absolute -right-20 top-1/4 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute -bottom-24 -left-16 h-80 w-80 rounded-full bg-fuchsia-400/20 blur-3xl" />

        <div className="relative">
          <Logo to="/" light />
        </div>

        <div className="relative max-w-md">
          <span className="chip bg-white/15 text-brand-100">Your opportunity radar</span>
          <h2 className="mt-5 text-3xl font-extrabold leading-tight tracking-tight xl:text-4xl">
            Every deadline, every application — under control.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-brand-100">
            OpporTrack discovers internships, jobs, hackathons, scholarships and fellowships, ranks them for your profile
            and keeps you ahead of every closing date.
          </p>
          <ul className="mt-8 space-y-3.5">
            {HIGHLIGHTS.map((item) => (
              <li key={item.text} className="flex items-start gap-3 text-sm text-brand-50">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/15">
                  <item.icon className="h-4 w-4" />
                </span>
                <span className="leading-relaxed">{item.text}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative flex items-center gap-2 text-xs text-brand-200">
          <CheckCircle2 className="h-3.5 w-3.5" /> Free to use · Built for students and early-career professionals
        </p>
      </div>

      {/* Form panel */}
      <div className="flex flex-1 flex-col">
        <div className="flex items-center justify-between p-5 lg:hidden">
          <Logo to="/" />
          <Link to="/" className="text-sm font-medium text-slate-500 hover:text-slate-800">← Back home</Link>
        </div>
        <div className="flex flex-1 items-center justify-center px-4 py-8 sm:px-8">
          <div className="w-full max-w-md">
            <div className="mb-7">
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">{title}</h1>
              {subtitle ? <p className="mt-2 text-sm leading-relaxed text-slate-500">{subtitle}</p> : null}
            </div>
            {children}
            {footer ? <div className="mt-6 text-center text-sm text-slate-500">{footer}</div> : null}
          </div>
        </div>
        <p className="hidden px-8 pb-6 text-center text-xs text-slate-400 lg:block">
          By continuing you agree to use OpporTrack responsibly. Applications are always submitted on the official site.
        </p>
      </div>
    </div>
  );
}
