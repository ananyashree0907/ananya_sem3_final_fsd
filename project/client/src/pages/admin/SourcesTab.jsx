import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  Edit3,
  Megaphone,
  Play,
  Plus,
  Power,
  Rss,
  Trash2,
} from "lucide-react";
import api, { getErrorMessage } from "../../api/client.js";
import { useToast } from "../../context/ToastContext.jsx";
import { CATEGORY_FALLBACK, cx, formatDateTime, timeAgo } from "../../lib/format.js";
import { SOURCE_ADAPTERS } from "../../lib/constants.js";
import { Badge, Button, ConfirmDialog, EmptyState, Field, Input, Modal, PageLoader, Select, Textarea } from "../../components/ui.jsx";

const EMPTY_FORM = {
  name: "",
  type: "rss",
  adapter: "remotive",
  url: "",
  categoryHint: "",
  fetchIntervalMinutes: 60,
  enabled: true,
  config: "{}",
};

function formFromSource(source) {
  return {
    name: source.name,
    type: source.type === "seed" ? "seed" : source.type,
    adapter: source.adapter || "remotive",
    url: source.url || "",
    categoryHint: source.categoryHint || "",
    fetchIntervalMinutes: source.fetchIntervalMinutes || 60,
    enabled: source.enabled !== false,
    config: JSON.stringify(source.config || {}),
  };
}

function lastRunTone(status) {
  if (status === "success" || status === "partial") return "emerald";
  if (status === "failed") return "rose";
  if (status === "running") return "brand";
  return "slate";
}

