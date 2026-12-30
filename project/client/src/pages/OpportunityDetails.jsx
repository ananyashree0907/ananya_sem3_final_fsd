import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  ExternalLink,
  GraduationCap,
  Laptop,
  MapPin,
  Share2,
  Sparkles,
  Wallet,
} from "lucide-react";
import api, { getErrorMessage } from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import {
  categoryMeta,
  COMPENSATION_TYPE_LABELS,
  cx,
  deadlineLabel,
  EXPERIENCE_LABELS,
  formatDate,
  formatDateTime,
  STATUS_LABELS,
  STATUS_STYLES,
  WORK_MODE_LABELS,
} from "../lib/format.js";
import ApplicationModal from "../components/ApplicationModal.jsx";
import MatchBreakdown from "../components/MatchBreakdown.jsx";
import OpportunityCard from "../components/OpportunityCard.jsx";
import { Badge, Button, EmptyState, PageLoader } from "../components/ui.jsx";

const FLAG_LABELS = {
  missing_organization: "Organization not listed",
  missing_deadline: "No deadline listed",
  possible_duplicate: "Possible duplicate listing",
  broken_link: "Apply link could not be verified",
  flagged_by_admin: "Flagged for review by an admin",
};

export default function OpportunityDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [appModal, setAppModal] = useState(false);
  const [ai, setAi] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [relatedSaving, setRelatedSaving] = useState(null);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError("");
      try {
        const [oppRes, catRes] = await Promise.all([api.get(`/opportunities/${id}`), api.get("/categories")]);
        setData(oppRes.data);
        setCategories(catRes.data.items || []);
      } catch (err) {
        setError(getErrorMessage(err, "This opportunity could not be found."));
      } finally {
        setLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    setAi(null);
    load();
  }, [load]);

  const toggleSave = async () => {
    if (!data?.opportunity) return;
    const opp = data.opportunity;
    setSaving(true);
    try {
      if (opp.saved) {
        await api.delete(`/saved/${opp.id}`);
        setData((current) => ({ ...current, opportunity: { ...current.opportunity, saved: false }, saved: null }));
        toast.info("Removed from saved opportunities. Pending deadline reminders were cancelled.");
      } else {
        const { data: result } = await api.post("/saved", { opportunityId: opp.id });
        setData((current) => ({
          ...current,
          opportunity: { ...current.opportunity, saved: true },
          saved: result.saved ? { ...result.saved, opportunity: undefined } : current.saved,
        }));
        toast.success(
          result.remindersCreated > 0
            ? `Saved! ${result.remindersCreated} deadline reminder${result.remindersCreated > 1 ? "s" : ""} scheduled.`
            : "Saved to your list."
        );
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const explain = async () => {
    setAiLoading(true);
    try {
      const { data: result } = await api.post("/recommendations/explain", { opportunityId: id });
      setAi(result);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not generate an explanation right now."));
    } finally {
      setAiLoading(false);
    }
  };

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: data.opportunity.title, url });
      } else {
        await navigator.clipboard.writeText(url);
        toast.success("Link copied to clipboard.");
      }
    } catch {
      // user cancelled share — no action needed
    }
  };

  const toggleRelatedSave = async (item) => {
    setRelatedSaving(item.id);
    try {
      if (item.saved) {
        await api.delete(`/saved/${item.id}`);
      } else {
        await api.post("/saved", { opportunityId: item.id });
      }
      setData((current) => ({
        ...current,
        related: current.related.map((entry) => (entry.id === item.id ? { ...entry, saved: !item.saved } : entry)),
      }));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setRelatedSaving(null);
    }
  };

  if (loading) return <PageLoader label="Loading opportunity…" />;
  if (error || !data?.opportunity) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="Opportunity not available"
        description={error || "It may have been removed or the link is incorrect."}
        action={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => load()}>Try again</Button>
            <Button onClick={() => navigate("/discover")}>Back to Discover</Button>
          </div>
        }
      />
    );
  }

  const { opportunity: opp, application, related = [] } = data;
  const meta = categoryMeta(opp.category, categories);
  const dl = deadlineLabel(opp.deadline);
  const expired = opp.status !== "active" || opp.status === "expired" || Boolean(opp.deadline && new Date(opp.deadline).getTime() < Date.now());
  const match = opp.match;
  const matchingSet = new Set((match?.matchingSkills || []).map((skill) => skill.toLowerCase()));
  const requiredSkills = opp.requiredSkills || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/discover" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 transition hover:text-brand-700">
          <ArrowLeft className="h-4 w-4" /> Back to Discover
        </Link>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" icon={Share2} onClick={share}>Share</Button>
        </div>
      </div>

      {expired ? (
        <div className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-100 px-4 py-3 text-sm text-slate-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          <span>This opportunity is <strong>no longer accepting applications</strong> (expired or inactive). Details are shown for reference only.</span>
        </div>
      ) : null}

      {opp.verificationStatus === "flagged" || (opp.flagReasons || []).length > 0 ? (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">Some details for this listing need verification</p>
            <p className="mt-0.5 text-xs leading-relaxed text-amber-800">
              {(opp.flagReasons || []).map((flag) => FLAG_LABELS[flag] || flag).join(" · ") || "Flagged for review."} — always confirm on the official page before applying.
            </p>
          </div>
        </div>
      ) : null}

      {/* Header card */}
      <section className="card relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-1.5" style={{ backgroundColor: meta.color }} />
        <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[1fr_auto]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="chip gap-1.5" style={{ backgroundColor: `${meta.color}16`, color: meta.color }}>
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.color }} />
                {meta.name}
              </span>
              {opp.verificationStatus === "verified" ? (
                <Badge tone="emerald"><CheckCircle2 className="h-3 w-3" /> Verified listing</Badge>
              ) : opp.verificationStatus === "flagged" ? (
                <Badge tone="amber"><AlertTriangle className="h-3 w-3" /> Needs review</Badge>
              ) : (
                <Badge tone="slate">Unverified source</Badge>
              )}
              {opp.sourceName ? <Badge tone="slate">via {opp.sourceName}</Badge> : null}
            </div>

            <h1 className="mt-4 text-2xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-3xl">{opp.title}</h1>
            <p className="mt-2 flex items-center gap-2 text-base font-semibold text-slate-700">
              <Building2 className="h-4 w-4 text-slate-400" />
              {opp.organization || "Organization not specified"}
            </p>

            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3.5 py-2.5">
                <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Location</p>
                  <p className="truncate text-sm font-semibold text-slate-800">{opp.location || "Not specified"}</p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3.5 py-2.5">
                <Laptop className="h-4 w-4 shrink-0 text-slate-400" />
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Work mode</p>
                  <p className="truncate text-sm font-semibold text-slate-800">{WORK_MODE_LABELS[opp.workMode] || "Not specified"}</p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3.5 py-2.5">
                <GraduationCap className="h-4 w-4 shrink-0 text-slate-400" />
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Experience</p>
                  <p className="truncate text-sm font-semibold text-slate-800">{EXPERIENCE_LABELS[opp.experienceLevel] || "Any experience"}</p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3.5 py-2.5">
                <Wallet className="h-4 w-4 shrink-0 text-slate-400" />
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{COMPENSATION_TYPE_LABELS[opp.compensationType] || "Compensation"}</p>
                  <p className="truncate text-sm font-semibold text-slate-800" title={opp.compensationText}>{opp.compensationText || "Not listed"}</p>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
              <span className={cx("inline-flex items-center gap-1.5 font-semibold", dl.tone === "rose" ? "text-rose-600" : dl.tone === "amber" ? "text-amber-600" : dl.tone === "emerald" ? "text-emerald-600" : "text-slate-500")}>
                <Clock className="h-4 w-4" />
                {opp.deadline ? `Deadline: ${formatDateTime(opp.deadline)}` : "No deadline listed"}
                {!expired && opp.deadline ? <span className="text-slate-400">·</span> : null}
                {!expired && opp.deadline ? dl.text : null}
              </span>
              {opp.applicationOpensAt ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  <CalendarClock className="h-3.5 w-3.5" /> Applications open {formatDate(opp.applicationOpensAt)}
                </span>
              ) : null}
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col gap-2.5 lg:w-60">
            <a
              href={opp.applyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cx("btn btn-primary btn-lg w-full", expired && "pointer-events-none opacity-50")}
            >
              {expired ? "Applications closed" : "Apply on official site"} <ExternalLink className="h-4 w-4" />
            </a>
            {!expired ? (
              <button
                type="button"
                onClick={toggleSave}
                disabled={saving}
                className={cx("btn btn-md w-full", opp.saved ? "border border-brand-200 bg-brand-50 text-brand-700 hover:bg-brand-100" : "btn-secondary")}
              >
                {opp.saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                {opp.saved ? "Saved — remove" : "Save opportunity"}
              </button>
            ) : null}
            <Button
              variant={opp.saved ? "secondary" : "secondary"}
              icon={ClipboardList}
              onClick={() => setAppModal(true)}
              className="w-full"
            >
              {application ? "Edit tracked application" : "Track application"}
            </Button>
            {application ? (
              <p className="text-center text-xs text-slate-500">
                Current stage: <span className={cx("chip ml-1", STATUS_STYLES[application.status])}>{STATUS_LABELS[application.status] || application.status}</span>
              </p>
            ) : null}
            {opp.saved ? (
              <p className="rounded-xl bg-emerald-50 px-3 py-2 text-center text-[11px] font-medium leading-relaxed text-emerald-700">
                <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
                Deadline reminders are scheduled according to your settings.
              </p>
            ) : null}
            <p className="text-center text-[11px] leading-relaxed text-slate-400">
              OpporTrack opens the official page — it never submits applications for you.
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        {/* Left column */}
        <div className="space-y-6">
          <section className="card p-5 sm:p-6">
            <h2 className="text-lg font-bold text-slate-900">About this opportunity</h2>
            <div className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
              {opp.description || "No description was provided by the source. Check the official listing for full details."}
            </div>
          </section>

          {opp.eligibility ? (
            <section className="card p-5 sm:p-6">
              <h2 className="text-lg font-bold text-slate-900">Eligibility</h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">{opp.eligibility}</p>
              <p className="mt-4 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-800">
                Eligibility details are taken from the listing and may be incomplete or change. Always confirm on the official page before spending time on an application.
              </p>
            </section>
          ) : null}

          <section className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900">Skills mentioned</h2>
              {match ? (
                <p className="text-xs text-slate-500">
                  <Sparkles className="mr-1 inline h-3.5 w-3.5 text-brand-500" />
                  {match.matchingSkills?.length || 0} matched · {match.missingSkills?.length || 0} to build
                </p>
              ) : null}
            </div>
            {requiredSkills.length > 0 ? (
              <>
                <div className="mt-4 flex flex-wrap gap-2">
                  {requiredSkills.map((skill) => {
                    const isMatch = matchingSet.has(skill.toLowerCase());
                    return (
                      <span
                        key={skill}
                        className={cx(
                          "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold",
                          isMatch ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15" : "bg-slate-100 text-slate-600"
                        )}
                      >
                        {isMatch ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
                        {skill}
                      </span>
                    );
                  })}
                </div>
                <p className="mt-3 text-xs text-slate-500">
                  Green skills are on your profile. Grey skills were extracted from the listing but aren&apos;t on your profile yet.
                </p>
              </>
            ) : (
              <p className="mt-2 text-sm text-slate-500">No specific skills were listed for this opportunity.</p>
            )}
          </section>

          {related.length > 0 ? (
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">Similar opportunities</h2>
                <Link to={`/discover?category=${opp.category}`} className="text-xs font-semibold text-brand-600 hover:underline">View category</Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {related.map((item) => (
                  <OpportunityCard
                    key={item.id}
                    item={item}
                    categories={categories}
                    onToggleSave={toggleRelatedSave}
                    saving={relatedSaving === item.id}
                  />
                ))}
              </div>
            </section>
          ) : null}
        </div>

        {/* Right column */}
        <div className="space-y-6">
          <div className="lg:sticky lg:top-24 lg:space-y-6">
            <MatchBreakdown match={match} aiExplanation={ai} loadingAi={aiLoading} onExplain={explain} />
            <section className="card p-5 text-xs leading-relaxed text-slate-500">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Listing provenance</p>
              <dl className="space-y-1.5">
                <div className="flex justify-between gap-3"><dt>Source</dt><dd className="text-right font-medium text-slate-700">{opp.sourceName || "Unknown"}</dd></div>
                <div className="flex justify-between gap-3"><dt>First discovered</dt><dd className="text-right font-medium text-slate-700">{formatDate(opp.discoveredAt)}</dd></div>
                <div className="flex justify-between gap-3"><dt>Last seen</dt><dd className="text-right font-medium text-slate-700">{formatDate(opp.lastSeenAt || opp.discoveredAt)}</dd></div>
                <div className="flex justify-between gap-3"><dt>Verification</dt><dd className="text-right font-medium capitalize text-slate-700">{opp.verificationStatus}</dd></div>
              </dl>
              <p className="mt-3 border-t border-slate-100 pt-3">
                Listings are collected automatically from public sources and curated feeds. Details such as stipends, deadlines and eligibility should always be verified on the official page.
              </p>
            </section>
          </div>
        </div>
      </div>

      <ApplicationModal
        open={appModal}
        opportunity={application ? null : opp}
        application={application || null}
        onClose={() => setAppModal(false)}
        onSaved={() => load(true)}
      />
    </div>
  );
}
