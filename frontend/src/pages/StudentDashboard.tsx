import { useQuery } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";
import { api } from "../lib/api";
import { useStore } from "../store";
import DashShell from "../components/DashShell";
import StudentPortal from "./StudentPortal";
import AttendancePanel from "./AttendancePanel";
import MarksView from "./MarksView";
import PerformanceDashboard from "./PerformanceDashboard";
import NotificationList from "./NotificationList";
import ProfilePage from "./ProfilePage";
import StudentPlacement from "./StudentPlacement";
import ServicesPage from "./ServicesPage";
import HelpdeskPage from "./HelpdeskPage";
import { StudentResults, StudentSubjects } from "./StudentSubjects";
import { StatCard, type StatTone } from "../components/ui";
import { useUrlTab } from "../lib/useUrlTab";

const NAV = [
  { key: "overview", label: "Dashboard", group: "Main" },
  { key: "subjects", label: "My Subjects", group: "Main" },
  { key: "assignments", label: "Assignments", group: "Main" },
  { key: "attendance", label: "Attendance", group: "Main" },
  { key: "marks", label: "Marks", group: "Main" },
  { key: "results", label: "My Results", group: "Main" },
  { key: "performance", label: "Performance", group: "Main" },
  { key: "placement", label: "Placement", group: "Grow" },
  { key: "services", label: "Services", group: "Grow" },
  { key: "helpdesk", label: "Helpdesk", group: "Support" },
  { key: "notifications", label: "Notifications", group: "Support" },
  { key: "profile", label: "Profile & Settings", group: "Support" },
];

type Sub = {
  id: string;
  assignment_name: string;
  status: string;
  submitted_at: string | null;
  evaluation: { score: number | null; flagged: boolean } | null;
};

