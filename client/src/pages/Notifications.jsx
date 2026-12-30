import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  BellRing,
  Bookmark,
  Briefcase,
  CheckCheck,
  ClipboardList,
  Info,
  Sparkles,
  Trash2,
  UserRound,
  Video,
} from "lucide-react";
import api, { getErrorMessage } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { cx, timeAgo } from "../lib/format.js";
import { NOTIFICATION_META } from "../lib/constants.js";
import { Button, EmptyState, PageLoader, Pagination, SectionHeading } from "../components/ui.jsx";

const TYPE_ICONS = {
  deadline_reminder: BellRing,
  new_match: Sparkles,
  application_followup: ClipboardList,
  interview: Video,
  custom_reminder: Bell,
  account: UserRound,
  system: Info,
};

const TYPE_TONES = {
  deadline_reminder: "bg-rose-50 text-rose-600",
  new_match: "bg-brand-50 text-brand-600",
  application_followup: "bg-amber-50 text-amber-700",
  interview: "bg-violet-50 text-violet-600",
  custom_reminder: "bg-orange-50 text-orange-600",
  account: "bg-slate-100 text-slate-600",
  system: "bg-slate-100 text-slate-600",
};

const FILTERS = [
  { value: "all", label: "All notifications" },
  { value: "unread", label: "Unread only" },
];

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { setUnreadCount } = useAuth();
  const { toast } = useToast();
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], unreadCount: 0, pagination: { page: 1, pages: 1, total: 0 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [markingAll, setMarkingAll] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError("");
      try {
        const params = { page, limit: 12 };
        if (filter === "unread") params.unread = "true";
        const { data: result } = await api.get("/notifications", { params });
        setData(result);
        setUnreadCount(result.unreadCount || 0);
      } catch (err) {
        setError(getErrorMessage(err, "Could not load notifications."));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [page, filter, setUnreadCount]
  );

  useEffect(() => {
    load();
  }, [load]);

  const changeFilter = (value) => {
    setFilter(value);
    setPage(1);
  };

  const open = async (notification) => {
    if (!notification.read) {
      setBusyId(notification.id);
      try {
        const { data: result } = await api.post(`/notifications/${notification.id}/read`);
        setData((current) => ({
          ...current,
          unreadCount: result.unreadCount,
          items: current.items.map((item) => (item.id === notification.id ? result.notification : item)),
        }));
        setUnreadCount(result.unreadCount);
      } catch (err) {
        toast.error(getErrorMessage(err));
      } finally {
        setBusyId(null);
      }
    }
    const link = notification.link;
    if (link) {
      if (link.startsWith("http")) window.open(link, "_blank", "noopener,noreferrer");
      else navigate(link);
    }
  };

  const markRead = async (notification, event) => {
    event.stopPropagation();
    if (notification.read) return;
    setBusyId(notification.id);
    try {
      const { data: result } = await api.post(`/notifications/${notification.id}/read`);
      setData((current) => ({
        ...current,
        unreadCount: result.unreadCount,
        items: filter === "unread"
          ? current.items.filter((item) => item.id !== notification.id)
          : current.items.map((item) => (item.id === notification.id ? result.notification : item)),
      }));
      setUnreadCount(result.unreadCount);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const markAll = async () => {
    setMarkingAll(true);
    try {
      await api.post("/notifications/read-all");
      setUnreadCount(0);
      toast.success("All notifications marked as read.");
      if (filter === "unread") load();
      else {
        setData((current) => ({
          ...current,
          unreadCount: 0,
          items: current.items.map((item) => ({ ...item, read: true, readAt: item.readAt || new Date().toISOString() })),
        }));
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setMarkingAll(false);
    }
  };

  const remove = async (notification, event) => {
    event.stopPropagation();
    setBusyId(notification.id);
    try {
      const { data: result } = await api.delete(`/notifications/${notification.id}`);
      setData((current) => ({
        ...current,
        unreadCount: result.unreadCount,
        items: current.items.filter((item) => item.id !== notification.id),
        pagination: { ...current.pagination, total: Math.max(0, current.pagination.total - 1) },
      }));
      setUnreadCount(result.unreadCount);
      toast.info("Notification deleted.");
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeading
        title="Notification Center"
        description="Deadline reminders, interview alerts, new-match alerts and account updates. Click a notification to jump straight to what needs attention."
        action={
          <Button variant="secondary" icon={CheckCheck} onClick={markAll} loading={markingAll} disabled={data.unreadCount === 0}>
            Mark all as read
          </Button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5">
          {FILTERS.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => changeFilter(item.value)}
              className={cx(
                "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition",
                filter === item.value ? "bg-brand-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"
              )}
            >
              {item.label}
              {item.value === "unread" && data.unreadCount > 0 ? (
                <span className={cx("rounded-md px-1.5 py-0.5 text-[10px] font-bold", filter === item.value ? "bg-white/20 text-white" : "bg-brand-100 text-brand-700")}>
                  {data.unreadCount}
                </span>
              ) : null}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-500">
          {data.unreadCount > 0 ? `${data.unreadCount} unread notification${data.unreadCount === 1 ? "" : "s"}` : "You're all caught up"}
        </p>
      </div>

      {loading ? (
        <PageLoader label="Loading notifications…" />
      ) : error ? (
        <EmptyState icon={Bell} title="Could not load notifications" description={error} action={<Button onClick={() => load()}>Try again</Button>} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={filter === "unread" ? CheckCheck : Bell}
          title={filter === "unread" ? "No unread notifications" : "No notifications yet"}
          description={
            filter === "unread"
              ? "You've read everything. Switch to “All notifications” to see your history."
              : "Save opportunities and track applications to start receiving deadline, interview and new-match alerts here."
          }
          action={
            filter === "unread" ? (
              <Button variant="secondary" onClick={() => changeFilter("all")}>Show all notifications</Button>
            ) : (
              <Button onClick={() => navigate("/discover")}>Discover opportunities</Button>
            )
          }
        />
      ) : (
        <>
          <ul className="card divide-y divide-slate-100 overflow-hidden">
            {data.items.map((notification) => {
              const meta = NOTIFICATION_META[notification.type] || NOTIFICATION_META.system;
              const Icon = TYPE_ICONS[notification.type] || Info;
              return (
                <li
                  key={notification.id}
                  onClick={() => open(notification)}
                  className={cx(
                    "group flex cursor-pointer items-start gap-3.5 px-4 py-4 transition sm:px-5",
                    notification.read ? "bg-white hover:bg-slate-50" : "bg-brand-50/40 hover:bg-brand-50/70",
                    busyId === notification.id && "opacity-60"
                  )}
                >
                  <span className={cx("mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", TYPE_TONES[notification.type] || TYPE_TONES.system)}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {!notification.read ? <span className="h-2 w-2 shrink-0 rounded-full bg-brand-600" aria-label="Unread" /> : null}
                      <p className={cx("text-sm leading-snug", notification.read ? "font-semibold text-slate-700" : "font-bold text-slate-900")}>
                        {notification.title}
                      </p>
                      <span className={cx("chip", `bg-${meta.tone}-50`, "bg-slate-100 text-slate-600")}>{meta.label}</span>
                    </div>
                    {notification.message ? <p className="mt-1 text-sm leading-relaxed text-slate-600">{notification.message}</p> : null}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                      <span>{timeAgo(notification.createdAt)}</span>
                      {notification.email ? (
                        <span>
                          Email: <span className="capitalize">{notification.emailStatus}</span>
                        </span>
                      ) : null}
                      {notification.link ? <span className="font-semibold text-brand-600">Open →</span> : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {!notification.read ? (
                      <button
                        type="button"
                        onClick={(event) => markRead(notification, event)}
                        disabled={busyId === notification.id}
                        className="rounded-lg p-2 text-slate-400 transition hover:bg-white hover:text-brand-600"
                        title="Mark as read"
                        aria-label="Mark as read"
                      >
                        <CheckCheck className="h-4 w-4" />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={(event) => remove(notification, event)}
                      disabled={busyId === notification.id}
                      className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                      title="Delete notification"
                      aria-label="Delete notification"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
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
    </div>
  );
}
