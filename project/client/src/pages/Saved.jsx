import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  BellRing,
  Bookmark,
  BookmarkX,
  Building2,
  CalendarClock,
  Clock,
  ExternalLink,
  FolderOpen,
  Laptop,
  MapPin,
  Search,
  Trash2,
} from "lucide-react";
import api, { getErrorMessage } from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import {
  categoryMeta,
  cx,
  deadlineLabel,
  formatDateTime,
  REFRESH_OFFSET_LABEL,
  WORK_MODE_LABELS,
} from "../lib/format.js";
import ApplicationModal from "../components/ApplicationModal.jsx";
import { Button, ConfirmDialog, EmptyState, Input, MatchPill, PageLoader, SectionHeading, Select } from "../components/ui.jsx";

export default function SavedPage() {
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [folder, setFolder] = useState("all");
  const [removing, setRemoving] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [appModal, setAppModal] = useState({ open: false, opportunity: null });

  const load = useCallback(async () => {
    setError("");
    try {
      const [savedRes, catRes] = await Promise.all([api.get("/saved"), api.get("/categories")]);
      setItems(savedRes.data.items || []);
      setCategories(catRes.data.items || []);
    } catch (err) {
      setError(getErrorMessage(err, "Could not load your saved opportunities."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  const folders = useMemo(() => {
    const counts = new Map();
    for (const item of items) {
      const name = item.folder || "General";
      counts.set(name, (counts.get(name) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [items]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter((item) => {
      if (folder !== "all" && (item.folder || "General") !== folder) return false;
      if (!query) return true;
      const opp = item.opportunity || {};
      return [opp.title, opp.organization, opp.location, ...(opp.requiredSkills || []), ...(item.tags || [])]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });
  }, [items, search, folder]);

  const summary = useMemo(() => {
    const live = items.filter((item) => !item.expired);
    const closingSoon = live.filter((item) => item.daysLeft !== null && item.daysLeft <= 7).length;
    const reminders = items.reduce((sum, item) => sum + (item.reminders?.length || 0), 0);
    return { total: items.length, closingSoon, expired: items.length - live.length, reminders };
  }, [items]);

  const remove = async () => {
    if (!removing) return;
    setDeleting(true);
    try {
      await api.delete(`/saved/${removing.opportunity.id}`);
      setItems((current) => current.filter((item) => item.opportunity.id !== removing.opportunity.id));
      toast.success("Removed from saved. Pending deadline reminders were cancelled.");
      setRemoving(null);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <PageLoader label="Loading saved opportunities…" />;

  if (error) {
    return (
      <EmptyState
        icon={Bookmark}
        title="Could not load saved opportunities"
        description={error}
        action={<Button onClick={() => { setLoading(true); load(); }}>Try again</Button>}
      />
    );
  }

  return (
    <div className="space-y-6">
      <SectionHeading
        title="Saved opportunities"
        description="Your shortlist with scheduled deadline reminders. Save while browsing Discover or Recommendations."
        action={<Link to="/discover" className="btn btn-primary btn-md">Find more opportunities</Link>}
      />

      {/* Summary */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total saved", value: summary.total, icon: Bookmark, tint: "bg-brand-50 text-brand-600" },
          { label: "Closing within 7 days", value: summary.closingSoon, icon: CalendarClock, tint: "bg-rose-50 text-rose-600" },
          { label: "Pending reminders", value: summary.reminders, icon: BellRing, tint: "bg-amber-50 text-amber-600" },
          { label: "Expired listings", value: summary.expired, icon: Clock, tint: "bg-slate-100 text-slate-500" },
        ].map((stat) => (
          <div key={stat.label} className="card flex items-center gap-3.5 p-4">
            <span className={cx("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", stat.tint)}>
              <stat.icon className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xl font-extrabold leading-none text-slate-900">{stat.value}</p>
              <p className="mt-1 text-xs font-medium text-slate-500">{stat.label}</p>
            </div>
          </div>
        ))}
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title="Nothing saved yet"
          description="When you find an opportunity you like, hit Save. We'll keep it here and (if it has a deadline) schedule reminders 7, 3, 1 and 0 days before it closes."
          action={<Link to="/discover" className="btn btn-primary btn-md">Browse opportunities</Link>}
        />
      ) : (
        <>
          {/* Search + folder */}
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search your saved opportunities…" className="pl-10" aria-label="Search saved opportunities" />
            </div>
            <div className="flex items-center gap-2 sm:w-64">
              <FolderOpen className="h-4 w-4 shrink-0 text-slate-400" />
              <Select value={folder} onChange={(event) => setFolder(event.target.value)} aria-label="Filter by folder">
                <option value="all">All folders ({items.length})</option>
                {folders.map(([name, count]) => (
                  <option key={name} value={name}>{name} ({count})</option>
                ))}
              </Select>
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No saved opportunities match"
              description="Try a different search term or switch back to all folders."
              action={<Button variant="secondary" onClick={() => { setSearch(""); setFolder("all"); }}>Clear filters</Button>}
            />
          ) : (
            <div className="space-y-4">
              {filtered.map((entry) => {
                const opp = entry.opportunity;
                const meta = categoryMeta(opp.category, categories);
                const dl = deadlineLabel(opp.deadline);
                const expired = entry.expired;
                const pendingReminders = (entry.reminders || []).filter((reminder) => reminder.status === "pending");
                return (
                  <article key={entry.id} className={cx("card relative overflow-hidden p-5 transition hover:shadow-lg hover:shadow-slate-200/60 sm:p-6", expired && "opacity-80")}>
                    <span className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: expired ? "#cbd5e1" : meta.color }} />
                    <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="chip gap-1.5" style={{ backgroundColor: `${meta.color}16`, color: meta.color }}>
                            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.color }} />
                            {meta.name}
                          </span>
                          <span className="chip bg-slate-100 text-slate-600">
                            <FolderOpen className="h-3 w-3" /> {entry.folder || "General"}
                          </span>
                          {expired ? <span className="chip bg-slate-100 text-slate-500">Expired / closed</span> : null}
                          {opp.match ? <MatchPill score={opp.match.score} /> : null}
                        </div>

                        <Link to={`/opportunities/${opp.id}`} className="mt-3 block">
                          <h3 className="text-lg font-bold leading-snug text-slate-900 transition hover:text-brand-700">{opp.title}</h3>
                        </Link>
                        <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
                          <Building2 className="h-3.5 w-3.5 text-slate-400" />
                          {opp.organization || "Organization not specified"}
                        </p>

                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {opp.location || "Location not specified"}</span>
                          <span className="inline-flex items-center gap-1"><Laptop className="h-3.5 w-3.5" /> {WORK_MODE_LABELS[opp.workMode] || "Not specified"}</span>
                          {opp.compensationText ? <span className="font-semibold text-slate-700">{opp.compensationText}</span> : null}
                        </div>

                        {(entry.tags || []).length > 0 || entry.notes ? (
                          <div className="mt-3 space-y-1.5">
                            {(entry.tags || []).length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {entry.tags.map((tag) => (
                                  <span key={tag} className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">#{tag}</span>
                                ))}
                              </div>
                            ) : null}
                            {entry.notes ? <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600">{entry.notes}</p> : null}
                          </div>
                        ) : null}

                        {/* Reminders */}
                        <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-3">
                          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            <BellRing className="h-3.5 w-3.5 text-rose-500" /> Deadline reminders
                          </p>
                          {expired ? (
                            <p className="mt-1 text-xs text-slate-500">This listing has expired, so pending reminders were cancelled automatically.</p>
                          ) : pendingReminders.length > 0 ? (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {pendingReminders.map((reminder) => (
                                <span key={reminder.id} className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
                                  <BellRing className="h-3 w-3 text-rose-500" />
                                  {REFRESH_OFFSET_LABEL(reminder.offsetDays)} · {formatDateTime(reminder.remindAt)}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <p className="mt-1 text-xs text-slate-500">
                              {opp.deadline ? "No upcoming reminders — all selected reminder times have passed or reminders are disabled." : "No deadline listed, so no automatic reminders are scheduled."}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Right actions */}
                      <div className="flex shrink-0 flex-col gap-2 lg:w-52">
                        <div className={cx("rounded-xl px-3 py-2 text-center text-xs font-bold", dl.tone === "rose" ? "bg-rose-50 text-rose-600" : dl.tone === "amber" ? "bg-amber-50 text-amber-700" : dl.tone === "emerald" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500")}>
                          <Clock className="mr-1 inline h-3.5 w-3.5" />
                          {expired ? "No longer open" : dl.text}
                          {!expired && opp.deadline ? <span className="mt-0.5 block text-[10px] font-medium opacity-80">{formatDateTime(opp.deadline)}</span> : null}
                        </div>
                        <a
                          href={opp.applyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={cx("btn btn-primary btn-md w-full", expired && "pointer-events-none opacity-50")}
                        >
                          Apply <ExternalLink className="h-4 w-4" />
                        </a>
                        <Button variant="secondary" onClick={() => setAppModal({ open: true, opportunity: opp })} className="w-full">
                          Track application
                        </Button>
                        <div className="flex gap-2">
                          <Link to={`/opportunities/${opp.id}`} className="btn btn-secondary btn-sm flex-1">Details</Link>
                          <Button variant="danger-soft" size="sm" icon={Trash2} onClick={() => setRemoving(entry)} aria-label={`Remove ${opp.title}`}>
                            Remove
                          </Button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(removing)}
        title="Remove from saved?"
        message={
          removing
            ? `"${removing.opportunity.title}" will be removed from your saved list and any pending automatic deadline reminders for it will be cancelled. Your application tracker entries are not affected.`
            : ""
        }
        confirmLabel="Remove"
        danger
        loading={deleting}
        onConfirm={remove}
        onCancel={() => !deleting && setRemoving(null)}
      />

      <ApplicationModal
        open={appModal.open}
        opportunity={appModal.opportunity}
        onClose={() => setAppModal({ open: false, opportunity: null })}
        onSaved={() => {
          toast.info("Added to My Applications.");
          load();
        }}
      />
    </div>
  );
}
