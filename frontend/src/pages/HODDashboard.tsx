import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useStore } from "../store";
import { useUrlTab } from "../lib/useUrlTab";
import ApprovalsPage from "./ApprovalsPage";
import DashShell from "../components/DashShell";
import { INSTITUTE_TABS, type InstituteTab } from "../lib/instituteTabs";
import { InstituteContent } from "./InstituteManagement";
import InstituteOverview from "./InstituteOverview";
import NotificationList from "./NotificationList";
import ProfilePage from "./ProfilePage";
import ResultAnalysis from "./ResultAnalysis";
import AlertsPage from "./AlertsPage";
import ServicesPage from "./ServicesPage";
import HelpdeskPage from "./HelpdeskPage";
import HodTeachers from "./HodTeachers";

export default function HODDashboard() {
  const { token } = useStore();
  const [tab, setTab] = useUrlTab<string>("/hod", "overview");
  const t = token ?? "";
  const pendingQ = useQuery({ queryKey: ["/users/pending", t], queryFn: () => api("/users/pending", t), enabled: !!t });
  const queueQ = useQuery({ queryKey: ["/services/queue", t], queryFn: () => api("/services/queue", t), enabled: !!t });
  const ticketsQ = useQuery({ queryKey: ["/helpdesk/stats", t], queryFn: () => api("/helpdesk/stats", t), enabled: !!t });
  const isInstituteTab = (INSTITUTE_TABS as { key: string }[]).some((x) => x.key === tab);

  const nav = [
    { key: "overview", label: "Overview", group: "Main" },
    { key: "approvals", label: "Approvals", badge: (pendingQ.data ?? []).length || undefined, group: "Main" },
    ...INSTITUTE_TABS.map((x) => ({ key: x.key as string, label: x.label, group: "Institute Setup" })),
    { key: "hod-teachers", label: "Teachers", group: "Main" },
    { key: "result-analysis", label: "Result Analysis", group: "Main" },
    { key: "alerts", label: "Alerts", group: "Main" },
    { key: "services", label: "Services Inbox", badge: (queueQ.data ?? []).length || undefined, group: "Main" },
    { key: "notifications", label: "Notifications", group: "Support" },
    { key: "helpdesk", label: "Helpdesk", badge: (ticketsQ.data?.open_total as number | undefined) || undefined, group: "Support" },
    { key: "profile", label: "Profile & Settings", group: "Support" },
  ];

  return (
    <DashShell roleLabel="HOD" nav={nav} active={tab} onNav={setTab} footer="GradeForge v0.1.0 · HOD">
      {tab === "overview" && (
        <>
          <div className="rounded-2xl p-5 text-white shadow-lg shadow-indigo-900/25 transition hover:shadow-xl hover:-translate-y-0.5 duration-200" style={{ background: "linear-gradient(120deg,#1E2A78 0%,#31439f 55%,#4f46e5 110%)" }}>
            <h1 className="text-xl font-bold">Department Overview</h1>
            <p className="text-xs text-indigo-100/85 mt-1">Enrolment, performance and activity across your department.</p>
          </div>
          <InstituteOverview token={t} />
        </>
      )}
      {isInstituteTab && <InstituteContent tab={tab as InstituteTab} />}
      {tab === "notifications" && (
        <>
          <h1 className="text-xl font-bold text-gray-900">Notifications</h1>
          <NotificationList token={t} />
        </>
      )}
      {tab === "approvals" && <ApprovalsPage token={t} />}
      {tab === "result-analysis" && <ResultAnalysis token={t} />}
      {tab === "alerts" && <AlertsPage token={t} />}
      {tab === "services" && <ServicesPage token={t} />}
      {tab === "helpdesk" && <HelpdeskPage token={t} />}
      {tab === "hod-teachers" && <HodTeachers token={t} />}
      {tab === "profile" && <ProfilePage token={t} />}
    </DashShell>
  );
}
