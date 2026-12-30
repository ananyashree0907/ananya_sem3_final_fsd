import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, Mail, MailX, RefreshCw, Send, SkipForward } from "lucide-react";
import api, { getErrorMessage } from "../../api/client.js";
import { useToast } from "../../context/ToastContext.jsx";
import { cx, formatDateTime, formatNumber } from "../../lib/format.js";
import { Badge, Button, EmptyState, PageLoader, Pagination, Select } from "../../components/ui.jsx";

const STATUSES = ["", "sent", "skipped", "failed", "none", "pending"];

function statusTone(status) {
  if (status === "sent") return "emerald";
  if (status === "failed") return "rose";
  if (status === "skipped") return "slate";
  if (status === "pending") return "amber";
  return "slate";
}

function StatusIcon({ status }) {
  if (status === "sent") return <Send className="h-3.5 w-3.5" />;
  if (status === "failed") return <MailX className="h-3.5 w-3.5" />;
  if (status === "skipped") return <SkipForward className="h-3.5 w-3.5" />;
  if (status === "pending") return <Clock className="h-3.5 w-3.5" />;
  return <Mail className="h-3.5 w-3.5" />;
}

export default function EmailsTab() {
  const { toast } = useToast();
  const [data, setData] = useState({ items: [], pagination: { page: 1, pages: 1, total: 0 } });
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setPage(1);
  }, [status]);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError("");
      const params = { page, limit: 20 };
      if (status) params.status = status;
      try {
        const { data: result } = await api.get("/admin/email-logs", { params });
        setData(result);
      } catch (err) {
        if (!silent) setError(getErrorMessage(err, "Could not load email logs."));
        else toast.error(getErrorMessage(err));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [page, status, toast]
  );

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Email logs</h2>
          <p className="text-xs text-slate-500">
            Every notification email the system attempted. <strong>Sent</strong> = delivered through Resend, <strong>Skipped</strong> = no provider configured (saved to the database only), <strong>Failed</strong> = provider error.
          </p>
        </div>
        <Button variant="secondary" icon={RefreshCw} onClick={() => load(true)}>Refresh</Button>
      </div>

      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="sm:w-56">
          <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by email status">
            <option value="">All statuses</option>
            {STATUSES.filter(Boolean).map((item) => (
              <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>
            ))}
          </Select>
        </div>
        <p className="text-xs text-slate-500">{formatNumber(data.pagination.total)} log entr{data.pagination.total === 1 ? "y" : "ies"}</p>
      </div>

      {loading ? (
        <PageLoader label="Loading email logs…" />
      ) : error ? (
        <EmptyState icon={MailX} title="Could not load email logs" description={error} action={<Button onClick={() => load()}>Try again</Button>} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={Mail}
          title={status ? "No emails with this status" : "No emails recorded yet"}
          description={
            status
              ? "Try another status filter."
              : "Emails are recorded when reminders fire, new strong matches are found, or password resets are requested. With no RESEND_API_KEY configured they appear as “skipped”."
          }
          action={status ? <Button variant="secondary" onClick={() => setStatus("")}>Show all</Button> : null}
        />
      ) : (
        <>
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px]">
                <thead className="border-b border-slate-100 bg-slate-50/70">
                  <tr>
                    <th className="table-th">When</th>
                    <th className="table-th">Recipient</th>
                    <th className="table-th">Subject</th>
                    <th className="table-th">Template</th>
                    <th className="table-th">Status</th>
                    <th className="table-th">Provider / error</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((log) => (
                    <tr key={log.id} className="align-top transition hover:bg-slate-50/60">
                      <td className="table-td whitespace-nowrap text-xs text-slate-500">{formatDateTime(log.createdAt)}</td>
                      <td className="table-td">
                        <p className="text-sm font-semibold text-slate-800">{log.to}</p>
                        {log.userId ? <p className="font-mono text-[10px] text-slate-400">{log.userId}</p> : null}
                      </td>
                      <td className="table-td max-w-[300px] text-sm text-slate-700">{log.subject}</td>
                      <td className="table-td">
                        <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">{log.template}</span>
                      </td>
                      <td className="table-td">
                        <Badge tone={statusTone(log.status)}>
                          <StatusIcon status={log.status} />
                          <span className="capitalize">{log.status}</span>
                        </Badge>
                      </td>
                      <td className="table-td max-w-[260px]">
                        {log.error ? (
                          <p className="break-words text-xs leading-relaxed text-rose-600">{log.error}</p>
                        ) : log.providerId ? (
                          <p className="break-all font-mono text-[11px] text-slate-500">{log.providerId}</p>
                        ) : log.status === "skipped" ? (
                          <p className="text-xs text-slate-400">No email provider configured</p>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <Pagination page={data.pagination.page} pages={data.pagination.pages} onChange={setPage} />
        </>
      )}

      <div className="flex items-start gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-500">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
        <p>
          Emails are only ever sent for notifications a user opted into (deadline reminders, new-match alerts, interview &amp; follow-up reminders, and password resets). Add <code className="rounded bg-slate-100 px-1">RESEND_API_KEY</code> and a verified sender address to deliver real email.
        </p>
      </div>
    </div>
  );
}
