import { Link } from "react-router-dom";
import {
  ArrowRight,
  BellRing,
  Bookmark,
  BrainCircuit,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Compass,
  FileCheck2,
  Radar,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  Zap,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { CATEGORY_FALLBACK } from "../lib/format.js";
import Logo from "../components/Logo.jsx";
import CategoryIcon from "../components/CategoryIcon.jsx";

const FEATURES = [
  {
    icon: BrainCircuit,
    title: "Explainable AI matches",
    description: "Every opportunity gets a transparent match score with reasons, matching skills and the skills you still need to build.",
    color: "bg-brand-50 text-brand-600",
  },
  {
    icon: Compass,
    title: "Auto-discovered opportunities",
    description: "Internships, jobs, hackathons, coding contests, scholarships and fellowships collected from feeds, APIs and curated sources.",
    color: "bg-sky-50 text-sky-600",
  },
  {
    icon: BellRing,
    title: "Never miss a deadline",
    description: "Smart reminders 7, 3, 1 and 0 days before every deadline — customisable, synced to your calendar, in-app and by email.",
    color: "bg-rose-50 text-rose-600",
  },
  {
    icon: ClipboardList,
    title: "Application tracker",
    description: "Track every application from interested to interview to offer, with dates, notes and automatic follow-up reminders.",
    color: "bg-emerald-50 text-emerald-600",
  },
  {
    icon: CalendarDays,
    title: "Unified calendar",
    description: "Deadlines, interviews, follow-ups and personal reminders in one clean day, week and month view.",
    color: "bg-amber-50 text-amber-600",
  },
  {
    icon: FileCheck2,
    title: "Quality signals",
    description: "Duplicate listings are grouped, broken links flagged, expired opportunities swept automatically and uncertain data surfaced transparently.",
    color: "bg-violet-50 text-violet-600",
  },
];

const STEPS = [
  { icon: Target, title: "Tell us about you", text: "Your qualification, skills, preferred categories, location and experience level." },
  { icon: Sparkles, title: "Get matched", text: "See opportunities ranked with a clear score and plain-language reasons." },
  { icon: Bookmark, title: "Save & track", text: "Save what interests you and move applications through every stage." },
  { icon: BellRing, title: "Stay ahead", text: "Get reminded before deadlines and interviews so nothing slips." },
];

export default function LandingPage() {
  const { user } = useAuth();
  const primaryTo = user ? (user.isOnboarded ? "/dashboard" : "/onboarding") : "/signup";
  const secondaryTo = user ? "/discover" : "/login";

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Logo />
          <nav className="hidden items-center gap-8 text-sm font-medium text-slate-600 md:flex">
            <a href="#features" className="transition hover:text-slate-900">Features</a>
            <a href="#how-it-works" className="transition hover:text-slate-900">How it works</a>
            <a href="#categories" className="transition hover:text-slate-900">What you'll find</a>
          </nav>
          <div className="flex items-center gap-2">
            {user ? (
              <Link to={primaryTo} className="btn btn-primary btn-md">
                {user.isOnboarded ? "Open dashboard" : "Finish onboarding"} <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn btn-ghost btn-md">Log in</Link>
                <Link to="/signup" className="btn btn-primary btn-md">
                  Get started free <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="bg-grid absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_top,black,transparent_72%)]" />
        <div className="absolute -left-32 top-10 -z-10 h-80 w-80 rounded-full bg-brand-200/50 blur-3xl" />
        <div className="absolute -right-24 top-40 -z-10 h-96 w-96 rounded-full bg-violet-200/50 blur-3xl" />
        <div className="mx-auto grid max-w-7xl items-center gap-14 px-4 pb-20 pt-16 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:px-8 lg:pb-28 lg:pt-24">
          <div className="animate-fade-up">
            <span className="chip bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-600/15">
              <Sparkles className="h-3.5 w-3.5" /> Your personal opportunity radar
            </span>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.1] tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
              Find the right opportunities.{" "}
              <span className="bg-gradient-to-r from-brand-600 via-violet-600 to-fuchsia-600 bg-clip-text text-transparent">
                Never miss a deadline.
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-600">
              OpporTrack brings internships, jobs, hackathons, coding competitions, scholarships and fellowships into one
              place — ranks them for <em>your</em> profile with explainable match scores, and reminds you before every deadline.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to={primaryTo} className="btn btn-primary btn-lg shadow-lg shadow-brand-600/25">
                {user ? "Go to dashboard" : "Start tracking for free"} <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to={secondaryTo} className="btn btn-secondary btn-lg">
                {user ? "Explore opportunities" : "Log in to your account"}
              </Link>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-emerald-500" /> Free to use</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-emerald-500" /> 7 opportunity categories</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-emerald-500" /> We never auto-apply for you</span>
            </div>
          </div>

          {/* Hero visual */}
          <div className="relative animate-fade-up [animation-delay:120ms]">
            <div className="absolute -inset-4 -z-10 rounded-[2rem] bg-gradient-to-br from-brand-200/60 via-white to-violet-200/60 blur-2xl" />
            <div className="card relative overflow-hidden p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Good morning, Aarav</p>
                  <p className="mt-0.5 text-lg font-extrabold text-slate-900">Your opportunity radar</p>
                </div>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <Radar className="h-5 w-5" />
                </span>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-2.5">
                {[
                  { label: "Saved", value: "8", icon: Bookmark, tint: "text-brand-600 bg-brand-50" },
                  { label: "Active apps", value: "4", icon: ClipboardList, tint: "text-emerald-600 bg-emerald-50" },
                  { label: "Deadlines", value: "3", icon: BellRing, tint: "text-rose-600 bg-rose-50" },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                    <span className={`inline-flex h-7 w-7 items-center justify-center rounded-lg ${stat.tint}`}>
                      <stat.icon className="h-4 w-4" />
                    </span>
                    <p className="mt-2 text-xl font-extrabold text-slate-900">{stat.value}</p>
                    <p className="text-[11px] font-medium text-slate-500">{stat.label}</p>
                  </div>
                ))}
              </div>

              <div className="mt-4 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="chip bg-indigo-50 text-indigo-700">Internships</span>
                    <p className="mt-2 text-sm font-bold text-slate-900">Frontend Developer Intern (React)</p>
                    <p className="text-xs text-slate-500">Zomato · Bengaluru · Hybrid</p>
                  </div>
                  <div className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-full bg-emerald-50 text-emerald-700 ring-4 ring-emerald-100">
                    <span className="text-base font-extrabold leading-none">92</span>
                    <span className="text-[9px] font-semibold uppercase">match</span>
                  </div>
                </div>
                <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                  <p className="flex items-start gap-1.5"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" /> You have 4 of 4 required skills: React, JavaScript, Tailwind CSS, Git.</p>
                  <p className="flex items-start gap-1.5"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" /> Matches your preferred category: Internships.</p>
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <span className="chip bg-rose-50 text-rose-600"><Zap className="h-3 w-3" /> Closes in 5 days</span>
                  <span className="chip bg-slate-100 text-slate-600"><BellRing className="h-3 w-3" /> 4 reminders scheduled</span>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-3 rounded-2xl border border-amber-100 bg-amber-50/70 p-3.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <CalendarDays className="h-4 w-4" />
                </span>
                <div className="text-xs">
                  <p className="font-bold text-slate-800">Smart India Hackathon 2027 — registrations close</p>
                  <p className="text-slate-600">Reminder set for 3 days before · Calendar synced</p>
                </div>
              </div>
            </div>
            <div className="animate-float absolute -bottom-5 -left-4 hidden rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xl sm:block">
              <p className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600"><ShieldCheck className="h-4 w-4" /></span>
                Verified listing · Official link
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Stats strip */}
      <section className="border-y border-slate-200/70 bg-slate-50/70">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 py-10 sm:px-6 md:grid-cols-4 lg:px-8">
          {[
            { value: "7", label: "Opportunity categories", icon: Compass },
            { value: "4", label: "Default reminder windows", icon: BellRing },
            { value: "8", label: "Application stages tracked", icon: ClipboardList },
            { value: "100%", label: "Explainable match scores", icon: BrainCircuit },
          ].map((item) => (
            <div key={item.label} className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-brand-600 shadow-sm ring-1 ring-slate-200/70">
                <item.icon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-2xl font-extrabold tracking-tight text-slate-900">{item.value}</p>
                <p className="text-xs font-medium text-slate-500">{item.label}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <span className="chip bg-brand-50 text-brand-700">Everything in one place</span>
          <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Built to take you from <span className="text-brand-600">“I found it”</span> to <span className="text-brand-600">“I got it”</span>
          </h2>
          <p className="mt-3 text-slate-600">
            Stop juggling bookmarks, spreadsheets and screenshots. OpporTrack keeps discovery, matching, tracking and
            reminders together.
          </p>
        </div>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="card p-6 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-slate-200/70">
              <span className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${feature.color}`}>
                <feature.icon className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-base font-bold text-slate-900">{feature.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{feature.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="bg-slate-900 py-20 text-white lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="chip bg-white/10 text-brand-200">How it works</span>
            <h2 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">Four steps to a calmer opportunity hunt</h2>
            <p className="mt-3 text-slate-300">Set up your profile once — OpporTrack does the sorting, chasing and reminding.</p>
          </div>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <div key={step.title} className="relative rounded-2xl border border-white/10 bg-white/[0.04] p-6">
                <span className="absolute right-5 top-5 text-4xl font-extrabold text-white/10">0{index + 1}</span>
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-brand-500/20 text-brand-300">
                  <step.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-base font-bold">{step.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-300">{step.text}</p>
              </div>
            ))}
          </div>
          <div className="mt-12 text-center">
            <Link to={primaryTo} className="btn btn-lg bg-white text-slate-900 hover:bg-brand-50">
              {user ? "Open your dashboard" : "Create your free account"} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Categories */}
      <section id="categories" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <span className="chip bg-brand-50 text-brand-700">Seven categories, one radar</span>
            <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">Every kind of opportunity worth chasing</h2>
          </div>
          <Link to={primaryTo} className="btn btn-secondary btn-md">
            <Search className="h-4 w-4" /> Explore opportunities
          </Link>
        </div>
        <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {CATEGORY_FALLBACK.map((category) => (
            <div key={category.key} className="card flex items-center gap-3.5 p-4">
              <span
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: `${category.color}18`, color: category.color }}
              >
                <CategoryIcon name={category.icon} className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-bold text-slate-900">{category.name}</p>
                <p className="text-xs text-slate-500">Matched, tracked & reminded</p>
              </div>
            </div>
          ))}
          <div className="card flex items-center justify-between gap-3 bg-gradient-to-br from-brand-600 to-violet-600 p-4 text-white">
            <div>
              <p className="text-sm font-bold">Ready to find yours?</p>
              <p className="text-xs text-brand-100">Takes less than two minutes.</p>
            </div>
            <Link to={primaryTo} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 transition hover:bg-white/25" aria-label="Get started">
              <ArrowRight className="h-5 w-5" />
            </Link>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-700 to-violet-700 px-6 py-14 text-center text-white shadow-2xl shadow-brand-600/25 sm:px-12">
          <div className="bg-grid absolute inset-0 opacity-30" />
          <div className="relative mx-auto max-w-2xl">
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Your next opportunity is closer than you think.</h2>
            <p className="mt-3 text-brand-100">
              Join students and early-career professionals who let OpporTrack watch the deadlines so they can focus on preparing.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link to={primaryTo} className="btn btn-lg bg-white text-brand-700 hover:bg-brand-50">
                {user ? "Go to dashboard" : "Start for free"} <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to={secondaryTo} className="btn btn-lg border border-white/25 bg-white/10 text-white hover:bg-white/20">
                {user ? "Browse opportunities" : "I already have an account"}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <Logo size="sm" />
          <p>Discover, match, track and apply — always on the official site.</p>
          <div className="flex items-center gap-4">
            <Link to="/login" className="hover:text-slate-800">Log in</Link>
            <Link to="/signup" className="hover:text-slate-800">Sign up</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
