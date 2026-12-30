import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  BellRing,
  Building2,
  CalendarCheck2,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  ExternalLink,
  History,
  MapPin,
  Pencil,
  Plus,
  Search,
  StickyNote,
  Trash2,
  Video,
} from "lucide-react";
import api, { getErrorMessage } from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import { cx, formatDate, formatDateTime, STATUS_LABELS, STATUS_STYLES, timeAgo } from "../lib/format.js";
import ApplicationModal from "../components/ApplicationModal.jsx";
import { Button, ConfirmDialog, EmptyState, Input, PageLoader, Pagination, SectionHeading, Select } from "../components/ui.jsx";

const FILTER_ORDER = ["interested", "saved", "applied", "assessment", "interview", "selected", "rejected", "withdrawn"];
const CLOSED = ["rejected", "withdrawn"];

export default function ApplicationsPage() {
  const { toast } = useToast();
  const [data, setData] = useState({ items: [], pagination: { page: 1, pages: 1, total: 0 }, counts: {} });
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState({ open: false, application: null });
  const [removing, setRemoving] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [expanded, setExpanded] = useState({});
  const [updatingId, setUpdatingId] = useState(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [statusFilter, debouncedSearch]);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError("");
      const params = { page, limit: 10 };
      if (statusFilter) params.status = statusFilter;
      if (debouncedSearch.trim()) params.q = debouncedSearch.trim();
      try {
        const { data: result } = await api.get("/applications", { params });
        setData(result);
      } catch (err) {
        if (!silent) setError(getErrorMessage(err, "Could not load your applications."));
        else toast.error(getErrorMessage(err));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [page, statusFilter, debouncedSearch, toast]
  );

  useEffect(() => {
    load();
  }, [load]);

  const totalAll = useMemo(() => Object.values(data.counts || {}).reduce((sum, value) => sum + Number(value || 0), 0), [data.counts]);

  const quickStatus = async (application, status) => {
    if (status === application.status) return;
    setUpdatingId(application.id);
    try {
      await api.patch(`/applications/${application.id}`, { status });
      toast.success(`Moved to ${STATUS_LABELS[status] || status}.`);
      await load(true);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUpdatingId(null);
    }
  };

  const remove = async () => {
    if (!removing) return;
    setDeleting(true);
    try {
      await api.delete(`/applications/${removing.id}`);
      toast.success("Application deleted. Its pending reminders were removed.");
      setRemoving(null);
      if (data.items.length === 1 && page > 1) setPage((current) => current - 1);
      else await load(true);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeading
        title="My Applications"
        description="Track every opportunity from first interest through interview to the final outcome — with dates, notes and automatic reminders."
        action={
          <Button icon={Plus} onClick={() => setModal({ open: true, application: null })}>
            Add application
          </Button>
        }
      />

      {/* Status tabs */}
      <div className="card p-3">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setStatusFilter("")}
            className={cx(
              "flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition",
              statusFilter === "" ? "bg-brand-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"
            )}
          >
            All stages
            <span className={cx("rounded-md px-1.5 py-0.5 text-[10px] font-bold", statusFilter === "" ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500")}>{totalAll}</span>
          </button>
          {FILTER_ORDER.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status === statusFilter ? "" : status)}
              className={cx(
                "flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition",
                statusFilter === status ? "bg-brand-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"
              )}
            >
              {STATUS_LABELS[status]}
              <span className={cx("rounded-md px-1.5 py-0.5 text-[10px] font-bold", statusFilter === status ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500")}>
                {data.counts?.[status] || 0}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by title, organization or notes…"
          className="pl-10"
          aria-label="Search applications"
        />
      </div>

      {loading ? (
        <PageLoader label="Loading your applications…" />
      ) : error ? (
        <EmptyState icon={ClipboardList} title="Could not load applications" description={error} action={<Button onClick={() => load()}>Try again</Button>} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={totalAll === 0 ? "No applications tracked yet" : "No applications match these filters"}
          description={
            totalAll === 0
              ? "Add an opportunity manually, or open any listing and click “Track application”. OpporTrack never submits applications for you — it just keeps your progress and reminders organised."
              : "Try another stage tab or clear your search."
          }
          action={
            totalAll === 0 ? (
              <div className="flex flex-wrap justify-center gap-2">
                <Button icon={Plus} onClick={() => setModal({ open: true, application: null })}>Add application</Button>
                <Link to="/discover" className="btn btn-secondary btn-md">Find opportunities</Link>
              </div>
            ) : (
              <Button variant="secondary" onClick={() => { setStatusFilter(""); setSearch(""); }}>Clear filters</Button>
            )
          }
        />
      ) : (
        <>
          <div className="space-y-4">
            {data.items.map((app) => {
              const closed = CLOSED.includes(app.status);
              const isOpen = Boolean(expanded[app.id]);
              const history = app.statusHistory || [];
              return (
                <article key={app.id} className="card overflow-hidden">
                  <div className="p-5 sm:p-6">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={cx("chip", STATUS_STYLES[app.status])}>{STATUS_LABELS[app.status] || app.status}</span>
                          <span className="text-[11px] text-slate-400">Updated {timeAgo(app.updatedAt)}</span>
                          {app.opportunity ? (
                            <Link to={`/opportunities/${app.opportunity.id}`} className="text-[11px] font-semibold text-brand-600 hover:underline">
                              View listing
                            </Link>
                          ) : null}
                        </div>

                        <h3 className="mt-2.5 text-lg font-bold leading-snug text-slate-900">{app.title}</h3>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
                          <span className="inline-flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5 text-slate-400" /> {app.organization || "Organization not set"}</span>
                          {app.location ? <span className="inline-flex items-center gap-1.5 text-xs text-slate-500"><MapPin className="h-3.5 w-3.5" /> {app.location}</span> : null}
                        </div>

                        {/* Key dates */}
                        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                          <div className="rounded-xl bg-slate-50 px-3 py-2">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Applied on</p>
                            <p className="mt-0.5 text-xs font-semibold text-slate-700">{app.applicationDate ? formatDate(app.applicationDate) : "Not yet"}</p>
                          </div>
                          <div className={cx("rounded-xl px-3 py-2", app.deadline && !closed ? "bg-amber-50/70" : "bg-slate-50")}>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Deadline</p>
                            <p className="mt-0.5 text-xs font-semibold text-slate-700">{app.deadline ? formatDateTime(app.deadline) : "None"}</p>
                          </div>
                          <div className={cx("rounded-xl px-3 py-2", app.interviewDate && !closed ? "bg-violet-50/70" : "bg-slate-50")}>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Interview</p>
                            <p className="mt-0.5 text-xs font-semibold text-slate-700">{app.interviewDate ? formatDateTime(app.interviewDate) : "Not scheduled"}</p>
                          </div>
                          <div className={cx("rounded-xl px-3 py-2", app.followUpDate && !closed ? "bg-teal-50/70" : "bg-slate-50")}>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Follow up</p>
                            <p className="mt-0.5 text-xs font-semibold text-slate-700">{app.followUpDate ? formatDateTime(app.followUpDate) : "Not set"}</p>
                          </div>
                        </div>

                        {/* Reminders */}
                        {!closed && (app.reminders?.interview || app.reminders?.followUp) ? (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {app.reminders.interview ? (
                              <span className="chip bg-violet-50 text-violet-700"><Video className="h-3 w-3" /> Interview reminder · {formatDateTime(app.reminders.interview)}</span>
                            ) : null}
                            {app.reminders.followUp ? (
                              <span className="chip bg-teal-50 text-teal-700"><BellRing className="h-3 w-3" /> Follow-up reminder · {formatDateTime(app.reminders.followUp)}</span>
                            ) : null}
                          </div>
                        ) : closed ? (
                          <p className="mt-3 text-xs text-slate-500">This application is marked as {STATUS_LABELS[app.status]?.toLowerCase()}, so its automatic reminders are cancelled.</p>
                        ) : null}

                        {app.notes ? (
                          <div className="mt-3 flex items-start gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
                            <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span className="whitespace-pre-line">{app.notes}</span>
                          </div>
                        ) : null}

                        {/* History toggle */}
                        <button
                          type="button"
                          onClick={() => setExpanded((current) => ({ ...current, [app.id]: !current[app.id] }))}
                          className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-brand-700"
                          aria-expanded={isOpen}
                        >
                          <History className="h-3.5 w-3.5" /> Status history ({history.length})
                          {isOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                        </button>

                        {isOpen ? (
                          <ol className="animate-fade-up mt-3 space-y-2 border-l-2 border-slate-100 pl-4">
                            {[...history].reverse().map((entry, index) => (
                              <li key={`${entry.at}-${index}`} className="relative text-xs">
                                <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-brand-500" />
                                <p className="font-semibold text-slate-700">
                                  {STATUS_LABELS[entry.status] || entry.status}
                                  <span className="ml-2 font-normal text-slate-400">{formatDateTime(entry.at)}</span>
                                </p>
                                {entry.note ? <p className="mt-0.5 text-slate-500">{entry.note}</p> : null}
                              </li>
                            ))}
                          </ol>
                        ) : null}
                      </div>

                      {/* Actions */}
                      <div className="flex shrink-0 flex-col gap-2 lg:w-52">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400" htmlFor={`status-${app.id}`}>Update stage</label>
                        <Select
                          id={`status-${app.id}`}
                          value={app.status}
                          disabled={updatingId === app.id}
                          onChange={(event) => quickStatus(app, event.target.value)}
                        >
                          {FILTER_ORDER.map((status) => (
                            <option key={status} value={status}>{STATUS_LABELS[status]}</option>
                          ))}
                        </Select>
                        <div className="grid grid-cols-2 gap-2">
                          <Button variant="secondary" size="sm" icon={Pencil} onClick={() => setModal({ open: true, application: app })}>
                            Edit
                          </Button>
                          <Button variant="danger-soft" size="sm" icon={Trash2} onClick={() => setRemoving(app)}>
                            Delete
                          </Button>
                        </div>
                        {app.jobUrl ? (
                          <a href={app.jobUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm w-full">
                            Open job page <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <Pagination
            page={data.pagination.page}
            pages={data.pagination.pages}
            onChange={(next) => {
              setPage(next);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        </>
      )}

      <ConfirmDialog
        open={Boolean(removing)}
        title="Delete this application?"
        message={removing ? `"${removing.title}" and its status history will be permanently deleted. Its pending interview, follow-up and deadline reminders will also be removed.` : ""}
        confirmLabel="Delete application"
        danger
        loading={deleting}
        onConfirm={remove}
        onCancel={() => !deleting && setRemoving(null)}
      />

      <ApplicationModal
        open={modal.open}
        application={modal.application}
        onClose={() => setModal({ open: false, application: null })}
        onSaved={() => load(true)}
      />
    </div>
  );
}
