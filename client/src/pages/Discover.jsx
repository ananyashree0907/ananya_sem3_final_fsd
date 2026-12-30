import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Compass, Filter, Layers, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import api, { getErrorMessage } from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import { CATEGORY_FALLBACK, cx, EXPERIENCE_LABELS } from "../lib/format.js";
import { PAID_FILTERS, SORT_OPTIONS, WORK_MODE_FILTERS } from "../lib/constants.js";
import CategoryIcon from "../components/CategoryIcon.jsx";
import OpportunityCard from "../components/OpportunityCard.jsx";
import { Button, EmptyState, Field, Input, PageLoader, Pagination, SectionHeading, Select } from "../components/ui.jsx";

const EMPTY_QUERY = {
  q: "",
  category: "",
  skills: "",
  location: "",
  workMode: "",
  paid: "",
  experienceLevel: "",
  deadlineFrom: "",
  deadlineTo: "",
  sort: "newest",
};

export default function DiscoverPage() {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState({
    ...EMPTY_QUERY,
    q: searchParams.get("q") || "",
    category: searchParams.get("category") || "",
    sort: searchParams.get("sort") || "newest",
  });
  const [debouncedQ, setDebouncedQ] = useState(query.q);
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], pagination: { page: 1, limit: 9, total: 0, pages: 1 } });
  const [categories, setCategories] = useState(CATEGORY_FALLBACK);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [savingId, setSavingId] = useState(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQ(query.q), 350);
    return () => window.clearTimeout(timer);
  }, [query.q]);

  useEffect(() => {
    api
      .get("/categories")
      .then(({ data: result }) => {
        const items = result.items || [];
        if (items.length) setCategories(items);
      })
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const params = { ...query, q: debouncedQ, page };
    Object.keys(params).forEach((key) => {
      if (params[key] === "" || params[key] === null || params[key] === undefined) delete params[key];
    });
    try {
      const { data: result } = await api.get("/opportunities", { params });
      setData(result);
    } catch (err) {
      setError(getErrorMessage(err, "Could not load opportunities."));
    } finally {
      setLoading(false);
    }
  }, [query, debouncedQ, page]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const next = new URLSearchParams();
    if (debouncedQ.trim()) next.set("q", debouncedQ.trim());
    if (query.category) next.set("category", query.category);
    if (query.sort !== "newest") next.set("sort", query.sort);
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ, query.category, query.sort]);

  const update = (field, value) => {
    setQuery((current) => ({ ...current, [field]: value }));
    setPage(1);
  };

  const clearAll = () => {
    setQuery(EMPTY_QUERY);
    setDebouncedQ("");
    setPage(1);
  };

  const advancedCount = useMemo(
    () => ["skills", "location", "workMode", "paid", "experienceLevel", "deadlineFrom", "deadlineTo"].filter((key) => query[key]).length,
    [query]
  );
  const anyFilter = advancedCount > 0 || Boolean(query.q || query.category);
  const activeCategories = categories.filter((category) => category.isActive !== false);

  const toggleSave = async (item) => {
    setSavingId(item.id);
    try {
      if (item.saved) {
        await api.delete(`/saved/${item.id}`);
        toast.info("Removed from saved opportunities.");
      } else {
        const { data: result } = await api.post("/saved", { opportunityId: item.id });
        toast.success(
          result.remindersCreated > 0
            ? `Saved! ${result.remindersCreated} deadline reminder${result.remindersCreated > 1 ? "s" : ""} scheduled.`
            : "Saved to your list."
        );
      }
      setData((current) => ({
        ...current,
        items: current.items.map((entry) => (entry.id === item.id ? { ...entry, saved: !item.saved } : entry)),
      }));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeading
        title="Discover opportunities"
        description="Search live internships, jobs, hackathons, coding competitions, scholarships and fellowships — then save what fits."
      />

      {/* Search + sort */}
      <div className="card p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query.q}
              onChange={(event) => update("q", event.target.value)}
              placeholder="Search by title, organization, skill or location…"
              className="input pl-10 pr-10"
              aria-label="Search opportunities"
            />
            {query.q ? (
              <button
                type="button"
                onClick={() => update("q", "")}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[160px] flex-1 sm:flex-none">
              <Select value={query.sort} onChange={(event) => update("sort", event.target.value)} aria-label="Sort opportunities">
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </Select>
            </div>
            <Button
              variant={showFilters ? "primary" : "secondary"}
              icon={SlidersHorizontal}
              onClick={() => setShowFilters((value) => !value)}
              className="relative"
            >
              Filters
              {advancedCount > 0 ? (
                <span className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white/25 px-1 text-[10px] font-bold">
                  {advancedCount}
                </span>
              ) : null}
            </Button>
            {anyFilter ? (
              <Button variant="ghost" icon={RotateCcw} onClick={clearAll} title="Clear all filters">
                Reset
              </Button>
            ) : null}
          </div>
        </div>

        {/* Category pills */}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => update("category", "")}
            className={cx(
              "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition",
              query.category === "" ? "border-brand-600 bg-brand-600 text-white shadow-sm" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
            )}
          >
            <Layers className="h-3.5 w-3.5" /> All categories
          </button>
          {activeCategories.map((category) => (
            <button
              key={category.key}
              type="button"
              onClick={() => update("category", query.category === category.key ? "" : category.key)}
              className={cx(
                "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition",
                query.category === category.key
                  ? "border-transparent text-white shadow-sm"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
              )}
              style={query.category === category.key ? { backgroundColor: category.color } : undefined}
            >
              <CategoryIcon name={category.icon} className="h-3.5 w-3.5" />
              {category.name}
            </button>
          ))}
        </div>

        {/* Advanced filters */}
        {showFilters ? (
          <div className="animate-fade-up mt-5 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Skills (comma separated)" htmlFor="f-skills" hint="e.g. React, Python">
              <Input id="f-skills" value={query.skills} onChange={(event) => update("skills", event.target.value)} placeholder="React, Python…" />
            </Field>
            <Field label="Location" htmlFor="f-location">
              <Input id="f-location" value={query.location} onChange={(event) => update("location", event.target.value)} placeholder="e.g. Bengaluru, Remote" />
            </Field>
            <Field label="Work mode" htmlFor="f-mode">
              <Select id="f-mode" value={query.workMode} onChange={(event) => update("workMode", event.target.value)}>
                {WORK_MODE_FILTERS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </Select>
            </Field>
            <Field label="Experience level" htmlFor="f-exp">
              <Select id="f-exp" value={query.experienceLevel} onChange={(event) => update("experienceLevel", event.target.value)}>
                <option value="">Any experience</option>
                {Object.entries(EXPERIENCE_LABELS)
                  .filter(([value]) => value !== "any")
                  .map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
              </Select>
            </Field>
            <Field label="Compensation" htmlFor="f-paid">
              <Select id="f-paid" value={query.paid} onChange={(event) => update("paid", event.target.value)}>
                {PAID_FILTERS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </Select>
            </Field>
            <Field label="Deadline from" htmlFor="f-from">
              <Input id="f-from" type="date" value={query.deadlineFrom} onChange={(event) => update("deadlineFrom", event.target.value)} />
            </Field>
            <Field label="Deadline to" htmlFor="f-to">
              <Input id="f-to" type="date" value={query.deadlineTo} onChange={(event) => update("deadlineTo", event.target.value)} />
            </Field>
            <div className="flex items-end">
              <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-500">
                <Filter className="mr-1 inline h-3.5 w-3.5" /> Expired and hidden listings are automatically excluded.
              </p>
            </div>
          </div>
        ) : null}
      </div>

      {/* Results header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          {loading ? (
            "Searching…"
          ) : (
            <>
              <strong className="font-bold text-slate-900">{data.pagination.total}</strong> live opportunit{data.pagination.total === 1 ? "y" : "ies"}
              {query.category ? ` in ${categories.find((category) => category.key === query.category)?.name || query.category}` : ""}
              {debouncedQ ? ` matching “${debouncedQ}”` : ""}
            </>
          )}
        </p>
        {data.pagination.pages > 1 ? (
          <p className="text-xs text-slate-500">Page {data.pagination.page} of {data.pagination.pages}</p>
        ) : null}
      </div>

      {loading ? (
        <PageLoader label="Finding opportunities…" />
      ) : error ? (
        <EmptyState
          icon={Compass}
          title="Could not load opportunities"
          description={error}
          action={<Button onClick={load}>Try again</Button>}
        />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No opportunities match these filters"
          description="Try a different keyword, remove a filter, or reset everything to see all live opportunities."
          action={<Button variant="secondary" icon={RotateCcw} onClick={clearAll}>Reset filters</Button>}
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.items.map((item) => (
              <OpportunityCard
                key={item.id}
                item={item}
                categories={categories}
                onToggleSave={toggleSave}
                saving={savingId === item.id}
              />
            ))}
          </div>
          <Pagination page={data.pagination.page} pages={data.pagination.pages} onChange={(next) => { setPage(next); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
        </>
      )}
    </div>
  );
}
