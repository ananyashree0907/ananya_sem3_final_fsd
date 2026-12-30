import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  BellRing,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Pencil,
  Plus,
  Video,
} from "lucide-react";
import api, { getErrorMessage } from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import { cx, formatDateTime, formatTime, istDateKey } from "../lib/format.js";
import ReminderModal from "../components/ReminderModal.jsx";
import { Button, EmptyState, PageLoader, SectionHeading } from "../components/ui.jsx";

const VIEWS = [
  { value: "month", label: "Month" },
  { value: "week", label: "Week" },
  { value: "day", label: "Day" },
];

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const EVENT_TYPE_META = {
  deadline: { label: "Deadline", icon: Clock, tone: "bg-rose-50 text-rose-600" },
  interview: { label: "Interview", icon: Video, tone: "bg-violet-50 text-violet-600" },
  follow_up: { label: "Follow-up", icon: BellRing, tone: "bg-teal-50 text-teal-600" },
  custom: { label: "Reminder", icon: BellRing, tone: "bg-amber-50 text-amber-600" },
};

// ── IST date-key helpers (calendar grid math done in UTC so DST never shifts a day) ──

function keyToUtc(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function utcToKey(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDaysKey(key, days) {
  const date = keyToUtc(key);
  date.setUTCDate(date.getUTCDate() + days);
  return utcToKey(date);
}

function addMonthsKey(key, months) {
  const [y, m, d] = key.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return utcToKey(target);
}

function mondayIndex(key) {
  return (keyToUtc(key).getUTCDay() + 6) % 7;
}

function monthGridKeys(anchorKey) {
  const [y, m] = anchorKey.split("-").map(Number);
  const firstKey = `${y}-${String(m).padStart(2, "0")}-01`;
  const startKey = addDaysKey(firstKey, -mondayIndex(firstKey));
  return Array.from({ length: 42 }, (_, index) => addDaysKey(startKey, index));
}

function weekKeys(anchorKey) {
  const startKey = addDaysKey(anchorKey, -mondayIndex(anchorKey));
  return Array.from({ length: 7 }, (_, index) => addDaysKey(startKey, index));
}

const monthTitleFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", month: "long", year: "numeric" });
const shortDateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });
const longDateFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });
const dayNumberFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric" });
const weekdayShortFmt = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });

