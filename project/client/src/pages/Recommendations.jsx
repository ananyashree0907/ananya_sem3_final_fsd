import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BrainCircuit, CheckCircle2, Info, Sparkles, Target, TrendingUp } from "lucide-react";
import api, { getErrorMessage } from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import { cx } from "../lib/format.js";
import OpportunityCard from "../components/OpportunityCard.jsx";
import { Button, EmptyState, PageLoader, Pagination, SectionHeading } from "../components/ui.jsx";

const TIERS = [
  { value: 0, label: "All matches", hint: "Every live opportunity ranked" },
  { value: 60, label: "Strong matches", hint: "60% and above" },
  { value: 75, label: "Excellent matches", hint: "75% and above" },
];

const WEIGHTS = [
  { label: "Skills overlap", points: 40, color: "bg-brand-500" },
  { label: "Preferred category", points: 20, color: "bg-sky-500" },
  { label: "Location & work mode", points: 15, color: "bg-teal-500" },
  { label: "Experience fit", points: 10, color: "bg-violet-500" },
  { label: "Compensation", points: 8, color: "bg-amber-500" },
  { label: "Deadline urgency", points: 7, color: "bg-rose-500" },
];

export default function RecommendationsPage() {
  const { toast } = useToast();
  const [minScore, setMinScore] = useState(0);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingId, setSavingId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [recRes, catRes] = await Promise.all([
        api.get("/recommendations", { params: { page, limit: 12, minScore } }),
        api.get("/categories"),
      ]);
      setData(recRes.data);
      setCategories(catRes.data.items || []);
    } catch (err) {
      setError(getErrorMessage(err, "Could not load recommendations."));
    } finally {
      setLoading(false);
    }
  }, [page, minScore]);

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
      setData((current) => ({
        ...current,
        items: current.items.map((entry) => (entry.id === item.id ? { ...entry, saved: !item.saved } : entry)),
      }));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeading
        title="AI Recommendations"
        description="Opportunities ranked for your profile with an explainable score — you can see exactly which skills match, what's missing and why each item scored the way it did."
        action={
          <Link to="/discover" className="btn btn-secondary btn-md">
            Browse all <ArrowRight className="h-4 w-4" />
          </Link>
        }
      />

      {data && !data.profileReady ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5">
          <div className="flex items-start gap-2.5 text-sm text-amber-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>Your profile is still light.</strong> Add skills and preferred categories in Profile &amp; Settings to make these scores and reasons much more accurate.
            </span>
          </div>
          <Link to="/settings" className="btn btn-secondary btn-sm shrink-0">Update profile</Link>
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="order-2 space-y-5 xl:order-1">
          {/* Tier tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5">
              {TIERS.map((tier) => (
                <button
                  key={tier.value}
                  type="button"
                  onClick={() => {
                    setMinScore(tier.value);
                    setPage(1);
                  }}
                  title={tier.hint}
                  className={cx(
                    "rounded-xl px-3.5 py-2 text-sm font-semibold transition",
                    minScore === tier.value ? "bg-brand-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"
                  )}
                >
                  {tier.label}
                </button>
              ))}
            </div>
            {data ? (
              <p className="text-xs text-slate-500">
                <strong className="font-bold text-slate-800">{data.totalMatches}</strong> strong match{data.totalMatches === 1 ? "" : "es"} across all live opportunities
              </p>
            ) : null}
          </div>

          {loading ? (
            <PageLoader label="Ranking opportunities for you…" />
          ) : error ? (
            <EmptyState icon={BrainCircuit} title="Could not load recommendations" description={error} action={<Button onClick={load}>Try again</Button>} />
          ) : data?.items?.length ? (
            <>
              <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                {data.items.map((item) => (
                  <OpportunityCard
                    key={item.id}
                    item={item}
                    categories={categories}
                    onToggleSave={toggleSave}
                    saving={savingId === item.id}
                    showReason
                  />
                ))}
              </div>
              <Pagination page={data.pagination.page} pages={data.pagination.pages} onChange={(next) => { setPage(next); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
            </>
          ) : (
            <EmptyState
              icon={Sparkles}
              title="No matches in this tier yet"
              description={
                minScore > 0
                  ? "Try lowering the minimum score or adding more skills and preferred categories to your profile."
                  : "There are no live opportunities to rank right now. Check back soon or run discovery from the admin dashboard."
              }
              action={
                minScore > 0 ? (
                  <Button variant="secondary" onClick={() => { setMinScore(0); setPage(1); }}>Show all matches</Button>
                ) : (
                  <Link to="/settings" className="btn btn-primary btn-md">Update profile</Link>
                )
              }
            />
          )}
        </div>

        {/* Explainer sidebar */}
        <aside className="order-1 space-y-4 xl:order-2">
          <div className="card p-5">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-600">
              <Target className="h-3.5 w-3.5" /> How scoring works
            </p>
            <h2 className="mt-1 text-base font-bold text-slate-900">A transparent 100-point score</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              No black box. Every listing is scored against your profile using six weighted signals:
            </p>
            <ul className="mt-4 space-y-2.5">
              {WEIGHTS.map((weight) => (
                <li key={weight.label}>
                  <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                    <span>{weight.label}</span>
                    <span className="text-slate-400">{weight.points} pts</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className={cx("h-full rounded-full", weight.color)} style={{ width: `${weight.points}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="card p-5">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> No invented details
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Match reasons are generated only from your profile and the listing&apos;s own fields. If an optional AI explanation is enabled, it is grounded in the same data and never adds requirements that aren&apos;t listed.
            </p>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-brand-600 to-violet-700 p-5 text-white">
            <TrendingUp className="h-5 w-5 text-brand-200" />
            <p className="mt-2 text-sm font-bold">Want better matches?</p>
            <p className="mt-1 text-xs leading-relaxed text-brand-100">
              List the tools and languages you actually use, pick the categories you care about, and set your preferred location and work mode.
            </p>
            <Link to="/settings" className="btn btn-sm mt-4 w-full bg-white text-brand-700 hover:bg-brand-50">
              Tune my profile
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
