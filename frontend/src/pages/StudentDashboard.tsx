import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useStore } from "../store";
import DashShell from "../components/DashShell";
import StudentPortal from "./StudentPortal";
import AttendancePanel from "./AttendancePanel";
import MarksView from "./MarksView";
import PerformanceDashboard from "./PerformanceDashboard";
import NotificationList from "./NotificationList";
import ProfilePage from "./ProfilePage";

const NAV = [
  { key: "overview", label: "Overview" },
  { key: "assignments", label: "Assignments" },
  { key: "attendance", label: "Attendance" },
  { key: "marks", label: "Marks" },
  { key: "performance", label: "Performance" },
  { key: "notifications", label: "Notifications" },
  { key: "profile", label: "Profile & Settings" },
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
  const cards = [
    { label: "Overall marks", value: marks.data ? `${marks.data.overall_pct}% (${marks.data.overall_grade})` : "…" },
    { label: "Open attendance", value: openSessions },
    { label: "Unread notifications", value: notifs.data?.unread_count ?? "…" },
    { label: "Assignments", value: (assignments.data ?? []).length },
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        {cards.map((c) => (
          <div key={c.label} className="bg-white border rounded-2xl p-5 shadow-xs text-center">
            <div className="text-2xl font-bold text-gray-900">{c.value}</div>
            <div className="text-[11px] text-gray-500 mt-1">{c.label}</div>
          </div>
        ))}
      </div>
      <RecentEvals token={token} />
      <SubjectCards token={token} />
    </div>
  );
}

export default function StudentDashboard() {
  const { token } = useStore();
  const [tab, setTab] = useState("overview");
  const t = token ?? "";
  return (
    <DashShell roleLabel="Student" nav={NAV} active={tab} onNav={setTab} footer="GradeForge v0.1.0 · Student">
      {tab === "overview" && (
        <>
          <h1 className="text-xl font-bold text-gray-900">Overview</h1>
          <Overview token={t} />
        </>
      )}
      {tab === "assignments" && <StudentPortal embedded />}
      {tab === "attendance" && <AttendancePanel token={t} />}
      {tab === "marks" && <MarksView token={t} />}
      {tab === "performance" && <PerformanceDashboard token={t} />}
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
