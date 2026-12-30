import { useCallback, useEffect, useState } from "react";
import { RefreshCw, ShieldCheck, UserRound } from "lucide-react";
import api, { getErrorMessage } from "../../api/client.js";
import { useToast } from "../../context/ToastContext.jsx";
import { formatDateTime, initials, timeAgo } from "../../lib/format.js";
import { Button, EmptyState, PageLoader, Pagination } from "../../components/ui.jsx";

const ACTION_LABELS = {
  "user.update": "Updated user",
  "source.create": "Created source",
  "source.update": "Updated source",
  "source.delete": "Deleted source",
  "source.run": "Ran source",
  "discovery.run_all": "Ran discovery on all sources",
  "opportunity.update": "Updated opportunity",
  "opportunity.delete": "Deleted opportunity",
  "category.create": "Created category",
  "category.update": "Updated category",
  "category.delete": "Deleted category",
};

const ACTION_TONES = {
  "user.update": "bg-sky-50 text-sky-700",
  "source.create": "bg-emerald-50 text-emerald-700",
  "source.update": "bg-emerald-50 text-emerald-700",
  "source.delete": "bg-rose-50 text-rose-700",
  "source.run": "bg-brand-50 text-brand-700",
  "discovery.run_all": "bg-brand-50 text-brand-700",
  "opportunity.update": "bg-amber-50 text-amber-800",
  "opportunity.delete": "bg-rose-50 text-rose-700",
  "category.create": "bg-violet-50 text-violet-700",
  "category.update": "bg-violet-50 text-violet-700",
  "category.delete": "bg-rose-50 text-rose-700",
};

function summarizeDetails(details) {
  if (!details || typeof details !== "object") return "";
  const entries = Object.entries(details)
    .filter(([, value]) => value !== undefined && value !== null && value !== "" && typeof value !== "object")
    .slice(0, 4);
  if (entries.length === 0) {
    const nested = Object.entries(details)
      .filter(([, value]) => value && typeof value === "object" && !Array.isArray(value))
      .slice(0, 2)
      .map(([key, value]) => `${key}: ${Object.entries(value).filter(([, entry]) => typeof entry !== "object").map(([k, entry]) => `${k}=${entry}`).join(", ")}`);
    return nested.join(" · ");
  }
  return entries.map(([key, value]) => `${key}: ${String(value)}`).join(" · ").slice(0, 180);
}

export default function AuditTab() {
  const { toast } = useToast();
  const [data, setData] = useState({ items: [], pagination: { page: 1, pages: 1, total: 0 } });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError("");
      try {
        const { data: result } = await api.get("/admin/logs", { params: { page, limit: 20 } });
        setData(result);
      } catch (err) {
        if (!silent) setError(getErrorMessage(err, "Could not load admin activity."));
        else toast.error(getErrorMessage(err));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [page, toast]
  );

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Admin activity log</h2>
          <p className="text-xs text-slate-500">An append-only audit trail of every administrative change: user roles, sources, discovery runs, listings and categories.</p>
        </div>
        <Button variant="secondary" icon={RefreshCw} onClick={() => load(true)}>Refresh</Button>
      </div>

      {loading ? (
        <PageLoader label="Loading admin activity…" />
      ) : error ? (
        <EmptyState icon={ShieldCheck} title="Could not load admin activity" description={error} action={<Button onClick={() => load()}>Try again</Button>} />
      ) : data.items.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="No admin activity yet" description="Changes made from the Admin Dashboard will appear here with the admin, action, target and details." />
      ) : (
        <>
          <div className="card overflow-hidden">
            <ul className="divide-y divide-slate-100">
              {data.items.map((log) => {
                const tone = ACTION_TONES[log.action] || "bg-slate-100 text-slate-600";
                const detail = summarizeDetails(log.details);
                return (
                  <li key={log.id} className="flex items-start gap-3.5 px-4 py-4 transition hover:bg-slate-50/60 sm:px-5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-slate-700 to-slate-900 text-[11px] font-bold text-white">
                      {log.admin ? initials(log.admin.name, log.admin.email) : <UserRound className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-slate-900">{log.admin?.name || log.admin?.email || "Unknown admin"}</p>
                        <span className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold ${tone}`}>{ACTION_LABELS[log.action] || log.action}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {log.admin?.email ? <span className="font-medium">{log.admin.email}</span> : null}
                        {log.targetType ? <> · target: <span className="font-semibold text-slate-600">{log.targetType}</span>{log.targetId ? <span className="font-mono text-[10px] text-slate-400"> {log.targetId}</span> : null}</> : null}
                      </p>
                      {detail ? (
                        <p className="mt-1.5 break-words rounded-lg bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] leading-relaxed text-slate-600">{detail}</p>
                      ) : null}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[11px] font-semibold text-slate-600">{timeAgo(log.createdAt)}</p>
                      <p className="text-[10px] text-slate-400">{formatDateTime(log.createdAt)}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
          <Pagination page={data.pagination.page} pages={data.pagination.pages} onChange={setPage} />
        </>
      )}
    </div>
  );
}
