import { useState } from "react";
import { FileClock, FolderTree, LayoutDashboard, Mail, Megaphone, Radar, ShieldCheck, Tags, Users } from "lucide-react";
import { cx } from "../lib/format.js";
import { SectionHeading } from "../components/ui.jsx";
import OverviewTab from "./admin/OverviewTab.jsx";
import UsersTab from "./admin/UsersTab.jsx";
import OpportunitiesAdminTab from "./admin/OpportunitiesTab.jsx";
import SourcesTab from "./admin/SourcesTab.jsx";
import DiscoveryTab from "./admin/DiscoveryTab.jsx";
import CategoriesTab from "./admin/CategoriesTab.jsx";
import EmailsTab from "./admin/EmailsTab.jsx";
import AuditTab from "./admin/AuditTab.jsx";

const TABS = [
  { value: "overview", label: "Overview", icon: LayoutDashboard },
  { value: "users", label: "Users", icon: Users },
  { value: "opportunities", label: "Opportunities", icon: Radar },
  { value: "sources", label: "Sources", icon: Megaphone },
  { value: "discovery", label: "Discovery logs", icon: FileClock },
  { value: "categories", label: "Categories", icon: FolderTree },
  { value: "emails", label: "Email logs", icon: Mail },
  { value: "audit", label: "Admin activity", icon: ShieldCheck },
];

export default function AdminPage() {
  const [tab, setTab] = useState("overview");

  return (
    <div className="space-y-6">
      <SectionHeading
        title="Admin Dashboard"
        description="Monitor users, opportunities and sources, moderate listings, manage categories and review discovery, email and admin activity logs."
        action={
          <span className="chip bg-slate-900 text-white">
            <ShieldCheck className="h-3.5 w-3.5" /> Admin only
          </span>
        }
      />

      <div className="flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5">
        {TABS.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setTab(item.value)}
            className={cx(
              "inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition sm:text-sm",
              tab === item.value ? "bg-brand-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"
            )}
          >
            <item.icon className="h-4 w-4" />
            {item.label}
          </button>
        ))}
      </div>

      {tab === "overview" ? <OverviewTab onNavigate={setTab} /> : null}
      {tab === "users" ? <UsersTab /> : null}
      {tab === "opportunities" ? <OpportunitiesAdminTab /> : null}
      {tab === "sources" ? <SourcesTab /> : null}
      {tab === "discovery" ? <DiscoveryTab /> : null}
      {tab === "categories" ? <CategoriesTab /> : null}
      {tab === "emails" ? <EmailsTab /> : null}
      {tab === "audit" ? <AuditTab /> : null}

      <p className="text-center text-[11px] text-slate-400">
        <Tags className="mr-1 inline h-3 w-3" /> Admin actions are recorded in the activity log. Secrets (Resend, Gemini, Firebase) live only in environment variables.
      </p>
    </div>
  );
}
