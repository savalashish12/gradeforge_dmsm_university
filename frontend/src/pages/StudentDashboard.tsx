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
import {
  Avatar, Countdown, EmptyState, KpiCard, PageHeader, Skeleton, StatusPill, WingBadge,
} from "../components/ui";
import { Icon } from "../lib/icons";
import { useState } from "react";
import { useUrlTab } from "../lib/useUrlTab";
import emptyAssignments from "../assets/maroon/empty-assignments.webp";
import emptyNotifications from "../assets/maroon/empty-notifications.webp";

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
            <div key={s.id} className="gf-row text-xs" style={{ justifyContent: "space-between", background: "var(--bg)", borderRadius: "0.7rem", padding: "0.6rem 0.8rem" }}>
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
            <div key={p.id} className="gf-row text-xs" style={{ justifyContent: "space-between", background: "var(--bg)", borderRadius: "0.7rem", padding: "0.6rem 0.8rem" }}>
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

function Overview({ token, onGoTab }: { token: string; onGoTab: (k: string) => void }) {
  const [todayLabel] = useState(() =>
    new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }),
  );
  const marks = useQuery({ queryKey: ["/marks/mine", token], queryFn: () => api("/marks/mine", token ?? ""), enabled: !!token });
  const today = useQuery({ queryKey: ["/attendance/today", token], queryFn: () => api("/attendance/today", token ?? ""), enabled: !!token });
  const notifs = useQuery({ queryKey: ["/notifications", token], queryFn: () => api("/notifications", token ?? ""), enabled: !!token });
  const assignments = useQuery({ queryKey: ["assignments", token], queryFn: () => api("/assignments", token ?? ""), enabled: !!token });
  const mine = useQuery({ queryKey: ["mine", token], queryFn: () => api("/submissions/mine", token ?? ""), enabled: !!token });
  const summary = useQuery({ queryKey: ["/attendance/summary", token], queryFn: () => api("/attendance/summary", token ?? ""), enabled: !!token });
  const perf = useQuery({ queryKey: ["/analytics/performance/student", token], queryFn: () => api("/analytics/performance/student", token ?? ""), enabled: !!token });
  const me = useQuery({ queryKey: ["me", token], queryFn: () => api("/auth/me", token ?? ""), enabled: !!token });

  const todayRows: any[] = today.data ?? [];
  const entry = todayRows.find((s) => s.session_type === "ENTRY");
  const exit = todayRows.find((s) => s.session_type === "EXIT");
  const anyOpen = todayRows.some((s) => s.is_active && !s.my_status);

  const attSubjects: any[] = (summary.data as any)?.subjects ?? [];
  const attPcts = attSubjects.map((s) => s.pct).filter((v: any) => typeof v === "number");
  const attPct = attPcts.length ? Math.round(attPcts.reduce((a: number, b: number) => a + b, 0) / attPcts.length) : null;

  const subs: any[] = mine.data ?? [];
  const pending = (((assignments.data ?? []) as any[]).filter((a) => !subs.some((s) => s.assignment_id === a.id))).slice(0, 4);
  const recentNotifs: any[] = ((notifs.data?.notifications ?? []) as any[]).slice(0, 3);
  const firstName = (me.data?.name ?? "there").split(" ")[0];
  const programmeLine = [me.data?.programme_name, me.data?.division_name].filter(Boolean).join(" · ");

  const sessionLine = (s: any, label: string) => (
    <div className="flex items-center justify-between gap-2 py-1.5">
      <span className="text-sm font-medium" style={{ color: "var(--text)" }}>{label} <span className="font-normal" style={{ color: "var(--muted)" }}>· {s?.subject_name ?? "—"}</span></span>
      {s?.my_status ? (
        <StatusPill status={s.my_status} label={s.my_status === "PRESENT" ? "Marked present" : s.my_status} />
      ) : s?.is_active ? (
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold" style={{ color: "var(--info)" }}>
          <span className="live-dot" aria-hidden="true" /> Open{s?.expires_at ? <> · <Countdown to={s.expires_at} /></> : null}
        </span>
      ) : (
        <span className="text-xs" style={{ color: "var(--muted)" }}>Not started</span>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Welcome back, ${firstName}`}
        subtitle={`${todayLabel}${programmeLine ? ` · ${programmeLine}` : ""}`}
        actions={marks.data?.wing ? <WingBadge wing={marks.data.wing} /> : undefined}
      />

      {/* Row 1: profile + today's attendance */}
      <div className="grid md:grid-cols-2 gap-4">
        <section className="gf-card p-5 flex items-center gap-4" aria-label="My profile">
          <Avatar name={me.data?.name ?? me.data?.email ?? "Student"} size={52} />
          <div className="flex-1 min-w-0">
            <p className="font-semibold truncate" style={{ color: "var(--text)" }}>{me.data?.name ?? "…"}</p>
            <p className="text-xs truncate" style={{ color: "var(--muted)" }}>
              {me.data?.roll_number ? `PRN/Roll ${me.data.roll_number} · ` : ""}{programmeLine || "DMSM University"}
            </p>
            <div className="flex gap-1.5 mt-1.5 flex-wrap">
              {me.data?.email_verified && <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border" style={{ background: "color-mix(in srgb, var(--ok) 12%, transparent)", color: "var(--ok)", borderColor: "var(--border)" }}>Email verified</span>}
              {me.data?.totp_enabled && <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border" style={{ background: "var(--brand-50)", color: "var(--brand)", borderColor: "var(--border)" }}>2FA on</span>}
              {me.data?.email_verified === false && <StatusPill status="flagged" label="Email not verified" />}
            </div>
          </div>
          <button type="button" className="gf-btn-ghost shrink-0" onClick={() => onGoTab("profile")}>Edit</button>
        </section>

        <section className="gf-card p-5" aria-label="Today's attendance">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold flex items-center gap-2" style={{ color: "var(--text)" }}>
              <Icon name="attendance" size={17} /> Today&apos;s attendance
            </h2>
            {anyOpen && (
              <button type="button" className="gf-btn-primary text-xs nudge" style={{ padding: ".45rem .8rem" }} onClick={() => onGoTab("attendance")}>
                Mark now <span className="icon" aria-hidden="true">→</span>
              </button>
            )}
          </div>
          <div className="mt-2 divide-y" style={{ borderColor: "var(--border)" }}>
            {sessionLine(entry, "Entry")}
            {sessionLine(exit, "Exit")}
          </div>
          {today.isLoading && <Skeleton lines={2} />}
        </section>
      </div>

      {/* Row 2: KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Attendance %" value={attPct === null ? "…" : `${attPct}%`} icon={<Icon name="attendance" size={18} />} />
        <KpiCard label="Avg marks %" value={marks.data ? `${marks.data.overall_pct}%` : "…"} icon={<Icon name="marks" size={18} />} />
        <KpiCard label="Pending assignments" value={pending.length} icon={<Icon name="assignments" size={18} />} />
        <KpiCard label="Composite score" value={perf.data ? `${perf.data.composite}%` : "…"} icon={<Icon name="performance" size={18} />} />
      </div>

      {/* Row 3: subjects + pending assignments */}
      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <SubjectCards token={token} />
        <section className="gf-card p-5" aria-label="Pending assignments">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="font-semibold flex items-center gap-2" style={{ color: "var(--text)" }}><Icon name="assignments" size={17} /> Pending assignments</h2>
            <button type="button" className="gf-footer-link text-xs font-semibold" onClick={() => onGoTab("assignments")}>View all</button>
          </div>
          {pending.length === 0 ? (
            <EmptyState title="All caught up" hint="No pending assignments right now." illustration={<img src={emptyAssignments} alt="" width={600} height={450} loading="lazy" style={{ height: 110, width: "auto", maxWidth: "100%", objectFit: "contain" }} />} />
          ) : (
            <ul className="space-y-2.5">
              {pending.map((a: any) => (
                <li key={a.id} className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition hover:border-indigo-300" style={{ borderColor: "var(--border)" }}>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium truncate" style={{ color: "var(--text)" }}>{a.name}</span>
                    <span className="block text-[11px]" style={{ color: "var(--muted)" }}>
                      {a.due_date ? <>Due in <Countdown to={a.due_date} /> · {String(a.due_date).slice(0, 10)}</> : "No due date"}
                    </span>
                  </span>
                  <button type="button" className="gf-btn-ghost text-xs shrink-0" style={{ padding: ".4rem .7rem" }} onClick={() => onGoTab("assignments")}>Open</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Row 4: recent evaluations + notifications */}
      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <RecentEvals token={token} />
        <section className="gf-card p-5" aria-label="Recent notifications">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="font-semibold flex items-center gap-2" style={{ color: "var(--text)" }}><Icon name="notifications" size={17} /> Notifications</h2>
            <button type="button" className="gf-footer-link text-xs font-semibold" onClick={() => onGoTab("notifications")}>View all</button>
          </div>
          {recentNotifs.length === 0 ? (
            <EmptyState title="No notifications yet" hint="Updates about marks and evaluations will appear here." illustration={<img src={emptyNotifications} alt="" width={600} height={450} loading="lazy" style={{ height: 110, width: "auto", maxWidth: "100%", objectFit: "contain" }} />} />
          ) : (
            <ul className="space-y-2.5">
              {recentNotifs.map((n: any) => (
                <li key={n.id} className="flex items-start gap-2.5 text-sm">
                  <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: "var(--brand-50)", color: "var(--brand)" }} aria-hidden="true">
                    <Icon name="notifications" size={15} />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium truncate" style={{ color: "var(--text)" }}>{n.title}</span>
                    {n.message && <span className="block text-xs truncate" style={{ color: "var(--muted)" }}>{n.message}</span>}
                  </span>
                  {!n.is_read && <span className="w-2 h-2 rounded-full shrink-0 mt-1.5" style={{ background: "var(--brand)" }} aria-label="Unread" />}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Row 5: performance snapshot */}
      <section className="gf-card p-5 flex flex-wrap items-center justify-between gap-4" aria-label="Performance snapshot">
        <div>
          <h2 className="font-semibold flex items-center gap-2" style={{ color: "var(--text)" }}><Icon name="performance" size={17} /> Performance snapshot</h2>
          <p className="text-sm mt-1" style={{ color: "var(--muted)" }}>
            {perf.data
              ? `Composite ${perf.data.composite}% · ${perf.data.classification} — open the full radar, flags and actions.`
              : "Loading your composite score…"}
          </p>
        </div>
        <button type="button" className="gf-btn-primary nudge" onClick={() => onGoTab("performance")}>
          Open Performance <span className="icon" aria-hidden="true">→</span>
        </button>
      </section>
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
      {tab === "overview" && <Overview token={t} onGoTab={setTab} />}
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