function RecentEvals({ token }: { token: string }) {
  const mine = useQuery({ queryKey: ["mine", token], queryFn: () => api("/submissions/mine", token ?? ""), enabled: !!token });
  const recent = ((mine.data ?? []) as Sub[])
    .filter((s) => (s.status === "DONE" || s.status === "PUBLISHED") && s.evaluation?.score != null)
    .sort((a, b) => (b.submitted_at ?? "").localeCompare(a.submitted_at ?? ""))
    .slice(0, 3);
  return (
    <section className="bg-white border rounded-2xl p-5 shadow-xs">
      <h2 className="text-sm font-bold text-gray-900 mb-3">Recent evaluations</h2>
      {recent.length === 0 ? (
        <p className="text-xs text-gray-400">No published evaluations yet — check the Assignments tab.</p>
      ) : (
        <div className="space-y-2">
          {recent.map((s) => (
            <div key={s.id} className="gf-row text-xs" style={{ justifyContent: "space-between", background: "#f8fafc", borderRadius: "0.7rem", padding: "0.6rem 0.8rem" }}>
              <span className="font-medium text-gray-900 truncate">{s.assignment_name}</span>
              <span className="gf-row" style={{ gap: "0.4rem" }}>
                {s.evaluation?.flagged && (
                  <span className="font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200" style={{ fontSize: 10 }}>
                    reviewed
                  </span>
                )}
                <span className="font-bold text-gray-900">{s.evaluation?.score}/100</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function SubjectCards({ token }: { token: string }) {
  const enrollments = useQuery({ queryKey: ["/institute/student-enrollments", token], queryFn: () => api("/institute/student-enrollments", token ?? ""), enabled: !!token });
  const pairs = useQuery({ queryKey: ["/institute/teacher-subjects", token], queryFn: () => api("/institute/teacher-subjects", token ?? ""), enabled: !!token });
  const marks = useQuery({ queryKey: ["/marks/mine", token], queryFn: () => api("/marks/mine", token ?? ""), enabled: !!token });
  const summary = useQuery({ queryKey: ["/attendance/summary", token], queryFn: () => api("/attendance/summary", token ?? ""), enabled: !!token });

  const myDivs = new Set(((enrollments.data ?? []) as any[]).map((e) => e.division_id).filter(Boolean));
  const myPairs = ((pairs.data ?? []) as any[]).filter((p) => myDivs.has(p.division_id));
  const marksBySubj = new Map(((marks.data?.subjects ?? []) as any[]).map((s: any) => [s.subject_id, s.pct]));
  const attBySubj = new Map((((summary.data as any)?.subjects ?? []) as any[]).map((s: any) => [s.subject_id, s.pct]));

  return (
    <section className="bg-white border rounded-2xl p-5 shadow-xs">
      <h2 className="text-sm font-bold text-gray-900 mb-3">My subjects</h2>
      {myPairs.length === 0 ? (
        <p className="text-xs text-gray-400">No subjects linked yet — enrolment appears after onboarding or HOD enrolment.</p>
      ) : (
        <div className="grid grid-cols-1 gap-2">
          {myPairs.map((p: any) => (
            <div key={p.id} className="gf-row text-xs" style={{ justifyContent: "space-between", background: "#f8fafc", borderRadius: "0.7rem", padding: "0.6rem 0.8rem" }}>
              <span>
                <span className="font-semibold text-gray-900 block">{p.subject_name}</span>
                <span className="text-gray-500">{p.teacher_name} · {p.division_name}</span>
              </span>
              <span className="text-right" style={{ whiteSpace: "nowrap" }}>
                <span className="font-bold text-gray-900 block">📊 {marksBySubj.get(p.subject_id) ?? "—"}%</span>
                <span className="text-gray-500">✓ {attBySubj.get(p.subject_id) ?? "—"}% att.</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function Overview({ token }: { token: string }) {
  const marks = useQuery({ queryKey: ["/marks/mine", token], queryFn: () => api("/marks/mine", token ?? ""), enabled: !!token });
  const today = useQuery({ queryKey: ["/attendance/today", token], queryFn: () => api("/attendance/today", token ?? ""), enabled: !!token });
  const notifs = useQuery({ queryKey: ["/notifications", token], queryFn: () => api("/notifications", token ?? ""), enabled: !!token });
  const assignments = useQuery({ queryKey: ["assignments", token], queryFn: () => api("/assignments", token ?? ""), enabled: !!token });

  const openSessions = ((today.data ?? []) as any[]).filter((s) => s.is_active && !s.my_status).length;
  const cards: { label: string; value: React.ReactNode; tone: StatTone; hint: string }[] = [
    { label: "Overall marks", value: marks.data ? `${marks.data.overall_pct}% (${marks.data.overall_grade})` : "…", tone: "primary", hint: "Published subjects average" },
    { label: "Open attendance", value: openSessions, tone: openSessions > 0 ? "accent" : "tint", hint: "Sessions you can still mark" },
    { label: "Unread notifications", value: notifs.data?.unread_count ?? "…", tone: "violet", hint: "New messages in your inbox" },
    { label: "Assignments", value: (assignments.data ?? []).length, tone: "green", hint: "Assignments on your list" },
  ];
  return (
    <div className="space-y-4">
      <div
        className="rounded-2xl p-5 text-white shadow-lg shadow-indigo-900/25 transition hover:shadow-xl hover:-translate-y-0.5 duration-200"
        style={{ background: "linear-gradient(120deg,#1E2A78 0%,#31439f 55%,#4f46e5 110%)" }}
      >
        <div className="text-sm font-bold">Your semester at a glance</div>
        <div className="text-xs text-indigo-100/85 mt-1">Attendance, marks and deadlines — everything that needs your attention today.</div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {cards.map((c) => (
          <StatCard key={c.label} label={c.label} value={c.value} hint={c.hint} tone={c.tone} />
        ))}
      </div>
      <RecentEvals token={token} />
      <SubjectCards token={token} />
    </div>
  );
}

export default function StudentDashboard() {
  const { token } = useStore();
  const location = useLocation();
  const subjectIdFromUrl = location.pathname.match(/^\/student\/subjects\/([^/]+)/)?.[1] ?? null;
  const [tab, setTab] = useUrlTab<string>("/student", "overview", NAV.map((n) => n.key));
  const t = token ?? "";
  const notifs = useQuery({ queryKey: ["/notifications", t], queryFn: () => api("/notifications", t ?? ""), enabled: !!t });
  const nav = NAV.map((n) =>
    n.key === "notifications" ? { ...n, badge: (notifs.data?.unread_count as number | undefined) ?? undefined } : n,
  );
  return (
    <DashShell roleLabel="Student" nav={nav} active={tab} onNav={setTab} footer="GradeForge v0.1.0 · Student">
      {tab === "overview" && (
        <>
          <h1 className="text-xl font-bold text-gray-900">Overview</h1>
          <Overview token={t} />
        </>
      )}
      {tab === "assignments" && <StudentPortal embedded />}
      {tab === "attendance" && <AttendancePanel token={t} />}
      {tab === "marks" && <MarksView token={t} />}
      {tab === "subjects" && <StudentSubjects key={subjectIdFromUrl ?? "list"} token={t} initialSelectedId={subjectIdFromUrl ?? undefined} />}
      {tab === "results" && <StudentResults token={t} />}
      {tab === "performance" && <PerformanceDashboard token={t} />}
      {tab === "placement" && <StudentPlacement token={t} />}
      {tab === "services" && <ServicesPage token={t} />}
      {tab === "helpdesk" && <HelpdeskPage token={t} />}
      {tab === "notifications" && (
        <>
          <h1 className="text-xl font-bold text-gray-900">Notifications</h1>
          <NotificationList token={t} />
        </>
      )}
      {tab === "profile" && <ProfilePage token={t} />}
    </DashShell>
  );
}
