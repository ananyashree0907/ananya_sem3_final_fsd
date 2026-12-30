import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ClipboardList,
  Clock,
  Mail,
  Megaphone,
  Play,
  Radar,
  RefreshCw,
  TrendingUp,
  Users,
} from "lucide-react";
import api, { getErrorMessage } from "../../api/client.js";
import { useToast } from "../../context/ToastContext.jsx";
import { categoryMeta, CATEGORY_FALLBACK, cx, formatDateTime, formatNumber, timeAgo } from "../../lib/format.js";
import { Badge, Button, PageLoader, Spinner } from "../../components/ui.jsx";

const WEEKDAY_FMT = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", weekday: "short" });

function dayLabel(dateKey) {
  const date = new Date(`${dateKey}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? dateKey : WEEKDAY_FMT.format(date);
}

export default function OverviewTab({ onNavigate }) {
  const { toast } = useToast();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/admin/stats");
      setStats(data);
    } catch (err) {
      setError(getErrorMessage(err, "Could not load admin statistics."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const runDiscovery = async () => {
    setRunning(true);
    try {
      const { data } = await api.post("/admin/discovery/run");
      const created = (data.logs || []).reduce((sum, log) => sum + (log.created || 0), 0);
      toast.success(`Discovery finished across ${data.logs?.length || 0} source(s) — ${created} new opportunit${created === 1 ? "y" : "ies"}.`);
      await load(true);
    } catch (err) {
      toast.error(getErrorMessage(err, "Discovery run failed."));
    } finally {
      setRunning(false);
    }
  };

  const maxDay = useMemo(() => Math.max(1, ...(stats?.newOpportunitiesPerDay || []).map((entry) => entry.created || 0)), [stats]);
  const maxCategory = useMemo(() => Math.max(1, ...(stats?.categoryBreakdown || []).map((entry) => entry.count || 0)), [stats]);

  if (loading) return <PageLoader label="Loading admin overview…" />;
  if (error || !stats) {
    return (
      <div className="card flex flex-col items-center gap-3 p-8 text-center">
        <AlertTriangle className="h-6 w-6 text-rose-500" />
        <p className="text-sm text-slate-600">{error || "Statistics unavailable."}</p>
        <Button onClick={() => load()}>Try again</Button>
      </div>
    );
  }

  const cards = [
    { label: "Total users", value: stats.users.total, sub: `${stats.users.active} active · ${stats.users.onboarded} onboarded`, icon: Users, tint: "bg-brand-50 text-brand-600", tab: "users" },
    { label: "Live opportunities", value: stats.opportunities.active, sub: `${stats.opportunities.total} total · ${stats.opportunities.flagged} flagged`, icon: Radar, tint: "bg-sky-50 text-sky-600", tab: "opportunities" },
    { label: "Saved entries", value: stats.saved, sub: "Across all users", icon: Bookmark, tint: "bg-violet-50 text-violet-600", tab: null },
    { label: "Applications tracked", value: stats.applications, sub: "Across all users", icon: ClipboardList, tint: "bg-emerald-50 text-emerald-600", tab: null },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">Live snapshot of the platform. Last refreshed {timeAgo(stats.latestDiscovery?.startedAt) || "just now"}.</p>
        <div className="flex items-center gap-2">
          <Button variant="secondary" icon={RefreshCw} onClick={() => load(true)}>Refresh</Button>
          <Button icon={Play} loading={running} onClick={runDiscovery}>Run discovery now</Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <div
            key={card.label}
            className={cx("card flex items-center gap-4 p-5", card.tab && "cursor-pointer transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-slate-200/70")}
            onClick={card.tab ? () => onNavigate?.(card.tab) : undefined}
          >
            <span className={cx("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl", card.tint)}>
              <card.icon className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{card.label}</p>
              <p className="text-2xl font-extrabold tracking-tight text-slate-900">{formatNumber(card.value)}</p>
              <p className="truncate text-xs text-slate-500">{card.sub}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        {/* Discovery chart */}
        <section className="card p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <TrendingUp className="h-4 w-4 text-brand-500" /> New opportunities — last 7 days
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">Opportunities created per day across all discovery runs (IST dates).</p>
            </div>
            <Button variant="ghost" size="sm" iconRight={ArrowRight} onClick={() => onNavigate?.("discovery")}>
              Logs
            </Button>
          </div>
          {stats.newOpportunitiesPerDay?.length ? (
            <div className="mt-6">
              <div className="flex h-44 items-end gap-2 sm:gap-3">
                {stats.newOpportunitiesPerDay.map((entry) => {
                  const height = entry.created > 0 ? Math.max(6, Math.round((entry.created / maxDay) * 100)) : 2;
                  return (
                    <div key={entry.date} className="group flex flex-1 flex-col items-center gap-1.5" title={`${entry.date}: ${entry.created} new, ${entry.runs} run(s)`}>
                      <span className="text-[11px] font-bold text-slate-600">{entry.created}</span>
                      <div className="flex h-32 w-full items-end justify-center">
                        <div
                          className={cx("w-full max-w-[42px] rounded-t-lg transition-all group-hover:opacity-80", entry.created > 0 ? "bg-gradient-to-t from-brand-500 to-violet-400" : "bg-slate-200")}
                          style={{ height: `${height}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-semibold text-slate-500">{dayLabel(entry.date)}</span>
                      <span className="text-[10px] text-slate-400">{entry.runs} run{entry.runs === 1 ? "" : "s"}{entry.failedRuns ? ` · ${entry.failedRuns} failed` : ""}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="mt-6 rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-500">
              No discovery runs in the last 7 days. Use “Run discovery now” to fetch from enabled sources.
            </div>
          )}

          {/* Latest discovery */}
          {stats.latestDiscovery ? (
            <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Latest discovery run</p>
                <span className={cx("chip", stats.latestDiscovery.status === "completed" ? "bg-emerald-50 text-emerald-700" : stats.latestDiscovery.status === "failed" ? "bg-rose-50 text-rose-700" : stats.latestDiscovery.status === "partial" ? "bg-amber-50 text-amber-800" : "bg-slate-200 text-slate-700")}>
                  {stats.latestDiscovery.status}
                </span>
              </div>
              <p className="mt-1.5 text-sm font-bold text-slate-900">
                {stats.latestDiscovery.sourceName || "Unknown source"} <span className="font-normal text-slate-500">· {formatDateTime(stats.latestDiscovery.startedAt)}</span>
              </p>
              <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
                {[
                  { label: "Fetched", value: stats.latestDiscovery.fetched },
                  { label: "Created", value: stats.latestDiscovery.created },
                  { label: "Updated", value: stats.latestDiscovery.updated },
                  { label: "Skipped", value: stats.latestDiscovery.skipped },
                  { label: "Flagged", value: stats.latestDiscovery.flagged },
                  { label: "Expired", value: stats.latestDiscovery.expired },
                ].map((item) => (
                  <div key={item.label} className="rounded-lg bg-white px-2.5 py-2 ring-1 ring-slate-200/70">
                    <p className="text-base font-extrabold leading-none text-slate-900">{item.value ?? 0}</p>
                    <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">{item.label}</p>
                  </div>
                ))}
              </div>
              {stats.latestDiscovery.errors?.length ? (
                <p className="mt-2 truncate text-xs text-rose-600" title={stats.latestDiscovery.errors.join(" | ")}>
                  {stats.latestDiscovery.errors[0]}
                </p>
              ) : null}
            </div>
          ) : null}
        </section>

        {/* Right column */}
        <div className="space-y-6">
          {/* Categories */}
          <section className="card p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Active opportunities by category</h2>
              <Button variant="ghost" size="sm" iconRight={ArrowRight} onClick={() => onNavigate?.("categories")}>Manage</Button>
            </div>
            {stats.categoryBreakdown?.length ? (
              <ul className="mt-4 space-y-3">
                {stats.categoryBreakdown.map((row) => {
                  const meta = categoryMeta(row.category, CATEGORY_FALLBACK);
                  return (
                    <li key={row.category}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700">{meta.name}</span>
                        <span className="font-bold text-slate-500">{row.count}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full" style={{ width: `${Math.max(4, Math.round((row.count / maxCategory) * 100))}%`, backgroundColor: meta.color }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-slate-500">No active opportunities yet.</p>
            )}
          </section>

          {/* Sources */}
          <section className="card p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Megaphone className="h-4 w-4 text-slate-400" /> Sources health
              </h2>
              <Button variant="ghost" size="sm" iconRight={ArrowRight} onClick={() => onNavigate?.("sources")}>Manage</Button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <Badge tone="slate">{stats.sources.total} total</Badge>
              <Badge tone="emerald">{stats.sources.active} enabled</Badge>
              {stats.sources.failing > 0 ? <Badge tone="rose">{stats.sources.failing} failing</Badge> : <Badge tone="emerald">No failures</Badge>}
            </div>
            <ul className="mt-4 space-y-2.5">
              {(stats.sources.items || []).map((source) => (
                <li key={source.id} className="flex items-center gap-3 rounded-xl border border-slate-100 px-3 py-2.5">
                  <span className={cx("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", source.lastStatus === "failed" ? "bg-rose-50 text-rose-600" : source.lastStatus === "success" || source.lastStatus === "partial" ? "bg-emerald-50 text-emerald-600" : "bg-slate-100 text-slate-500")}>
                    {source.lastStatus === "failed" ? <AlertTriangle className="h-4 w-4" /> : source.lastStatus === "never" ? <Clock className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-800">{source.name}</p>
                    <p className="truncate text-[11px] text-slate-500">
                      {source.enabled ? "Enabled" : "Disabled"} · {source.lastRunAt ? `last run ${timeAgo(source.lastRunAt)}` : "never run"}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-bold text-slate-500">{source.lastRunStats?.created ?? 0} new</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Emails */}
          <section className="card p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Mail className="h-4 w-4 text-slate-400" /> Email delivery
              </h2>
              <Button variant="ghost" size="sm" iconRight={ArrowRight} onClick={() => onNavigate?.("emails")}>Logs</Button>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              {[
                { label: "Sent", value: stats.emails.sent || 0, tone: "text-emerald-600 bg-emerald-50" },
                { label: "Skipped", value: stats.emails.skipped || 0, tone: "text-slate-600 bg-slate-100" },
                { label: "Failed", value: stats.emails.failed || 0, tone: "text-rose-600 bg-rose-50" },
              ].map((item) => (
                <div key={item.label} className={cx("rounded-xl px-2 py-3", item.tone)}>
                  <p className="text-xl font-extrabold leading-none">{item.value}</p>
                  <p className="mt-1 text-[11px] font-semibold">{item.label}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
              “Skipped” means the app recorded an email but no provider (Resend) is configured. Configure <code className="rounded bg-slate-100 px-1">RESEND_API_KEY</code> to send real mail.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
