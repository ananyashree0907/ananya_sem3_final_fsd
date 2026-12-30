import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, FileClock, Hourglass, Play, RefreshCw, XCircle } from "lucide-react";
import api, { getErrorMessage } from "../../api/client.js";
import { useToast } from "../../context/ToastContext.jsx";
import { cx, formatDateTime, formatNumber } from "../../lib/format.js";
import { Badge, Button, EmptyState, PageLoader, Pagination, Select } from "../../components/ui.jsx";

const STATUSES = ["", "running", "success", "partial", "failed"];

function statusTone(status) {
  if (status === "success") return "emerald";
  if (status === "partial") return "amber";
  if (status === "failed") return "rose";
  if (status === "running") return "brand";
  return "slate";
}

function StatusIcon({ status }) {
  if (status === "success") return <CheckCircle2 className="h-4 w-4 text-emerald-500" />;
  if (status === "partial") return <AlertTriangle className="h-4 w-4 text-amber-500" />;
  if (status === "failed") return <XCircle className="h-4 w-4 text-rose-500" />;
  if (status === "running") return <Hourglass className="h-4 w-4 text-brand-500" />;
  return <Clock className="h-4 w-4 text-slate-400" />;
}

function formatDuration(ms) {
  if (!ms && ms !== 0) return "—";
  if (ms < 1000) return `${ms} ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)} s`;
  return `${Math.floor(ms / 60000)}m ${Math.round((ms % 60000) / 1000)}s`;
}

export default function DiscoveryTab() {
  const { toast } = useToast();
  const [data, setData] = useState({ items: [], pagination: { page: 1, pages: 1, total: 0 } });
  const [sources, setSources] = useState([]);
  const [status, setStatus] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [runningAll, setRunningAll] = useState(false);

  useEffect(() => {
    api
      .get("/admin/sources")
      .then(({ data: result }) => setSources(result.items || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setPage(1);
  }, [status, sourceId]);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError("");
      const params = { page, limit: 15 };
      if (status) params.status = status;
      if (sourceId) params.sourceId = sourceId;
      try {
        const { data: result } = await api.get("/admin/discovery-logs", { params });
        setData(result);
      } catch (err) {
        if (!silent) setError(getErrorMessage(err, "Could not load discovery logs."));
        else toast.error(getErrorMessage(err));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [page, status, sourceId, toast]
  );

  useEffect(() => {
    load();
  }, [load]);

  const runAll = async () => {
    setRunningAll(true);
    try {
      const { data: result } = await api.post("/admin/discovery/run");
      const created = (result.logs || []).reduce((sum, log) => sum + (log.created || 0), 0);
      const failed = (result.logs || []).filter((log) => log.status === "failed").length;
      toast[failed ? "info" : "success"](`Ran ${result.logs?.length || 0} source(s): ${created} new opportunit${created === 1 ? "y" : "ies"}${failed ? `, ${failed} failed` : ""}.`);
      setPage(1);
      await load(true);
    } catch (err) {
      toast.error(getErrorMessage(err, "Discovery run failed."));
    } finally {
      setRunningAll(false);
    }
  };

  const clearFilters = () => {
    setStatus("");
    setSourceId("");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Discovery logs</h2>
          <p className="text-xs text-slate-500">Every scheduled and manual discovery run, with fetched, created, updated, skipped, flagged and expired counts.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon={RefreshCw} onClick={() => load(true)}>Refresh</Button>
          <Button icon={Play} loading={runningAll} onClick={runAll}>Run all enabled</Button>
        </div>
      </div>

      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="grid flex-1 gap-2 sm:grid-cols-2">
          <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option value="">Any status</option>
            {STATUSES.filter(Boolean).map((item) => (
              <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>
            ))}
          </Select>
          <Select value={sourceId} onChange={(event) => setSourceId(event.target.value)} aria-label="Filter by source">
            <option value="">All sources</option>
            {sources.map((source) => (
              <option key={source.id} value={source.id}>{source.name}</option>
            ))}
          </Select>
        </div>
        {status || sourceId ? (
          <Button variant="ghost" size="sm" onClick={clearFilters}>Clear filters</Button>
        ) : null}
        <p className="shrink-0 text-xs text-slate-500">{formatNumber(data.pagination.total)} run{data.pagination.total === 1 ? "" : "s"}</p>
      </div>

      {loading ? (
        <PageLoader label="Loading discovery logs…" />
      ) : error ? (
        <EmptyState icon={FileClock} title="Could not load discovery logs" description={error} action={<Button onClick={() => load()}>Try again</Button>} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={FileClock}
          title="No discovery runs logged"
          description={status || sourceId ? "Try clearing the filters." : "Run discovery from here or the Sources tab to fetch opportunities and populate the logs."}
          action={status || sourceId ? <Button variant="secondary" onClick={clearFilters}>Clear filters</Button> : null}
        />
      ) : (
        <>
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1040px]">
                <thead className="border-b border-slate-100 bg-slate-50/70">
                  <tr>
                    <th className="table-th">Run</th>
                    <th className="table-th">Source</th>
                    <th className="table-th">Status</th>
                    <th className="table-th">Fetched</th>
                    <th className="table-th">Created</th>
                    <th className="table-th">Updated</th>
                    <th className="table-th">Skipped</th>
                    <th className="table-th">Flagged</th>
                    <th className="table-th">Expired</th>
                    <th className="table-th">Duration</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((log) => (
                    <tr key={log.id} className="align-top transition hover:bg-slate-50/60">
                      <td className="table-td whitespace-nowrap">
                        <p className="text-xs font-semibold text-slate-800">{formatDateTime(log.startedAt)}</p>
                        <p className="text-[11px] text-slate-400 capitalize">triggered by {log.triggeredBy}</p>
                      </td>
                      <td className="table-td">
                        <p className="font-semibold text-slate-900">{log.sourceName || "Unknown / deleted source"}</p>
                        <p className="text-[11px] uppercase tracking-wider text-slate-400">
                          {log.sourceType || "—"}{log.adapter ? ` · ${log.adapter}` : ""}
                        </p>
                      </td>
                      <td className="table-td">
                        <Badge tone={statusTone(log.status)}>
                          <StatusIcon status={log.status} />
                          <span className="capitalize">{log.status}</span>
                        </Badge>
                        {log.errors?.length ? (
                          <details className="mt-1.5 max-w-[240px]">
                            <summary className="cursor-pointer text-[11px] font-semibold text-rose-600">
                              {log.errors.length} error{log.errors.length === 1 ? "" : "s"}
                            </summary>
                            <ul className="mt-1 space-y-1 text-[11px] leading-relaxed text-rose-700">
                              {log.errors.slice(0, 5).map((message, index) => (
                                <li key={index} className="break-words">• {message}</li>
                              ))}
                              {log.errors.length > 5 ? <li>• +{log.errors.length - 5} more</li> : null}
                            </ul>
                          </details>
                        ) : null}
                      </td>
                      {[log.fetched, log.created, log.updated, log.skipped, log.flagged, log.expired].map((value, index) => (
                        <td key={index} className={cx("table-td text-sm font-bold", index === 1 && value > 0 ? "text-emerald-600" : index === 4 && value > 0 ? "text-amber-600" : "text-slate-700")}>
                          {value ?? 0}
                        </td>
                      ))}
                      <td className="table-td whitespace-nowrap text-xs text-slate-500">{formatDuration(log.durationMs)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <Pagination page={data.pagination.page} pages={data.pagination.pages} onChange={setPage} />
        </>
      )}
    </div>
  );
}
