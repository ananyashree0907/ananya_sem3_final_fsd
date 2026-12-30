import { useCallback, useEffect, useState } from "react";
import { Edit3, FolderTree, Plus, Trash2 } from "lucide-react";
import api, { getErrorMessage } from "../../api/client.js";
import { useToast } from "../../context/ToastContext.jsx";
import { cx } from "../../lib/format.js";
import CategoryIcon from "../../components/CategoryIcon.jsx";
import { Badge, Button, ConfirmDialog, EmptyState, Field, Input, Modal, PageLoader, Select, Textarea, Toggle } from "../../components/ui.jsx";

const ICON_OPTIONS = ["Sparkles", "Briefcase", "Building2", "Clock", "Rocket", "Trophy", "GraduationCap"];
const COLOR_PRESETS = ["#4f46e5", "#0ea5e9", "#14b8a6", "#f97316", "#8b5cf6", "#eab308", "#ec4899", "#64748b", "#10b981", "#ef4444"];
const EMPTY_FORM = { key: "", name: "", description: "", color: "#4f46e5", icon: "Sparkles", order: 99, isActive: true };

export default function CategoriesTab() {
  const { toast } = useToast();
  const [categories, setCategories] = useState([]);
  const [usage, setUsage] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState({ open: false, category: null });
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError("");
      try {
        const [catRes, statsRes] = await Promise.all([
          api.get("/admin/categories"),
          api.get("/admin/stats").catch(() => null),
        ]);
        setCategories(catRes.data.items || []);
        if (statsRes?.data?.categoryBreakdown) {
          setUsage(Object.fromEntries(statsRes.data.categoryBreakdown.map((row) => [row.category, row.count])));
        }
      } catch (err) {
        if (!silent) setError(getErrorMessage(err, "Could not load categories."));
        else toast.error(getErrorMessage(err));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    load();
  }, [load]);

  const sorted = [...categories].sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.name.localeCompare(b.name));

  const openCreate = () => {
    setForm({ ...EMPTY_FORM, order: (sorted[sorted.length - 1]?.order ?? 90) + 1 });
    setFormError("");
    setModal({ open: true, category: null });
  };

  const openEdit = (category) => {
    setForm({
      key: category.key,
      name: category.name,
      description: category.description || "",
      color: category.color || "#4f46e5",
      icon: category.icon || "Sparkles",
      order: category.order ?? 99,
      isActive: category.isActive !== false,
    });
    setFormError("");
    setModal({ open: true, category });
  };

  const save = async (event) => {
    event?.preventDefault?.();
    setFormError("");
    const editing = modal.category;
    if (!editing && !/^[a-z][a-z0-9_]{1,39}$/.test(form.key.trim().toLowerCase())) {
      return setFormError("Key must be 2–40 lowercase letters, numbers or underscores (start with a letter).");
    }
    if (!form.name.trim()) return setFormError("Name is required.");
    if (!/^#[0-9a-fA-F]{6}$/.test(form.color.trim())) return setFormError("Colour must be a hex value like #4f46e5.");
    const orderNumber = Number(form.order);
    if (!Number.isInteger(orderNumber) || orderNumber < 0 || orderNumber > 999) return setFormError("Order must be a whole number between 0 and 999.");

    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      color: form.color.trim(),
      icon: form.icon,
      order: orderNumber,
      isActive: Boolean(form.isActive),
    };

    setSaving(true);
    try {
      if (editing) {
        await api.patch(`/admin/categories/${editing.id}`, payload);
        toast.success("Category updated.");
      } else {
        await api.post("/admin/categories", { ...payload, key: form.key.trim().toLowerCase() });
        toast.success("Category created.");
      }
      setModal({ open: false, category: null });
      await load(true);
    } catch (err) {
      setFormError(getErrorMessage(err, "Could not save the category."));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (category) => {
    setBusyId(category.id);
    try {
      const { data } = await api.patch(`/admin/categories/${category.id}`, { isActive: !(category.isActive !== false) });
      setCategories((current) => current.map((item) => (item.id === category.id ? data.category : item)));
      toast.success(data.category.isActive ? "Category activated." : "Category deactivated.");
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
      await api.delete(`/admin/categories/${removing.id}`);
      toast.success("Category deleted.");
      setRemoving(null);
      await load(true);
    } catch (err) {
      toast.error(getErrorMessage(err));
      setRemoving(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Opportunity categories</h2>
          <p className="text-xs text-slate-500">Categories organise discovery, filters and recommendation scoring. Deactivating hides a category from onboarding and preferences without deleting its opportunities.</p>
        </div>
        <Button icon={Plus} onClick={openCreate}>Add category</Button>
      </div>

      {loading ? (
        <PageLoader label="Loading categories…" />
      ) : error ? (
        <EmptyState icon={FolderTree} title="Could not load categories" description={error} action={<Button onClick={() => load()}>Try again</Button>} />
      ) : sorted.length === 0 ? (
        <EmptyState icon={FolderTree} title="No categories yet" description="Run the seed script or add a category to get started." action={<Button icon={Plus} onClick={openCreate}>Add category</Button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {sorted.map((category) => {
            const active = category.isActive !== false;
            const count = usage[category.key] || 0;
            const busy = busyId === category.id;
            return (
              <article key={category.id} className={cx("card flex flex-col p-5", !active && "bg-slate-50/70")}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                      style={{ backgroundColor: `${category.color}18`, color: category.color }}
                    >
                      <CategoryIcon name={category.icon} className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-slate-900">{category.name}</h3>
                      <p className="truncate font-mono text-[11px] text-slate-400">{category.key}</p>
                    </div>
                  </div>
                  <Badge tone={active ? "emerald" : "slate"}>{active ? "Active" : "Hidden"}</Badge>
                </div>

                <p className="mt-3 min-h-[2.5rem] text-xs leading-relaxed text-slate-500">
                  {category.description || "No description provided."}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2 py-1 font-semibold text-slate-600">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: category.color }} />
                    {category.color}
                  </span>
                  <span className="rounded-lg bg-slate-100 px-2 py-1 font-semibold text-slate-600">order {category.order ?? 99}</span>
                  <span className="rounded-lg bg-slate-100 px-2 py-1 font-semibold text-slate-600">{count} live opportunit{count === 1 ? "y" : "ies"}</span>
                </div>

                <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                  <Button size="sm" variant="secondary" icon={Edit3} onClick={() => openEdit(category)} disabled={busy}>Edit</Button>
                  <Button size="sm" variant="secondary" onClick={() => toggleActive(category)} disabled={busy}>
                    {active ? "Hide" : "Show"}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger-soft"
                    icon={Trash2}
                    className="ml-auto"
                    disabled={busy || count > 0}
                    title={count > 0 ? "Deactivate instead — this category still has opportunities" : undefined}
                    onClick={() => setRemoving(category)}
                  >
                    Delete
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={modal.open}
        onClose={saving ? undefined : () => setModal({ open: false, category: null })}
        title={modal.category ? `Edit category — ${modal.category.name}` : "Add a category"}
        description={modal.category ? "Keys are permanent once created so existing opportunities keep their category." : "Create a new opportunity type. It will appear in Discover, onboarding and preferences unless hidden."}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModal({ open: false, category: null })} disabled={saving}>Cancel</Button>
            <Button type="submit" form="category-form" loading={saving}>{modal.category ? "Save changes" : "Create category"}</Button>
          </>
        }
      >
        <form id="category-form" onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          {formError ? (
            <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 sm:col-span-2" role="alert">{formError}</p>
          ) : null}
          <Field label="Key" required hint="Used in URLs and filters. Lowercase, no spaces.">
            <Input
              value={form.key}
              onChange={(event) => setForm({ ...form, key: event.target.value })}
              placeholder="e.g. research_program"
              disabled={Boolean(modal.category)}
              maxLength={40}
              required={!modal.category}
            />
          </Field>
          <Field label="Display name" required>
            <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. Research Programs" maxLength={80} required />
          </Field>
          <Field label="Description" className="sm:col-span-2" hint="Shown in tooltips and helper text.">
            <Textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} rows={2} maxLength={300} placeholder="What belongs in this category?" />
          </Field>
          <Field label="Icon">
            <Select value={form.icon} onChange={(event) => setForm({ ...form, icon: event.target.value })}>
              {ICON_OPTIONS.map((icon) => (
                <option key={icon} value={icon}>{icon}</option>
              ))}
            </Select>
          </Field>
          <Field label="Order" hint="Lower numbers appear first.">
            <Input type="number" min="0" max="999" value={form.order} onChange={(event) => setForm({ ...form, order: event.target.value })} required />
          </Field>
          <Field label="Colour" required className="sm:col-span-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="color"
                value={/^#[0-9a-fA-F]{6}$/.test(form.color) ? form.color : "#4f46e5"}
                onChange={(event) => setForm({ ...form, color: event.target.value })}
                className="h-10 w-12 cursor-pointer rounded-lg border border-slate-200 bg-white p-1"
                aria-label="Pick category colour"
              />
              <Input value={form.color} onChange={(event) => setForm({ ...form, color: event.target.value })} className="w-32 font-mono" maxLength={7} />
              <div className="flex flex-wrap gap-1.5">
                {COLOR_PRESETS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setForm({ ...form, color })}
                    className={cx("h-7 w-7 rounded-full ring-2 ring-offset-2 transition", form.color.toLowerCase() === color ? "ring-slate-900" : "ring-transparent hover:ring-slate-300")}
                    style={{ backgroundColor: color }}
                    aria-label={`Use colour ${color}`}
                  />
                ))}
              </div>
            </div>
          </Field>
          <div className="sm:col-span-2">
            <Toggle
              checked={Boolean(form.isActive)}
              onChange={(value) => setForm({ ...form, isActive: value })}
              label="Visible and active"
              description="Inactive categories stay attached to existing opportunities but are hidden from users."
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(removing)}
        title="Delete this category?"
        message={removing ? `"${removing.name}" has no live opportunities and will be removed permanently.` : ""}
        confirmLabel="Delete category"
        danger
        loading={deleting}
        onConfirm={remove}
        onCancel={() => !deleting && setRemoving(null)}
      />
    </div>
  );
}
