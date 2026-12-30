import { Link } from "react-router-dom";
import { Bookmark, BookmarkCheck, Building2, CheckCircle2, Clock, ExternalLink, Laptop, MapPin } from "lucide-react";
import { categoryMeta, cx, deadlineLabel, STATUS_LABELS, WORK_MODE_LABELS } from "../lib/format.js";
import { MatchPill } from "./ui.jsx";

const TONE_TEXT = {
  emerald: "text-emerald-600",
  amber: "text-amber-600",
  rose: "text-rose-600",
  slate: "text-slate-500",
};

export default function OpportunityCard({
  item,
  categories = [],
  onToggleSave,
  saving = false,
  showSaved = true,
  showReason = false,
  showTracked = true,
}) {
  const meta = categoryMeta(item.category, categories);
  const dl = deadlineLabel(item.deadline);
  const expired = item.status !== "active" || Boolean(item.deadline && new Date(item.deadline).getTime() < Date.now());
  const canSave = Boolean(onToggleSave) && showSaved;

  return (
    <article className="card group flex h-full flex-col p-5 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-slate-200/70">
      <div className="flex items-start justify-between gap-3">
        <span className="chip gap-1.5" style={{ backgroundColor: `${meta.color}16`, color: meta.color }}>
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.color }} />
          {meta.name}
        </span>
        <div className="flex items-center gap-0.5">
          {item.verificationStatus === "verified" ? (
            <span title="Verified listing" className="rounded-lg p-1.5 text-emerald-500">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          ) : null}
          {canSave ? (
            <button
              type="button"
              onClick={() => onToggleSave(item)}
              disabled={saving || expired}
              title={expired ? "Expired opportunities cannot be saved" : item.saved ? "Remove from saved" : "Save opportunity"}
              aria-label={item.saved ? "Remove from saved" : "Save opportunity"}
              className={cx(
                "rounded-lg p-1.5 transition",
                item.saved ? "text-brand-600 hover:bg-brand-50" : "text-slate-400 hover:bg-slate-100 hover:text-slate-700",
                (saving || expired) && "cursor-not-allowed opacity-40"
              )}
            >
              {item.saved ? <BookmarkCheck className="h-[18px] w-[18px]" /> : <Bookmark className="h-[18px] w-[18px]" />}
            </button>
          ) : null}
        </div>
      </div>

      <Link to={`/opportunities/${item.id}`} className="mt-3 block">
        <h3 className="line-clamp-2 text-base font-bold leading-snug text-slate-900 transition group-hover:text-brand-700">
          {item.title}
        </h3>
      </Link>
      <p className="mt-1.5 flex items-center gap-1.5 text-sm text-slate-600">
        <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        <span className="truncate">{item.organization || "Organization not specified"}</span>
      </p>

      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1">
          <MapPin className="h-3.5 w-3.5" />
          {item.location || "Location not specified"}
        </span>
        <span className="inline-flex items-center gap-1">
          <Laptop className="h-3.5 w-3.5" />
          {WORK_MODE_LABELS[item.workMode] || "Not specified"}
        </span>
      </div>

      {item.match ? (
        <div className="mt-3 flex items-center gap-2">
          <MatchPill score={item.match.score} />
          {item.match.matchingSkills?.length > 0 ? (
            <span className="truncate text-[11px] text-slate-500">
              {item.match.matchingSkills.slice(0, 2).join(", ")}
              {item.match.matchingSkills.length > 2 ? ` +${item.match.matchingSkills.length - 2}` : ""}
            </span>
          ) : null}
        </div>
      ) : null}

      {item.description ? (
        <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-slate-600">{item.description.replace(/\s+/g, " ")}</p>
      ) : null}

      {item.requiredSkills?.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {item.requiredSkills.slice(0, 4).map((skill) => (
            <span key={skill} className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              {skill}
            </span>
          ))}
          {item.requiredSkills.length > 4 ? (
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
              +{item.requiredSkills.length - 4}
            </span>
          ) : null}
        </div>
      ) : null}

      {showReason && item.match?.reasons?.[0] ? (
        <p className="mt-3 rounded-lg bg-brand-50/70 px-2.5 py-1.5 text-xs leading-relaxed text-brand-800">
          {item.match.reasons[0]}
        </p>
      ) : null}

      <div className="mt-auto pt-4">
        <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="min-w-0">
            {item.compensationText ? (
              <p className="truncate text-xs font-semibold text-slate-700" title={item.compensationText}>
                {item.compensationText}
              </p>
            ) : (
              <p className="text-xs text-slate-400">Compensation not listed</p>
            )}
            <p className={cx("mt-0.5 flex items-center gap-1 text-[11px] font-semibold", TONE_TEXT[dl.tone] || TONE_TEXT.slate)}>
              <Clock className="h-3 w-3" />
              {expired ? "Expired" : dl.text}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Link to={`/opportunities/${item.id}`} className="btn btn-secondary btn-sm">
              Details
            </Link>
            <a
              href={item.applyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cx("btn btn-primary btn-sm", expired && "pointer-events-none opacity-50")}
              title="Opens the official application page in a new tab"
            >
              Apply
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
        {showTracked && item.applicationStatus ? (
          <p className="mt-2 text-[11px] text-slate-500">
            Tracked as <span className="font-semibold text-slate-700">{STATUS_LABELS[item.applicationStatus] || item.applicationStatus}</span>
          </p>
        ) : null}
      </div>
    </article>
  );
}
