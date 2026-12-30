import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Bell,
  BellRing,
  Bookmark,
  CalendarDays,
  ClipboardList,
  Compass,
  Plus,
  Sparkles,
  TrendingUp,
  UserRound,
} from "lucide-react";
import api, { getErrorMessage } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import {
  cx,
  formatDate,
  formatDateTime,
  formatTime,
  STATUS_LABELS,
  STATUS_STYLES,
  timeAgo,
} from "../lib/format.js";
import ApplicationModal from "../components/ApplicationModal.jsx";
import OpportunityCard from "../components/OpportunityCard.jsx";
import { Badge, Button, EmptyState, PageLoader, SectionHeading } from "../components/ui.jsx";

const EVENT_ICONS = {
  deadline: BellRing,
  interview: ClipboardList,
  follow_up: Bell,
  custom: BellRing,
};

const EVENT_TONES = {
  deadline: "bg-rose-50 text-rose-600",
  interview: "bg-violet-50 text-violet-600",
  follow_up: "bg-teal-50 text-teal-600",
  custom: "bg-amber-50 text-amber-600",
};

export default function DashboardPage() {
  const { user, preferences, refreshUser } = useAuth();
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingId, setSavingId] = useState(null);
  const [appModal, setAppModal] = useState({ open: false, opportunity: null });

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const [dashRes, catRes] = await Promise.all([api.get("/dashboard"), api.get("/categories")]);
      setData(dashRes.data);
      setCategories(catRes.data.items || []);
    } catch (err) {
      setError(getErrorMessage(err, "Could not load your dashboard."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggleSave = async (item) => {
    setSavingId(item.id);
    try {
      if (item.saved) {
        await api.delete(`/saved/${item.id}`);
        toast.info("Removed from saved opportunities.");
      } else {
        const { data: result } = await api.post("/saved", { opportunityId: item.id });
        toast.success(
          result.remindersCreated > 0
            ? `Saved! ${result.remindersCreated} deadline reminder${result.remindersCreated > 1 ? "s" : ""} scheduled.`
            : "Saved to your list."
        );
      }
      setData((current) => {
        if (!current) return current;
        const wasSaved = item.saved;
        return {
          ...current,
          stats: { ...current.stats, savedCount: Math.max(0, current.stats.savedCount + (wasSaved ? -1 : 1)) },
          recentMatches: current.recentMatches.map((match) => (match.id === item.id ? { ...match, saved: !wasSaved } : match)),
        };
      });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingId(null);
    }
  };

  if (loading) return <PageLoader label="Loading your dashboard…" />;

  if (error || !data) {
    return (
      <EmptyState
        icon={Compass}
        title="We couldn't load your dashboard"
        description={error || "Please check that the server is running and try again."}
        action={<Button onClick={() => load()}>Try again</Button>}
      />
    );
  }

  const { stats, upcomingEvents = [], recentMatches = [], recentApplications = [], profile } = data;
  const firstName = (profile.fullName || user?.name || "there").split(" ")[0];
  const istHour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "numeric", hour12: false }).format(new Date()));
  const greeting = istHour < 12 ? "Good morning" : istHour < 17 ? "Good afternoon" : "Good evening";
  const profileIncomplete = !profile.hasSkills || !(preferences?.preferredCategories?.length > 0);

  const statCards = [
    { label: "Saved opportunities", value: stats.savedCount, icon: Bookmark, tint: "bg-brand-50 text-brand-600", to: "/saved", hint: "Your shortlist" },
    { label: "Active applications", value: stats.activeApplications, icon: ClipboardList, tint: "bg-emerald-50 text-emerald-600", to: "/applications", hint: `${stats.applicationCount} tracked in total` },
    { label: "Upcoming interviews", value: stats.upcomingInterviews, icon: CalendarDays, tint: "bg-violet-50 text-violet-600", to: "/applications", hint: "Scheduled ahead" },
    { label: "Strong matches", value: stats.recommendedCount, icon: Sparkles, tint: "bg-amber-50 text-amber-600", to: "/recommendations", hint: "Scored 60% or higher" },
  ];

  return (
    <div className="space-y-7">
      <SectionHeading
        title={`${greeting}, ${firstName} 👋`}
        description="Here's what's on your opportunity radar today — deadlines, matches and applications at a glance."
        action={
          <>
            <Link to="/discover" className="btn btn-secondary btn-md">
              <Compass className="h-4 w-4" /> Discover
            </Link>
            <Button icon={Plus} onClick={() => setAppModal({ open: true, opportunity: null })}>
              Track application
            </Button>
          </>
        }
      />

      {profileIncomplete ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-brand-100 bg-gradient-to-r from-brand-50 to-violet-50 px-5 py-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-brand-600 shadow-sm">
              <UserRound className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-slate-900">Make your matches sharper</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                {!profile.hasSkills ? "Add your skills" : "Choose your preferred categories"} in your profile so match scores and reasons reflect what you actually want.
              </p>
            </div>
          </div>
          <Link to="/settings" className="btn btn-primary btn-sm">
            Complete profile <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : null}

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card) => (
          <Link key={card.label} to={card.to} className="card group flex items-center gap-4 p-5 transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-slate-200/70">
            <span className={cx("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl", card.tint)}>
              <card.icon className="h-6 w-6" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{card.label}</p>
              <p className="mt-0.5 text-2xl font-extrabold tracking-tight text-slate-900">{card.value}</p>
              <p className="truncate text-xs text-slate-500">{card.hint}</p>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-500" />
          </Link>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.55fr_1fr]">
        {/* Recent matches */}
        <section>
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Top matches for you</h2>
              <p className="text-xs text-slate-500">Ranked by skill, category, location, experience and deadline fit.</p>
            </div>
            <Link to="/recommendations" className="btn btn-ghost btn-sm shrink-0">
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {recentMatches.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {recentMatches.slice(0, 3).map((item) => (
                <OpportunityCard
                  key={item.id}
                  item={item}
                  categories={categories}
                  onToggleSave={toggleSave}
                  saving={savingId === item.id}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Sparkles}
              title="No strong matches yet"
              description="Add more skills and preferred categories to your profile, or browse Discover to find opportunities to save."
              action={<Link to="/discover" className="btn btn-primary btn-md">Browse opportunities</Link>}
            />
          )}
        </section>

        {/* Right column */}
        <div className="space-y-6">
          {/* Upcoming */}
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Coming up</h2>
                <p className="text-xs text-slate-500">Next 7 days across deadlines, interviews &amp; reminders</p>
              </div>
              <Link to="/calendar" className="btn btn-ghost btn-sm">Calendar</Link>
            </div>
            {upcomingEvents.length > 0 ? (
              <ul className="divide-y divide-slate-100">
                {upcomingEvents.map((event) => {
                  const Icon = EVENT_ICONS[event.type] || BellRing;
                  return (
                    <li key={event.id}>
                      <Link to={event.link || "/calendar"} className="flex items-start gap-3 px-5 py-3.5 transition hover:bg-slate-50">
                        <span className={cx("mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", EVENT_TONES[event.type] || "bg-slate-100 text-slate-600")}>
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-slate-800">{event.title}</p>
                          <p className="truncate text-xs text-slate-500">{event.subtitle}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-xs font-bold text-slate-700">{formatDate(event.date)}</p>
                          <p className="text-[11px] text-slate-400">{formatTime(event.date)}</p>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="px-5 py-8 text-center">
                <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                  <CalendarDays className="h-5 w-5" />
                </span>
                <p className="mt-3 text-sm font-semibold text-slate-700">Nothing due in the next 7 days</p>
                <p className="mt-1 text-xs text-slate-500">Save an opportunity or add a custom reminder to see it here.</p>
                <Button size="sm" variant="secondary" className="mt-4" onClick={() => setAppModal({ open: true, opportunity: null })}>
                  <Plus className="h-3.5 w-3.5" /> Add application
                </Button>
              </div>
            )}
            {upcomingEvents.length > 0 ? (
              <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-2.5 text-[11px] text-slate-500">
                {stats.upcomingEventsCount} event{stats.upcomingEventsCount === 1 ? "" : "s"} in the next 7 days
              </div>
            ) : null}
          </section>

          {/* Recent applications */}
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Recent applications</h2>
                <p className="text-xs text-slate-500">Your latest tracked opportunities</p>
              </div>
              <Link to="/applications" className="btn btn-ghost btn-sm">View all</Link>
            </div>
            {recentApplications.length > 0 ? (
              <ul className="divide-y divide-slate-100">
                {recentApplications.map((app) => (
                  <li key={app.id} className="flex items-center gap-3 px-5 py-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-800">{app.title}</p>
                      <p className="truncate text-xs text-slate-500">
                        {app.organization || "Organization not set"} · updated {timeAgo(app.updatedAt)}
                      </p>
                    </div>
                    <span className={cx("chip shrink-0", STATUS_STYLES[app.status])}>{STATUS_LABELS[app.status] || app.status}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-5 py-8 text-center">
                <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                  <ClipboardList className="h-5 w-5" />
                </span>
                <p className="mt-3 text-sm font-semibold text-slate-700">No applications tracked yet</p>
                <p className="mt-1 text-xs text-slate-500">Find something on Discover and add it to your tracker.</p>
              </div>
            )}
          </section>

          {/* Discovery pulse */}
          <section className="card flex items-center gap-4 p-5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-sky-600">
              <TrendingUp className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-slate-900">{stats.activeOpportunities} live opportunities</p>
              <p className="text-xs text-slate-500">
                {stats.newThisWeek} new this week from curated &amp; public sources
              </p>
            </div>
            <Link to="/discover" className="btn btn-secondary btn-sm">Explore</Link>
          </section>
        </div>
      </div>

      <ApplicationModal
        open={appModal.open}
        opportunity={appModal.opportunity}
        onClose={() => setAppModal({ open: false, opportunity: null })}
        onSaved={() => {
          load(true);
          refreshUser?.();
        }}
      />
    </div>
  );
}
