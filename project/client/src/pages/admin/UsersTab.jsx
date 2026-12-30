import { useCallback, useEffect, useState } from "react";
import { Search, ShieldCheck, UserCheck, UserX } from "lucide-react";
import api, { getErrorMessage } from "../../api/client.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { cx, formatDate, initials, timeAgo } from "../../lib/format.js";
import { Badge, Button, ConfirmDialog, EmptyState, Input, Pagination, PageLoader, Select } from "../../components/ui.jsx";

export default function UsersTab() {
  const { user: currentUser } = useAuth();
  const { toast } = useToast();
  const [data, setData] = useState({ items: [], pagination: { page: 1, pages: 1, total: 0 } });
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [role, setRole] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQ(q), 300);
    return () => window.clearTimeout(timer);
  }, [q]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQ, role]);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError("");
      const params = { page, limit: 15 };
      if (debouncedQ.trim()) params.q = debouncedQ.trim();
      if (role) params.role = role;
      try {
        const { data: result } = await api.get("/admin/users", { params });
        setData(result);
      } catch (err) {
        if (!silent) setError(getErrorMessage(err, "Could not load users."));
        else toast.error(getErrorMessage(err));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [page, debouncedQ, role, toast]
  );

  useEffect(() => {
    load();
  }, [load]);

  const patchUser = async (target, patch, successMessage) => {
    setBusyId(target.id);
    try {
      const { data: result } = await api.patch(`/admin/users/${target.id}`, patch);
      setData((current) => ({
        ...current,
        items: current.items.map((item) => (item.id === target.id ? result.user : item)),
      }));
      toast.success(successMessage);
      if (role && patch.role && patch.role !== role) load(true);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const setActive = async () => {
    if (!confirm) return;
    setConfirming(true);
    await patchUser(confirm, { isActive: !confirm.isActive }, confirm.isActive ? "User deactivated and signed out everywhere." : "User reactivated.");
    setConfirming(false);
    setConfirm(null);
  };

  return (
    <div className="space-y-5">
      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search users by name or email…" className="pl-10" />
        </div>
        <div className="sm:w-48">
          <Select value={role} onChange={(event) => setRole(event.target.value)} aria-label="Filter by role">
            <option value="">All roles</option>
            <option value="user">Users</option>
            <option value="admin">Admins</option>
          </Select>
        </div>
        <p className="shrink-0 text-xs text-slate-500">{data.pagination.total} user{data.pagination.total === 1 ? "" : "s"}</p>
      </div>

      {loading ? (
        <PageLoader label="Loading users…" />
      ) : error ? (
        <EmptyState icon={UserX} title="Could not load users" description={error} action={<Button onClick={() => load()}>Try again</Button>} />
      ) : data.items.length === 0 ? (
        <EmptyState icon={UserX} title="No users match" description="Try a different search term or role filter." />
      ) : (
        <>
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px]">
                <thead className="border-b border-slate-100 bg-slate-50/70">
                  <tr>
                    <th className="table-th">User</th>
                    <th className="table-th">Role</th>
                    <th className="table-th">Status</th>
                    <th className="table-th">Joined</th>
                    <th className="table-th">Last login</th>
                    <th className="table-th text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((item) => {
                    const isSelf = item.id === currentUser?.id;
                    const busy = busyId === item.id;
                    return (
                      <tr key={item.id} className={cx("transition hover:bg-slate-50/60", busy && "opacity-60")}>
                        <td className="table-td">
                          <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-violet-600 text-[11px] font-bold text-white">
                              {initials(item.name, item.email)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-900">
                                {item.name || "Unnamed user"} {isSelf ? <span className="ml-1 text-[10px] font-bold uppercase text-brand-600">You</span> : null}
                              </p>
                              <p className="truncate text-xs text-slate-500">{item.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="table-td">
                          <Select
                            value={item.role}
                            disabled={busy || isSelf}
                            onChange={(event) => patchUser(item, { role: event.target.value }, event.target.value === "admin" ? "User promoted to admin." : "Admin changed to regular user.")}
                            className="min-w-[110px] py-1.5 text-xs"
                            aria-label={`Role for ${item.email}`}
                          >
                            <option value="user">User</option>
                            <option value="admin">Admin</option>
                          </Select>
                        </td>
                        <td className="table-td">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone={item.isActive ? "emerald" : "rose"}>{item.isActive ? "Active" : "Deactivated"}</Badge>
                            {item.isOnboarded ? <Badge tone="slate">Onboarded</Badge> : <Badge tone="amber">Onboarding</Badge>}
                          </div>
                        </td>
                        <td className="table-td whitespace-nowrap text-xs text-slate-500">
                          <p>{formatDate(item.createdAt)}</p>
                          <p className="text-[11px] text-slate-400">{timeAgo(item.createdAt)}</p>
                        </td>
                        <td className="table-td whitespace-nowrap text-xs text-slate-500">{item.lastLoginAt ? timeAgo(item.lastLoginAt) : "Never"}</td>
                        <td className="table-td text-right">
                          <Button
                            variant={item.isActive ? "danger-soft" : "secondary"}
                            size="sm"
                            icon={item.isActive ? UserX : UserCheck}
                            disabled={busy || isSelf}
                            title={isSelf ? "You cannot deactivate your own account" : undefined}
                            onClick={() => (item.isActive ? setConfirm(item) : patchUser(item, { isActive: true }, "User reactivated."))}
                          >
                            {item.isActive ? "Deactivate" : "Reactivate"}
                          </Button>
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
        open={Boolean(confirm)}
        title="Deactivate this user?"
        message={confirm ? `${confirm.email} will be signed out immediately and cannot log in until reactivated. Their saved opportunities, applications and notes are kept.` : ""}
        confirmLabel="Deactivate user"
        danger
        loading={confirming}
        onConfirm={setActive}
        onCancel={() => !confirming && setConfirm(null)}
      />

      <p className="flex items-center gap-1.5 text-xs text-slate-400">
        <ShieldCheck className="h-3.5 w-3.5" /> At least one active admin must always remain. You can&apos;t deactivate or demote your own admin account.
      </p>
    </div>
  );
}
