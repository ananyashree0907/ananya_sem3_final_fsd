import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Flag, Radar, RotateCcw, Search, ShieldCheck, Trash2 } from "lucide-react";
import api, { getErrorMessage } from "../../api/client.js";
import { useToast } from "../../context/ToastContext.jsx";
import { categoryMeta, CATEGORY_FALLBACK, cx, formatDate, STATUS_LABELS } from "../../lib/format.js";
import { Badge, Button, ConfirmDialog, EmptyState, Input, Pagination, PageLoader, Select } from "../../components/ui.jsx";

const FLAG_LABELS = {
  missing_organization: "No organization",
  missing_deadline: "No deadline",
  possible_duplicate: "Possible duplicate",
  broken_link: "Broken link",
  flagged_by_admin: "Flagged by admin",
};

const OPP_STATUSES = ["active", "expired", "archived", "removed"];

export default function OpportunitiesTab() {
  const { toast } = useToast();
  const [data, setData] = useState({ items: [], pagination: { page: 1, pages: 1, total: 0 } });
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [flagged, setFlagged] = useState(false);
  const [duplicates, setDuplicates] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQ(q), 300);
    return () => window.clearTimeout(timer);
  }, [q]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQ, status, category, flagged, duplicates]);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError("");
      const params = { page, limit: 15 };
      if (debouncedQ.trim()) params.q = debouncedQ.trim();
      if (status) params.status = status;
      if (category) params.category = category;
      if (flagged) params.flagged = "true";
      if (duplicates) params.duplicates = "true";
      try {
        const { data: result } = await api.get("/admin/opportunities", { params });
        setData(result);
      } catch (err) {
        if (!silent) setError(getErrorMessage(err, "Could not load opportunities."));
        else toast.error(getErrorMessage(err));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [page, debouncedQ, status, category, flagged, duplicates, toast]
  );

  useEffect(() => {
    load();
  }, [load]);

  const patch = async (item, payload, successMessage) => {
    setBusyId(item.id);
    try {
      await api.patch(`/admin/opportunities/${item.id}`, payload);
      toast.success(successMessage);
      await load(true);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const remove = async () => {
    if (!removing) return;
    setDeleting(true);
    try {
      await api.delete(`/admin/opportunities/${removing.id}`);
      toast.success("Opportunity deleted along with related saved entries and reminders.");
      setRemoving(null);
      if (data.items.length === 1 && page > 1) setPage((current) => current - 1);
      else await load(true);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const clearFilters = () => {
    setQ("");
    setStatus("");
    setCategory("");
    setFlagged(false);
    setDuplicates(false);
  };

  const anyFilter = Boolean(q || status || category || flagged || duplicates);

  return (
    <div className="space-y-5">
      <div className="card space-y-3 p-4">
        <div className="flex flex-col gap-3 lg:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search by title, organization or source…" className="pl-10" />
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:w-[380px]">
            <Select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
              <option value="">Any status</option>
              {OPP_STATUSES.map((item) => (
                <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>
              ))}
            </Select>
            <Select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Filter by category">
              <option value="">All categories</option>
              {CATEGORY_FALLBACK.map((item) => (
                <option key={item.key} value={item.key}>{item.name}</option>
              ))}
            </Select>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFlagged((value) => !value)}
              aria-pressed={flagged}
              className={cx("inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition", flagged ? "border-amber-500 bg-amber-50 text-amber-800" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300")}
            >
              <AlertTriangle className="h-3.5 w-3.5" /> Flagged / uncertain
            </button>
            <button
              type="button"
              onClick={() => setDuplicates((value) => !value)}
              aria-pressed={duplicates}
              className={cx("inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition", duplicates ? "border-violet-500 bg-violet-50 text-violet-800" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300")}
            >
              <Radar className="h-3.5 w-3.5" /> Possible duplicates
            </button>
            {anyFilter ? (
              <Button variant="ghost" size="sm" icon={RotateCcw} onClick={clearFilters}>Clear</Button>
            ) : null}
          </div>
          <p className="text-xs text-slate-500">{data.pagination.total} listing{data.pagination.total === 1 ? "" : "s"}</p>
        </div>
      </div>

      {loading ? (
        <PageLoader label="Loading opportunities…" />
      ) : error ? (
        <EmptyState icon={Radar} title="Could not load opportunities" description={error} action={<Button onClick={() => load()}>Try again</Button>} />
      ) : data.items.length === 0 ? (
        <EmptyState icon={Radar} title="No listings match these filters" description="Try clearing filters or run discovery to collect more opportunities." />
      ) : (
        <>
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1040px]">
                <thead className="border-b border-slate-100 bg-slate-50/70">
                  <tr>
                    <th className="table-th">Opportunity</th>
                    <th className="table-th">Category</th>
                    <th className="table-th">Deadline</th>
                    <th className="table-th">Verification</th>
                    <th className="table-th">Status</th>
                    <th className="table-th text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((item) => {
                    const meta = categoryMeta(item.category, CATEGORY_FALLBACK);
                    const busy = busyId === item.id;
                    const flaggedItem = item.verificationStatus === "flagged" || (item.flagReasons || []).length > 0;
                    const deadlinePast = item.deadline && new Date(item.deadline).getTime() < Date.now();
                    return (
                      <tr key={item.id} className={cx("align-top transition hover:bg-slate-50/60", busy && "opacity-60")}>
                        <td className="table-td max-w-[340px]">
                          <p className="font-semibold text-slate-900">{item.title}</p>
                          <p className="mt-0.5 truncate text-xs text-slate-500">
                            {item.organization || "Organization not listed"} · {item.sourceName || "Unknown source"}
                          </p>
                          {(item.flagReasons || []).length > 0 ? (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {item.flagReasons.map((flag) => (
                                <span key={flag} className={cx("rounded-md px-1.5 py-0.5 text-[10px] font-semibold", flag === "possible_duplicate" ? "bg-violet-50 text-violet-700" : "bg-amber-50 text-amber-800")}>
                                  {FLAG_LABELS[flag] || flag}
                                </span>
                              ))}
                            </div>
                          ) : null}
                        </td>
                        <td className="table-td">
                          <span className="chip gap-1.5" style={{ backgroundColor: `${meta.color}16`, color: meta.color }}>
                            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.color }} />
                            {meta.name}
                          </span>
                        </td>
                        <td className="table-td whitespace-nowrap text-xs">
                          {item.deadline ? (
                            <span className={deadlinePast ? "font-semibold text-rose-600" : "text-slate-600"}>
                              {formatDate(item.deadline)}
                              {deadlinePast ? <span className="block text-[10px]">passed</span> : null}
                            </span>
                          ) : (
                            <span className="text-slate-400">No deadline</span>
                          )}
                        </td>
                        <td className="table-td">
                          <Badge tone={item.verificationStatus === "verified" ? "emerald" : item.verificationStatus === "flagged" ? "amber" : "slate"}>
                            {item.verificationStatus === "verified" ? <CheckCircle2 className="h-3 w-3" /> : item.verificationStatus === "flagged" ? <AlertTriangle className="h-3 w-3" /> : null}
                            {item.verificationStatus}
                          </Badge>
                        </td>
                        <td className="table-td">
                          <Select
                            value={item.status}
                            disabled={busy}
                            onChange={(event) => patch(item, { status: event.target.value }, `Listing marked ${event.target.value}.`)}
                            className="min-w-[112px] py-1.5 text-xs"
                            aria-label={`Status for ${item.title}`}
                          >
                            {OPP_STATUSES.map((value) => (
                              <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>
                            ))}
                          </Select>
                        </td>
                        <td className="table-td">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {item.verificationStatus !== "verified" ? (
                              <Button variant="secondary" size="sm" icon={ShieldCheck} disabled={busy} onClick={() => patch(item, { verificationStatus: "verified" }, "Listing marked as verified.")}>
                                Verify
                              </Button>
                            ) : null}
                            {flaggedItem ? (
                              <Button variant="secondary" size="sm" icon={ShieldCheck} disabled={busy} onClick={() => patch(item, { verificationStatus: "verified" }, "Flags cleared and listing verified.")}>
                                Clear flags
                              </Button>
                            ) : (
                              <Button variant="secondary" size="sm" icon={Flag} disabled={busy} onClick={() => patch(item, { verificationStatus: "flagged" }, "Listing flagged for review.")}>
                                Flag
                              </Button>
                            )}
                            {item.status === "archived" || item.status === "removed" ? (
                              <Button variant="secondary" size="sm" disabled={busy} onClick={() => patch(item, { status: "active" }, "Listing restored.")}>
                                Restore
                              </Button>
                            ) : (
                              <Button variant="secondary" size="sm" disabled={busy} onClick={() => patch(item, { status: "archived" }, "Listing archived.")}>
                                Archive
                              </Button>
                            )}
                            <Button variant="danger-soft" size="sm" icon={Trash2} disabled={busy} onClick={() => setRemoving(item)} aria-label={`Delete ${item.title}`} />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <Pagination page={data.pagination.page} pages={data.pagination.pages} onChange={setPage} />
        </>
      )}

      <ConfirmDialog
        open={Boolean(removing)}
        title="Delete this opportunity permanently?"
        message={
          removing
            ? `"${removing.title}" will be permanently deleted. Saved entries and reminders pointing to it will be removed, and tracked applications will be kept but unlinked from the listing. Consider archiving instead if you might want it back.`
            : ""
        }
        confirmLabel="Delete permanently"
        danger
        loading={deleting}
        onConfirm={remove}
        onCancel={() => !deleting && setRemoving(null)}
      />

      <p className="text-xs text-slate-400">
        Removing or archiving a listing automatically cancels all pending deadline reminders for it. Restoring a past-deadline listing keeps it expired. Saved status labels: {Object.values(STATUS_LABELS).join(", ")}.
      </p>
    </div>
  );
}