export default function CalendarPage() {
  const { toast } = useToast();
  const todayKey = useMemo(() => istDateKey(new Date()), []);
  const [view, setView] = useState("month");
  const [anchorKey, setAnchorKey] = useState(todayKey);
  const [selectedKey, setSelectedKey] = useState(todayKey);
  const [events, setEvents] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reminderModal, setReminderModal] = useState({ open: false, reminder: null });

  const range = useMemo(() => {
    if (view === "month") {
      const keys = monthGridKeys(anchorKey);
      return { startKey: keys[0], endKey: keys[keys.length - 1] };
    }
    if (view === "week") {
      const keys = weekKeys(anchorKey);
      return { startKey: keys[0], endKey: keys[6] };
    }
    return { startKey: anchorKey, endKey: anchorKey };
  }, [view, anchorKey]);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const start = new Date(`${range.startKey}T00:00:00+05:30`).toISOString();
      const end = new Date(`${range.endKey}T23:59:59.999+05:30`).toISOString();
      const { data } = await api.get("/calendar", { params: { start, end } });
      setEvents(data.events || []);
    } catch (err) {
      setError(getErrorMessage(err, "Could not load your calendar."));
    } finally {
      setLoading(false);
    }
  }, [range.startKey, range.endKey]);

  const loadReminders = useCallback(async () => {
    try {
      const { data } = await api.get("/reminders");
      setReminders((data.items || []).filter((reminder) => reminder.type === "custom"));
    } catch {
      // non-critical; the grid still works without the custom reminder list
    }
  }, []);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  useEffect(() => {
    loadReminders();
  }, [loadReminders]);

  const grouped = useMemo(() => {
    const map = new Map();
    for (const event of events) {
      const key = istDateKey(event.date);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(event);
    }
    for (const list of map.values()) {
      list.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    }
    return map;
  }, [events]);

  const title = useMemo(() => {
    if (view === "month") return monthTitleFmt.format(keyToUtc(`${anchorKey.slice(0, 7)}-01`));
    if (view === "week") {
      const keys = weekKeys(anchorKey);
      const first = keyToUtc(keys[0]);
      const last = keyToUtc(keys[6]);
      if (first.getUTCFullYear() !== last.getUTCFullYear() || first.getUTCMonth() !== last.getUTCMonth()) {
        return `${shortDateFmt.format(first)} – ${shortDateFmt.format(last)}, ${last.getUTCFullYear()}`;
      }
      return `${shortDateFmt.format(first)} – ${shortDateFmt.format(last)}, ${last.getUTCFullYear()}`;
    }
    return longDateFmt.format(keyToUtc(anchorKey));
  }, [view, anchorKey]);

  const navigate = (direction) => {
    setAnchorKey((current) => {
      if (view === "month") return addMonthsKey(current, direction);
      if (view === "week") return addDaysKey(current, direction * 7);
      return addDaysKey(current, direction);
    });
    setSelectedKey((current) => {
      if (view === "month") return current;
      if (view === "week") return current;
      return addDaysKey(current, direction);
    });
  };

  const goToday = () => {
    const nowKey = istDateKey(new Date());
    setAnchorKey(nowKey);
    setSelectedKey(nowKey);
  };

  const changeView = (nextView) => {
    setView(nextView);
    if (nextView === "day") setAnchorKey(selectedKey || todayKey);
    if (nextView === "week") setAnchorKey(selectedKey || todayKey);
  };

  const openNewReminder = (dateKey = null) => {
    setReminderModal({ open: true, reminder: null, dateKey });
  };

  const pendingCustom = reminders.filter((reminder) => reminder.status === "pending");
  const selectedEvents = grouped.get(selectedKey) || [];

  const renderEventChip = (event, compact = true) => (
    <Link
      key={event.id}
      to={event.link || "/calendar"}
      onClick={(clickEvent) => clickEvent.stopPropagation()}
      title={`${formatTime(event.date)} · ${event.title}`}
      className={cx(
        "flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-left transition hover:brightness-95",
        compact ? "text-[11px]" : "px-3 py-2 text-xs"
      )}
      style={{ backgroundColor: `${event.color || "#4f46e5"}14`, color: event.color || "#4f46e5" }}
    >
      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: event.color || "#4f46e5" }} />
      <span className="shrink-0 font-bold opacity-80">{formatTime(event.date)}</span>
      <span className="truncate font-semibold text-slate-700">{event.title}</span>
    </Link>
  );

  return (
    <div className="space-y-6">
      <SectionHeading
        title="Calendar"
        description="Deadlines for saved opportunities, application deadlines, interviews and follow-ups, plus your own reminders — all in IST (Asia/Kolkata)."
        action={
          <Button icon={Plus} onClick={() => openNewReminder()}>
            New reminder
          </Button>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        {/* Calendar card */}
        <section className="card overflow-hidden">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => navigate(-1)} className="btn btn-secondary btn-icon" aria-label="Previous">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => navigate(1)} className="btn btn-secondary btn-icon" aria-label="Next">
                <ChevronRight className="h-4 w-4" />
              </button>
              <Button variant="secondary" size="sm" onClick={goToday} className="ml-1">
                Today
              </Button>
            </div>
            <h2 className="order-first w-full text-base font-extrabold text-slate-900 sm:order-none sm:w-auto">{title}</h2>
            <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1">
              {VIEWS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => changeView(item.value)}
                  className={cx(
                    "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                    view === item.value ? "bg-white text-brand-700 shadow-sm" : "text-slate-500 hover:text-slate-800"
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <PageLoader label="Loading calendar…" />
          ) : error ? (
            <div className="p-6">
              <EmptyState icon={CalendarDays} title="Could not load calendar" description={error} action={<Button onClick={loadEvents}>Try again</Button>} />
            </div>
          ) : view === "month" ? (
            <div className="animate-fade-up">
              <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/70">
                {WEEKDAY_LABELS.map((label) => (
                  <div key={label} className="px-1 py-2 text-center text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <span className="hidden sm:inline">{label}</span>
                    <span className="sm:hidden">{label[0]}</span>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {monthGridKeys(anchorKey).map((key, index) => {
                  const inMonth = key.slice(0, 7) === anchorKey.slice(0, 7);
                  const isToday = key === todayKey;
                  const isSelected = key === selectedKey;
                  const dayEvents = grouped.get(key) || [];
                  return (
                    <div
                      role="button"
                      tabIndex={0}
                      key={key}
                      onClick={() => setSelectedKey(key)}
                      onKeyDown={(keyboardEvent) => {
                        if (keyboardEvent.key === "Enter" || keyboardEvent.key === " ") {
                          keyboardEvent.preventDefault();
                          setSelectedKey(key);
                        }
                      }}
                      className={cx(
                        "relative flex min-h-[92px] cursor-pointer flex-col gap-1 border-b border-r border-slate-100 p-1.5 text-left align-top transition focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 sm:min-h-[112px] sm:p-2",
                        index % 7 === 6 && "border-r-0",
                        index >= 35 && "border-b-0",
                        inMonth ? "bg-white hover:bg-slate-50/80" : "bg-slate-50/50 hover:bg-slate-50",
                        isSelected && "bg-brand-50/60 ring-1 ring-inset ring-brand-400 hover:bg-brand-50/60"
                      )}
                      aria-label={`${key}${dayEvents.length ? `, ${dayEvents.length} events` : ""}`}
                      aria-pressed={isSelected}
                    >
                      <span
                        className={cx(
                          "inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold",
                          isToday ? "bg-brand-600 text-white shadow-sm" : inMonth ? "text-slate-700" : "text-slate-400"
                        )}
                      >
                        {dayNumberFmt.format(keyToUtc(key))}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        {dayEvents.slice(0, 2).map((event) => renderEventChip(event))}
                        {dayEvents.length > 2 ? (
                          <span className="px-1 text-[10px] font-semibold text-slate-500">+{dayEvents.length - 2} more</span>
                        ) : null}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : view === "week" ? (
            <div className="animate-fade-up overflow-x-auto">
              <div className="grid min-w-[760px] grid-cols-7">
                {weekKeys(anchorKey).map((key) => {
                  const isToday = key === todayKey;
                  const dayEvents = grouped.get(key) || [];
                  return (
                    <div key={key} className={cx("min-h-[420px] border-r border-slate-100 last:border-r-0", isToday && "bg-brand-50/30")}>
                      <button
                        type="button"
                        onClick={() => setSelectedKey(key)}
                        className={cx("flex w-full flex-col items-center gap-0.5 border-b border-slate-100 px-2 py-3 transition hover:bg-slate-50", key === selectedKey && "bg-brand-50/70")}
                      >
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{weekdayShortFmt.format(keyToUtc(key)).split(",")[0]}</span>
                        <span className={cx("flex h-8 w-8 items-center justify-center rounded-full text-sm font-extrabold", isToday ? "bg-brand-600 text-white" : "text-slate-800")}>
                          {dayNumberFmt.format(keyToUtc(key))}
                        </span>
                      </button>
                      <div className="space-y-1.5 p-1.5 sm:p-2">
                        {dayEvents.length > 0 ? (
                          dayEvents.map((event) => (
                            <div key={event.id} className="space-y-1">
                              {renderEventChip(event, false)}
                              <p className="truncate px-1 text-[10px] text-slate-500" title={event.subtitle}>{event.subtitle}</p>
                            </div>
                          ))
                        ) : (
                          <button type="button" onClick={() => openNewReminder(key)} className="w-full rounded-lg border border-dashed border-slate-200 px-2 py-3 text-center text-[11px] text-slate-400 transition hover:border-brand-300 hover:text-brand-600">
                            + Add reminder
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="animate-fade-up p-4 sm:p-6">
              {selectedEvents.length > 0 ? (
                <ul className="space-y-3">
                  {selectedEvents.map((event) => {
                    const meta = EVENT_TYPE_META[event.type] || EVENT_TYPE_META.custom;
                    const Icon = meta.icon;
                    return (
                      <li key={event.id} className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-4">
                        <span className={cx("flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl text-[11px] font-extrabold", meta.tone)}>
                          <Icon className="h-5 w-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="chip bg-slate-100 text-slate-600">{meta.label}</span>
                            <span className="text-xs font-bold text-slate-700"><Clock className="mr-1 inline h-3.5 w-3.5 text-slate-400" />{formatTime(event.date)} IST</span>
                          </div>
                          <p className="mt-1.5 text-base font-bold text-slate-900">{event.title}</p>
                          <p className="mt-0.5 text-sm text-slate-500">{event.subtitle}</p>
                        </div>
                        <Link to={event.link || "/calendar"} className="btn btn-secondary btn-sm shrink-0">Open</Link>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 px-6 py-14 text-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                    <CalendarDays className="h-6 w-6" />
                  </span>
                  <p className="mt-3 text-sm font-bold text-slate-800">Nothing scheduled on this day</p>
                  <p className="mt-1 max-w-sm text-xs text-slate-500">Save opportunities with deadlines, add interview or follow-up dates in My Applications, or create a custom reminder.</p>
                  <Button size="sm" icon={Plus} className="mt-4" onClick={() => openNewReminder(anchorKey)}>
                    Add reminder for this day
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3 text-[11px] font-medium text-slate-500">
            {[
              { label: "Deadline", color: "#e11d48" },
              { label: "Interview", color: "#7c3aed" },
              { label: "Follow-up", color: "#0d9488" },
              { label: "Custom reminder", color: "#f59e0b" },
              { label: "Category colour = saved opportunity", color: "#4f46e5" },
            ].map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                {item.label}
              </span>
            ))}
          </div>
        </section>

        {/* Sidebar */}
        <aside className="space-y-5">
          {view === "month" ? (
            <section className="card overflow-hidden">
              <div className="border-b border-slate-100 px-5 py-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Selected day</p>
                <h3 className="mt-0.5 text-base font-extrabold text-slate-900">{longDateFmt.format(keyToUtc(selectedKey))}</h3>
                <p className="text-xs text-slate-500">{selectedEvents.length === 0 ? "No events" : `${selectedEvents.length} event${selectedEvents.length === 1 ? "" : "s"}`}</p>
              </div>
              {selectedEvents.length > 0 ? (
                <ul className="max-h-[360px] divide-y divide-slate-100 overflow-y-auto">
                  {selectedEvents.map((event) => {
                    const meta = EVENT_TYPE_META[event.type] || EVENT_TYPE_META.custom;
                    const Icon = meta.icon;
                    return (
                      <li key={event.id}>
                        <Link to={event.link || "/calendar"} className="flex items-start gap-3 px-5 py-3.5 transition hover:bg-slate-50">
                          <span className={cx("mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", meta.tone)}>
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-slate-800">{event.title}</p>
                            <p className="truncate text-xs text-slate-500">{event.subtitle}</p>
                            <p className="mt-0.5 text-[11px] font-bold text-slate-500">{formatTime(event.date)} IST</p>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="px-5 py-6 text-center">
                  <p className="text-xs leading-relaxed text-slate-500">A clear day. Use it to work on an application or add your own reminder.</p>
                </div>
              )}
              <div className="border-t border-slate-100 p-3">
                <Button variant="secondary" size="sm" icon={Plus} className="w-full" onClick={() => openNewReminder(selectedKey)}>
                  Add reminder on this day
                </Button>
              </div>
            </section>
          ) : null}

          {/* Custom reminders list */}
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Your custom reminders</h3>
                <p className="text-xs text-slate-500">{pendingCustom.length} upcoming / pending</p>
              </div>
              <Button variant="ghost" size="sm" icon={Plus} onClick={() => openNewReminder()} aria-label="New reminder" />
            </div>
            {reminders.length > 0 ? (
              <ul className="max-h-[380px] divide-y divide-slate-100 overflow-y-auto">
                {reminders
                  .slice()
                  .sort((a, b) => {
                    if (a.status === "pending" && b.status !== "pending") return -1;
                    if (b.status === "pending" && a.status !== "pending") return 1;
                    return new Date(a.remindAt).getTime() - new Date(b.remindAt).getTime();
                  })
                  .map((reminder) => (
                    <li key={reminder.id} className="flex items-start gap-3 px-5 py-3">
                      <span className={cx("mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", reminder.status === "pending" ? "bg-amber-50 text-amber-600" : reminder.status === "sent" ? "bg-emerald-50 text-emerald-600" : "bg-slate-100 text-slate-400")}>
                        <BellRing className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className={cx("truncate text-sm font-semibold", reminder.status === "pending" ? "text-slate-800" : "text-slate-500 line-through")}>{reminder.title}</p>
                        <p className="truncate text-xs text-slate-500">{formatDateTime(reminder.remindAt)}</p>
                        <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">{reminder.status}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReminderModal({ open: true, reminder })}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-brand-600"
                        aria-label={`Edit reminder ${reminder.title}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
              </ul>
            ) : (
              <div className="px-5 py-7 text-center">
                <p className="text-xs leading-relaxed text-slate-500">No custom reminders yet. Create one for a test, a portfolio task or a personal deadline.</p>
                <Button size="sm" variant="secondary" icon={Plus} className="mt-3" onClick={() => openNewReminder()}>
                  New reminder
                </Button>
              </div>
            )}
          </section>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-500">
            <p className="font-bold text-slate-700">About deadlines &amp; reminders</p>
            <p className="mt-1">
              Saved opportunities and tracked applications show their deadlines automatically. Automatic reminders (7, 3, 1 and 0 days before) are configured in{" "}
              <Link to="/settings" className="link">Profile &amp; Settings</Link>.
            </p>
          </div>
        </aside>
      </div>

      <ReminderModal
        open={reminderModal.open}
        reminder={reminderModal.reminder}
        onClose={() => setReminderModal({ open: false, reminder: null })}
        onSaved={() => {
          loadReminders();
          loadEvents();
        }}
        onDeleted={() => {
          loadReminders();
          loadEvents();
        }}
      />
    </div>
  );
}