export default function SourcesTab() {
  const { toast } = useToast();
  const [sources, setSources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState({ open: false, source: null });
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [runningId, setRunningId] = useState(null);
  const [runningAll, setRunningAll] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/admin/sources");
      setSources(data.items || []);
    } catch (err) {
      if (!silent) setError(getErrorMessage(err, "Could not load sources."));
      else toast.error(getErrorMessage(err));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setForm({ ...EMPTY_FORM });
    setFormError("");
    setModal({ open: true, source: null });
  };

  const openEdit = (source) => {
    setForm(formFromSource(source));
    setFormError("");
    setModal({ open: true, source });
  };

  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const save = async (event) => {
    event?.preventDefault?.();
    setFormError("");
    const editing = modal.source;
    const isSeed = form.type === "seed";
    if (form.name.trim().length < 2) return setFormError("Give the source a name of at least 2 characters.");
    if (!isSeed && !/^https?:\/\//i.test(form.url.trim())) return setFormError("URL must start with http:// or https://");
    if (form.type === "json" && !SOURCE_ADAPTERS.some((item) => item.value === form.adapter)) return setFormError("Pick a JSON adapter.");
    const interval = Number(form.fetchIntervalMinutes);
    if (!Number.isInteger(interval) || interval < 5 || interval > 10080) return setFormError("Fetch interval must be a whole number between 5 and 10080 minutes.");

    let parsedConfig = {};
    if (!isSeed && form.type === "json") {
      try {
        parsedConfig = form.config.trim() ? JSON.parse(form.config) : {};
      } catch {
        return setFormError("Config must be valid JSON (or leave it as {}).");
      }
    }

    let payload;
    if (isSeed) {
      payload = { name: form.name.trim(), fetchIntervalMinutes: interval, enabled: Boolean(form.enabled) };
    } else {
      payload = {
        name: form.name.trim(),
        type: form.type,
        url: form.url.trim(),
        categoryHint: form.categoryHint || "",
        fetchIntervalMinutes: interval,
        enabled: Boolean(form.enabled),
        ...(form.type === "json" ? { adapter: form.adapter, config: parsedConfig } : {}),
      };
    }

    setSaving(true);
    try {
      if (editing) {
        await api.patch(`/admin/sources/${editing.id}`, payload);
        toast.success("Source updated.");
      } else {
        await api.post("/admin/sources", payload);
        toast.success("Source added. Run it to fetch opportunities.");
      }
      setModal({ open: false, source: null });
      await load(true);
    } catch (err) {
      const message = getErrorMessage(err, "Could not save the source.");
      setFormError(message);
    } finally {
      setSaving(false);
    }
  };

  const toggleEnabled = async (source) => {
    setBusyId(source.id);
    try {
      const { data } = await api.patch(`/admin/sources/${source.id}`, { enabled: !source.enabled });
      setSources((current) => current.map((item) => (item.id === source.id ? data.source : item)));
      toast.success(data.source.enabled ? "Source enabled." : "Source disabled.");
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const runOne = async (source) => {
    setRunningId(source.id);
    try {
      const { data } = await api.post(`/admin/sources/${source.id}/run`);
      const log = data.log;
      if (log.status === "failed") {
        toast.error(`"${source.name}" run failed: ${log.errors?.[0] || "unknown error"}`);
      } else {
        toast.success(`"${source.name}": ${log.created} new, ${log.updated} updated, ${log.skipped} skipped, ${log.flagged} flagged.`);
      }
      await load(true);
    } catch (err) {
      toast.error(getErrorMessage(err, "Source run failed."));
    } finally {
      setRunningId(null);
    }
  };

  const runAll = async () => {
    setRunningAll(true);
    try {
      const { data } = await api.post("/admin/discovery/run");
      const created = (data.logs || []).reduce((sum, log) => sum + (log.created || 0), 0);
      const failed = (data.logs || []).filter((log) => log.status === "failed").length;
      toast[failed ? "info" : "success"](`Ran ${data.logs?.length || 0} source(s): ${created} new opportunit${created === 1 ? "y" : "ies"}${failed ? `, ${failed} failed` : ""}.`);
      await load(true);
    } catch (err) {
      toast.error(getErrorMessage(err, "Discovery run failed."));
    } finally {
      setRunningAll(false);
    }
  };

  const remove = async () => {
    if (!removing) return;
    setDeleting(true);
    try {
      await api.delete(`/admin/sources/${removing.id}`);
      toast.success("Source deleted. Existing opportunities were kept.");
      setRemoving(null);
      await load(true);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const isSeed = form.type === "seed";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Discovery sources</h2>
          <p className="text-xs text-slate-500">Curated seed data plus public RSS feeds and JSON APIs. Scheduled runs respect each source&apos;s fetch interval.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon={Play} onClick={runAll} loading={runningAll}>Run all enabled</Button>
          <Button icon={Plus} onClick={openCreate}>Add source</Button>
        </div>
      </div>

      {loading ? (
        <PageLoader label="Loading sources…" />
      ) : error ? (
        <EmptyState icon={Megaphone} title="Could not load sources" description={error} action={<Button onClick={() => load()}>Try again</Button>} />
      ) : sources.length === 0 ? (
        <EmptyState icon={Megaphone} title="No sources configured" description="Add an RSS feed or JSON API source, or run the seed script to create the built-in collection." action={<Button icon={Plus} onClick={openCreate}>Add source</Button>} />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {sources.map((source) => {
            const TypeIcon = source.type === "seed" ? Database : source.type === "rss" ? Rss : Megaphone;
            const isBusy = busyId === source.id || runningId === source.id;
            const stats = source.lastRunStats;
            return (
              <article key={source.id} className={cx("card flex flex-col p-5", !source.enabled && "bg-slate-50/60")}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className={cx("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", source.enabled ? "bg-brand-50 text-brand-600" : "bg-slate-100 text-slate-400")}>
                      <TypeIcon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-slate-900">{source.name}</h3>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                        <span className="font-semibold uppercase tracking-wider">{source.type}</span>
                        {source.type === "json" ? <span>· adapter: {source.adapter}</span> : null}
                        {source.categoryHint ? <span>· hint: {source.categoryHint}</span> : null}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
                    <Badge tone={source.enabled ? "emerald" : "slate"}>{source.enabled ? "Enabled" : "Disabled"}</Badge>
                    <Badge tone={lastRunTone(source.lastStatus)}>{source.lastStatus}</Badge>
                  </div>
                </div>

                <p className="mt-3 truncate rounded-lg bg-slate-50 px-3 py-2 font-mono text-[11px] text-slate-500" title={source.url}>{source.url}</p>

                <div className="mt-3 grid grid-cols-3 gap-2 text-center sm:grid-cols-6">
                  {[
                    { label: "Fetched", value: stats?.fetched },
                    { label: "New", value: stats?.created },
                    { label: "Updated", value: stats?.updated },
                    { label: "Skipped", value: stats?.skipped },
                    { label: "Flagged", value: stats?.flagged },
                    { label: "Expired", value: stats?.expired },
                  ].map((item) => (
                    <div key={item.label} className="rounded-lg border border-slate-100 px-1.5 py-2">
                      <p className="text-sm font-extrabold leading-none text-slate-800">{item.value ?? "—"}</p>
                      <p className="mt-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">{item.label}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> Every {source.fetchIntervalMinutes} min</span>
                  <span>Last run: {source.lastRunAt ? `${timeAgo(source.lastRunAt)} (${formatDateTime(source.lastRunAt)})` : "never"}</span>
                </div>

                {source.lastError ? (
                  <p className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-rose-50 px-3 py-2 text-[11px] leading-relaxed text-rose-700">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> <span className="break-words">{source.lastError}</span>
                  </p>
                ) : null}

                <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                  <Button size="sm" icon={Play} onClick={() => runOne(source)} loading={runningId === source.id} disabled={isBusy}>
                    Run now
                  </Button>
                  <Button size="sm" variant="secondary" icon={Edit3} onClick={() => openEdit(source)} disabled={isBusy}>
                    Edit
                  </Button>
                  <Button size="sm" variant="secondary" icon={Power} onClick={() => toggleEnabled(source)} disabled={isBusy}>
                    {source.enabled ? "Disable" : "Enable"}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger-soft"
                    icon={Trash2}
                    className="ml-auto"
                    disabled={isBusy || source.type === "seed"}
                    title={source.type === "seed" ? "The built-in seed source cannot be deleted; disable it instead" : undefined}
                    onClick={() => setRemoving(source)}
                  >
                    Delete
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-500">
        <p className="flex items-center gap-1.5 font-bold text-slate-700"><CheckCircle2 className="h-4 w-4 text-emerald-500" /> How discovery keeps data clean</p>
        <p className="mt-1">
          Each fetched item is normalised, deduplicated by canonical URL and checked against similar title + organization pairs. Listings missing an organization or deadline, flagged as possible duplicates, or with broken links (when link validation is enabled) are marked <strong>flagged</strong> for review. Expired deadlines are swept automatically on every run. Items are only fetched from permitted RSS feeds and public APIs.
        </p>
      </div>

      <Modal
        open={modal.open}
        onClose={saving ? undefined : () => setModal({ open: false, source: null })}
        title={modal.source ? `Edit source${modal.source.type === "seed" ? " (built-in seed)" : ""}` : "Add a discovery source"}
        description={modal.source?.type === "seed" ? "The built-in seed collection keeps its type and URL. You can rename it, change its interval, or disable it." : "Connect an RSS feed or a supported public jobs API. Only add sources you are permitted to fetch."}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModal({ open: false, source: null })} disabled={saving}>Cancel</Button>
            <Button type="submit" form="source-form" loading={saving}>{modal.source ? "Save changes" : "Add source"}</Button>
          </>
        }
      >
        <form id="source-form" onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          {formError ? (
            <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 sm:col-span-2" role="alert">{formError}</p>
          ) : null}
          <Field label="Source name" required className="sm:col-span-2">
            <Input value={form.name} onChange={set("name")} placeholder="e.g. We Work Remotely — Design Jobs" maxLength={120} required />
          </Field>
          <Field label="Source type" required>
            <Select value={form.type} onChange={set("type")} disabled={Boolean(modal.source)}>
              <option value="rss">RSS feed</option>
              <option value="json">JSON API</option>
              {isSeed ? <option value="seed">Built-in seed</option> : null}
            </Select>
          </Field>
          {form.type === "json" ? (
            <Field label="Adapter" required hint="Each public API has its own response shape.">
              <Select value={form.adapter} onChange={set("adapter")}>
                {SOURCE_ADAPTERS.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </Select>
            </Field>
          ) : (
            <Field label="Category hint" hint="Optional — helps categorise plain job feeds.">
              <Select value={form.categoryHint} onChange={set("categoryHint")}>
                <option value="">No hint (auto-detect)</option>
                {CATEGORY_FALLBACK.map((item) => (
                  <option key={item.key} value={item.key}>{item.name}</option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Feed / API URL" required className={form.type === "json" ? "sm:col-span-2" : ""}>
            <Input value={form.url} onChange={set("url")} placeholder="https://example.com/feed.xml" disabled={isSeed} maxLength={500} required={!isSeed} />
          </Field>
          {form.type === "json" ? (
            <Field label="Category hint" hint="Optional — used when the feed item has no clear category.">
              <Select value={form.categoryHint} onChange={set("categoryHint")}>
                <option value="">No hint (auto-detect)</option>
                {CATEGORY_FALLBACK.map((item) => (
                  <option key={item.key} value={item.key}>{item.name}</option>
                ))}
              </Select>
            </Field>
          ) : null}
          <Field label="Fetch interval (minutes)" required hint="5 to 10080 (7 days). Scheduled runs skip sources that ran more recently than this.">
            <Input type="number" min="5" max="10080" value={form.fetchIntervalMinutes} onChange={set("fetchIntervalMinutes")} required />
          </Field>
          {form.type === "json" ? (
            <Field label="Advanced config (JSON)" hint="Optional. Leave as {} unless you know the adapter expects extra keys." className="sm:col-span-2">
              <Textarea value={form.config} onChange={set("config")} rows={2} className="font-mono text-xs" placeholder="{}" />
            </Field>
          ) : null}
          <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700 sm:col-span-2">
            <input type="checkbox" checked={Boolean(form.enabled)} onChange={(event) => setForm((current) => ({ ...current, enabled: event.target.checked }))} className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500" />
            Enabled for scheduled and “Run all” discovery
          </label>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(removing)}
        title="Delete this source?"
        message={removing ? `"${removing.name}" will stop being fetched. Opportunities already collected from it are kept (including their saved entries and applications).` : ""}
        confirmLabel="Delete source"
        danger
        loading={deleting}
        onConfirm={remove}
        onCancel={() => !deleting && setRemoving(null)}
      />
    </div>
  );
}
