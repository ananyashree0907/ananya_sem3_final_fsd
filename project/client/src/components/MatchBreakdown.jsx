import { CheckCircle2, CircleAlert, Info, Sparkles, XCircle } from "lucide-react";
import { ScoreRing } from "./ui.jsx";

const BREAKDOWN_LABELS = {
  skills: { label: "Skills", max: 40 },
  category: { label: "Category", max: 20 },
  location: { label: "Location & mode", max: 15 },
  experience: { label: "Experience level", max: 10 },
  compensation: { label: "Compensation", max: 8 },
  urgency: { label: "Deadline urgency", max: 7 },
};

/**
 * Explainable match panel: score, component bars, reasons, matching and
 * missing skills, and the "no guaranteed eligibility" disclaimer.
 */
export default function MatchBreakdown({ match, aiExplanation = null, loadingAi = false, onExplain, compact = false }) {
  if (!match) return null;
  const score = match.score ?? 0;
  const tone = score >= 75 ? "emerald" : score >= 50 ? "brand" : score >= 30 ? "amber" : "slate";
  const headline =
    score >= 75 ? "Excellent match" : score >= 60 ? "Strong match" : score >= 40 ? "Moderate match" : "Stretch match";

  const reasons = aiExplanation?.reasons?.length ? aiExplanation.reasons : match.reasons || [];

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center gap-4 border-b border-slate-100 bg-gradient-to-r from-brand-50/80 via-white to-white px-5 py-4">
        <ScoreRing score={score} size={68} stroke={6} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-brand-600">
            <Sparkles className="h-3.5 w-3.5" /> AI-style match score
          </p>
          <h3 className="mt-0.5 text-lg font-extrabold text-slate-900">{headline}</h3>
          <p className="text-xs text-slate-500">
            Based on your skills, category, location, experience and compensation preferences.
          </p>
        </div>
        {onExplain ? (
          <button type="button" onClick={onExplain} disabled={loadingAi} className="btn btn-secondary btn-sm shrink-0">
            {loadingAi ? "Explaining…" : aiExplanation?.source === "ai" ? "Refresh AI note" : "Explain with AI"}
          </button>
        ) : null}
      </div>

      <div className="space-y-5 px-5 py-5">
        {aiExplanation?.summary ? (
          <div className="rounded-xl border border-violet-100 bg-violet-50/60 px-4 py-3 text-sm leading-relaxed text-violet-900">
            <p className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-violet-600">
              <Sparkles className="h-3.5 w-3.5" /> {aiExplanation.source === "ai" ? "AI explanation" : "Summary"}
            </p>
            {aiExplanation.summary}
          </div>
        ) : null}

        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Why this matches you</p>
          {reasons.length > 0 ? (
            <ul className="space-y-2">
              {reasons.map((reason, index) => (
                <li key={`${index}-${reason}`} className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-700">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                  <span>{reason}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">Add skills and preferences to get detailed reasons.</p>
          )}
        </div>

        {match.matchingSkills?.length > 0 || match.missingSkills?.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" /> Your matching skills
              </p>
              {match.matchingSkills?.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {match.matchingSkills.map((skill) => (
                    <span key={skill} className="rounded-lg bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">
                      {skill}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">No required skills matched yet.</p>
              )}
            </div>
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-700">
                <XCircle className="h-3.5 w-3.5" /> Skills to build
              </p>
              {match.missingSkills?.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {match.missingSkills.map((skill) => (
                    <span key={skill} className="rounded-lg bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800">
                      {skill}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">You cover every listed required skill.</p>
              )}
            </div>
          </div>
        ) : null}

        {!compact && match.breakdown ? (
          <div>
            <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">Score breakdown</p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {Object.entries(BREAKDOWN_LABELS).map(([key, meta]) => {
                const value = Number(match.breakdown[key]) || 0;
                const pct = Math.round((value / meta.max) * 100);
                return (
                  <div key={key}>
                    <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-600">
                      <span>{meta.label}</span>
                      <span className="text-slate-400">
                        {value}/{meta.max}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className="flex items-start gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span>{match.eligibilityNote || "Automated match based on your profile — always verify eligibility on the official page."}</span>
        </div>
      </div>
    </div>
  );
}

export { CircleAlert };
