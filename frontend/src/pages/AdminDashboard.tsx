import { useQuery } from "@tanstack/react-query";
import { useStore } from "../store";
import { api } from "../lib/api";
import DashShell from "../components/DashShell";
import { INSTITUTE_TABS, type InstituteTab } from "../lib/instituteTabs";
import { InstituteContent } from "./InstituteManagement";
import InstituteOverview from "./InstituteOverview";
import NotificationList from "./NotificationList";
import ProfilePage from "./ProfilePage";
import UserManagement from "./UserManagement";
import AlertsPage from "./AlertsPage";
import ServicesPage from "./ServicesPage";
import HelpdeskPage from "./HelpdeskPage";
import { SecurityAuditPage, StructurePage, SystemHealthPage } from "./AdminPages";
import ApprovalsPage from "./ApprovalsPage";
import AdminMessages from "./AdminMessages";
import { useUrlTab } from "../lib/useUrlTab";

function HealthCard({ token }: { token: string }) {
  const health = useQuery({ queryKey: ["health"], queryFn: () => api("/health"), enabled: !!token });
  const users = useQuery({ queryKey: ["/users?include_inactive=true", token], queryFn: () => api("/users?include_inactive=true", token ?? ""), enabled: !!token });
  const list: any[] = users.data ?? [];
  const byRole = (r: string) => list.filter((u) => u.role === r && u.is_active).length;
  const inactive = list.filter((u) => !u.is_active).length;
  return (
    <section className="bg-white border rounded-2xl p-5 shadow-xs">
      <div className="gf-row" style={{ justifyContent: "space-between" }}>
        <h2 className="text-sm font-bold text-gray-900">System health</h2>
        <span
          className="text-[11px] px-2.5 py-1 rounded-full font-semibold"
          style={{ background: health.data ? "#dcfce7" : "#f3f4f6", color: health.data ? "#15803d" : "#6b7280" }}
        >
          ● API {health.data ? `online (${health.data.db ?? "db ok"})` : "…"}
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mt-3 text-center">
        {[
          { l: "Students", v: byRole("student") },
          { l: "Instructors", v: byRole("instructor") },
          { l: "HODs", v: byRole("hod") },
          { l: "Admins", v: byRole("admin") },
          { l: "Deactivated", v: inactive },
        ].map((c) => (
          <div key={c.l} style={{ background: "var(--bg)", borderRadius: "0.7rem", padding: "0.6rem" }}>
            <div className="text-lg font-bold text-gray-900">{users.data ? c.v : "…"}</div>
            <div className="text-[11px] text-gray-500">{c.l}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function AdminDashboard() {
  const { token } = useStore();
  const [tab, setTab] = useUrlTab<string>("/admin", "overview");
  const t = token ?? "";
  const pendingQ = useQuery({ queryKey: ["/users?approval_status=pending", t], queryFn: () => api("/users?approval_status=pending", t), enabled: !!t });
  const queueQ = useQuery({ queryKey: ["/services/queue", t], queryFn: () => api("/services/queue", t), enabled: !!t });
  const pendingCount: number = (pendingQ.data ?? []).length;
  const queueCount: number = (queueQ.data ?? []).length;
  const ticketsQ = useQuery({ queryKey: ["/helpdesk/stats", t], queryFn: () => api("/helpdesk/stats", t), enabled: !!t });
  const messagesQ = useQuery({ queryKey: ["/admin/contact-messages", t], queryFn: () => api("/admin/contact-messages", t), enabled: !!t });
  const newMessages = (((messagesQ.data ?? []) as any[]).filter((m) => m.status === "new").length) || undefined;
  const isInstituteTab = (INSTITUTE_TABS as { key: string }[]).some((x) => x.key === tab);
  const nav = [
    { key: "overview", label: "Overview", group: "Main" },
    { key: "users", label: "Users", group: "Main" },
    { key: "approvals", label: "Approvals", badge: pendingCount || undefined, group: "Main" },
    { key: "messages", label: "Messages", badge: newMessages, group: "Main" },
    { key: "structure", label: "University Structure", group: "Main" },
    { key: "analytics", label: "Institute Analytics", group: "Main" },
    { key: "alerts", label: "Alerts", group: "Main" },
    { key: "services", label: "Services", badge: queueCount || undefined, group: "Main" },
    ...INSTITUTE_TABS.map((x) => ({ key: x.key as string, label: x.label, group: "Institute Setup" })),
    { key: "security", label: "Security Audit", group: "Main" },
    { key: "health", label: "System Health", group: "Main" },
    { key: "notifications", label: "Notifications", group: "Support" },
    { key: "helpdesk", label: "Helpdesk", badge: (ticketsQ.data?.open_total as number | undefined) || undefined, group: "Support" },
    { key: "profile", label: "Profile & Settings", group: "Support" },
  ];
  return (
    <DashShell roleLabel="Admin" nav={nav} active={tab} onNav={setTab} footer="GradeForge v0.1.0 · Admin">
      {tab === "overview" && (
        <>
          <div className="rounded-2xl p-5 text-white shadow-lg shadow-indigo-900/25 transition hover:shadow-xl hover:-translate-y-0.5 duration-200" style={{ background: "linear-gradient(120deg,#1E2A78 0%,#31439f 55%,#4f46e5 110%)" }}>
            <h1 className="text-xl font-bold">Institute Overview</h1>
            <p className="text-xs text-indigo-100/85 mt-1">University-wide health, people and performance.</p>
          </div>
          <HealthCard token={t} />
          <InstituteOverview token={t} />
        </>
      )}
      {isInstituteTab && <InstituteContent tab={tab as InstituteTab} />}
      {tab === "approvals" && <ApprovalsPage token={t} />}
      {tab === "messages" && <AdminMessages token={t} />}
      {tab === "users" && <UserManagement token={t} />}
      {tab === "alerts" && <AlertsPage token={t} />}
      {tab === "services" && <ServicesPage token={t} />}
      {tab === "helpdesk" && <HelpdeskPage token={t} />}
      {tab === "notifications" && (
        <>
          <h1 className="text-xl font-bold text-gray-900">Notifications</h1>
          <NotificationList token={t} />
        </>
      )}
      {tab === "analytics" && (
        <>
          <h1 className="text-xl font-bold text-gray-900">Institute Analytics</h1>
          <InstituteOverview token={t} />
        </>
      )}
      {tab === "structure" && <StructurePage token={t} />}
      {tab === "security" && <SecurityAuditPage token={t} />}
      {tab === "health" && <SystemHealthPage token={t} />}
      {tab === "profile" && <ProfilePage token={t} />}
    </DashShell>
  );
}
