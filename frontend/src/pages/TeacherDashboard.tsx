import { useEffect, useState, type FormEvent } from "react";
import { Icon } from "../lib/icons";
import { SIDEBAR_ICONS } from "../lib/sidebarIcons";
import { useLocation, useNavigate } from "react-router-dom";
import { useUrlTab } from "../lib/useUrlTab";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useStore } from "../store";
import RubricBuilder from "../components/RubricBuilder";
import { StatusBadge } from "../components/StatusBadge";
import { Avatar, DataTable, StatCard, StatusPill, type StatTone } from "../components/ui";
import EvalView from "./EvalView";
import Analytics from "./Analytics";
import AttendanceManager from "./AttendanceManager.tsx";
import AttendanceHistory from "./AttendanceHistory.tsx";
import Gradebook from "./Gradebook.tsx";
import ClassPerformance from "./ClassPerformance.tsx";
import NotificationList from "./NotificationList.tsx";
import NotificationBell from "../components/NotificationBell.tsx";
import ProfilePage from "./ProfilePage.tsx";
import HelpdeskPage from "./HelpdeskPage";
import TeacherSubjects from "./TeacherSubjects";
import AlertsPage from "./AlertsPage";

type Assignment = { id: string; name: string; rubric_id: string | null };
type Rubric = { id: string; name: string; assignment_type: string; version: number };
type SubmissionRow = {
  id: string;
  assignment_id: string;
  student_id: string;
  student_name: string;
  student_email: string;
  file: string;
  status: string;
  submitted_at: string | null;
  evaluation_id: string | null;
  final_score: number | null;
  consistency_flag: boolean;
  eval_status: string | null;
};

const TEACHER_NAV = [
  { key: "overview", label: "Overview", group: "Main" },
  { key: "subjects", label: "My Subjects", group: "Main" },
  { key: "attendance", label: "Attendance", group: "Main" },
  { key: "assignments", label: "Assignments", group: "Main" },
  { key: "review", label: "Review Queue", group: "Main" },
  { key: "gradebook", label: "Gradebook", group: "Main" },
  { key: "performance", label: "Class Performance", group: "Main" },
  { key: "analytics", label: "AI Analytics", group: "Main" },
  { key: "rubrics", label: "Rubrics", group: "Main" },
  { key: "attendance-export", label: "Attendance Export", group: "Main" },
  { key: "alerts", label: "Alerts", group: "Support" },
  { key: "notifications", label: "Inbox", group: "Support" },
  { key: "helpdesk", label: "Helpdesk", group: "Support" },
  { key: "profile", label: "Profile", group: "Support" },
] as const;

type FlaggedRow = {
  id: string;
  submission_id: string;
  assignment_id: string;
  assignment_name: string;
  student_name: string;
  status: string;
  final_score: number | null;
  reviewed: boolean;
  created_at: string | null;
};

function TeacherOverview({ token, onNav }: { token: string; onNav: (t: "review" | "performance" | "assignments" | "notifications" | "subjects") => void }) {
  const flagged = useQuery({
    queryKey: ["/evaluations/flagged?status=pending", token],
    queryFn: () => api("/evaluations/flagged?status=pending", token ?? ""),
    enabled: !!token,
  });
  const atRisk = useQuery({
    queryKey: ["/analytics/performance/flagged", token],
    queryFn: () => api("/analytics/performance/flagged", token ?? ""),
    enabled: !!token,
  });
  const pairs = useQuery({
    queryKey: ["/institute/teacher-subjects", token],
    queryFn: () => api("/institute/teacher-subjects", token ?? ""),
    enabled: !!token,
  });
  const notifs = useQuery({
    queryKey: ["/notifications", token],
    queryFn: () => api("/notifications", token ?? ""),
    enabled: !!token,
  });
  const me = useQuery({
    queryKey: ["me", token],
    queryFn: () => api("/auth/me", token ?? ""),
    enabled: !!token,
  });
  const myOwn = useQuery({
    queryKey: ["/attendance/my-own", token],
    queryFn: () => api("/attendance/my-own", token ?? ""),
    enabled: !!token,
  });
  const myOwnRows: any[] = myOwn.data ?? [];
  const myOwnPct = myOwnRows.length
    ? Math.round((myOwnRows.filter((r) => String(r.status).toUpperCase() === "PRESENT").length / myOwnRows.length) * 100)
    : null;

  const subjects = new Set(((pairs.data ?? []) as any[]).map((p: any) => p.subject_id)).size;
  const cards: { label: string; value: React.ReactNode; go: () => void; tone: StatTone; hint: string }[] = [
    { label: "Pending reviews", value: (flagged.data ?? []).length, go: () => onNav("review"), tone: (flagged.data ?? []).length > 0 ? "accent" : "tint", hint: "Tap to review flagged evaluations" },
    { label: "Flagged students", value: (atRisk.data ?? []).length, go: () => onNav("performance"), tone: (atRisk.data ?? []).length > 0 ? "rose" : "tint", hint: "Students needing support" },
    { label: "My subjects", value: subjects, go: () => onNav("subjects"), tone: "primary", hint: "Classes you teach" },
    { label: "Unread notifications", value: notifs.data?.unread_count ?? "…", go: () => onNav("notifications"), tone: "violet", hint: "Inbox messages" },
  ];
  const recent = ((notifs.data?.notifications ?? []) as any[]).slice(0, 5);
  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div
        className="rounded-2xl p-5 text-white shadow-lg shadow-indigo-900/25 transition hover:shadow-xl hover:-translate-y-0.5 duration-200"
        style={{ background: "linear-gradient(120deg,#1E2A78 0%,#31439f 55%,#4f46e5 110%)" }}
      >
        <h1 className="text-xl font-bold">Overview</h1>
        <p className="text-xs text-indigo-100/85 mt-1">Reviews waiting, students to support, and your classes at a glance.</p>
      </div>
      <div className="grid md:grid-cols-2 gap-3">
        <section className="gf-card p-4 flex items-center gap-3" aria-label="My profile">
          <Avatar name={me.data?.name ?? me.data?.email ?? "Teacher"} size={44} />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold truncate">{me.data?.name ?? "…"}</p>
            <p className="text-xs truncate" style={{ color: "var(--muted)" }}>
              {me.data?.department_name ?? "Instructor"} · {me.data?.email ?? ""}
            </p>
            <p className="text-[11px] mt-0.5" style={{ color: "var(--muted)" }}>{subjects} subject{subjects === 1 ? "" : "s"} assigned</p>
          </div>
        </section>
        <section className="gf-card p-4 flex items-center gap-3" aria-label="My own attendance">
          <span className="inline-flex w-11 h-11 rounded-xl items-center justify-center shrink-0" style={{ background: "var(--brand-50)", color: "var(--brand)" }} aria-hidden="true">
            <Icon name="attendance" size={20} />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold">My attendance</p>
            <p className="text-xs" style={{ color: "var(--muted)" }}>
              {myOwnPct === null ? "No sessions marked yet" : `${myOwnPct}% present (${myOwnRows.length} sessions)`}
            </p>
          </div>
          {myOwnPct !== null && <StatusPill status={myOwnPct >= 75 ? "published" : "flagged"} label={myOwnPct >= 75 ? "On track" : "Below 75%"} />}
        </section>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {cards.map((c) => (
          <StatCard key={c.label} label={c.label} value={c.value} hint={c.hint} tone={c.tone} onClick={c.go} />
        ))}
      </div>
      <section className="bg-white border rounded-2xl p-5 shadow-xs">
        <h2 className="text-sm font-bold text-gray-900 mb-3">Recent activity</h2>
        {recent.length === 0 ? (
          <p className="text-xs text-gray-400">Nothing yet — activity appears as assignments publish and students submit.</p>
        ) : (
          <div className="space-y-2">
            {recent.map((n: any) => (
              <div key={n.id} className="text-xs text-gray-600" style={{ background: "#f8fafc", borderRadius: "0.7rem", padding: "0.6rem 0.8rem" }}>
                <span className="font-semibold text-gray-900">{n.title}</span>
                <span className="text-gray-400"> · {n.created_at?.slice(0, 16).replace("T", " ") ?? ""}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function ReviewQueue({ token, filter, onFilter, onOpen }: {
  token: string;
  filter: "all" | "pending" | "done";
  onFilter: (f: "all" | "pending" | "done") => void;
  onOpen: (evaluationId: string) => void;
}) {
  const q = useQuery({
    queryKey: [`/evaluations/flagged?status=${filter}`, token],
    queryFn: () => api(`/evaluations/flagged?status=${filter}`, token ?? ""),
    enabled: !!token,
  });
  const rows: FlaggedRow[] = q.data ?? [];
  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-gray-900">Review Queue</h1>
        <div className="flex gap-1 bg-gray-100 p-1 rounded-xl">
          {(["all", "pending", "done"] as const).map((f) => (
            <button
              key={f}
              onClick={() => onFilter(f)}
              className={`px-3 py-1 text-xs rounded-lg font-medium capitalize transition ${
                filter === f ? "bg-white text-blue-600 shadow-xs" : "text-gray-600 hover:text-gray-900"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>
      {q.isLoading && <p className="text-xs text-gray-400">Loading queue…</p>}
      {rows.length === 0 && !q.isLoading ? (
        <p className="text-xs text-gray-400 bg-white border rounded-2xl p-5">
          {filter === "pending" ? "Queue is clear — no inconsistent evaluations waiting. ✓" : "Nothing in this view."}
        </p>
      ) : (
        <div className="bg-white border border-indigo-100 rounded-2xl p-3 shadow-xs">
          <DataTable
            columns={[
              { key: "assignment_name", label: "Assignment", render: (r: any) => <span className="font-medium text-gray-900">{r.assignment_name}</span> },
              { key: "student_name", label: "Student", render: (r: any) => <span className="text-gray-600">{r.student_name}</span> },
              { key: "final_score", label: "Score", render: (r: any) => <span className="font-semibold">{r.final_score ?? "—"}</span> },
              {
                key: "status", label: "Status", render: (r: any) => (
                  <span className={`font-semibold px-2 py-0.5 rounded-full border text-[11px] ${r.status === "FLAGGED" ? "bg-amber-100 text-amber-800 border-amber-200" : "bg-green-100 text-green-700 border-green-200"}`}>
                    {r.status === "FLAGGED" ? (r.reviewed ? "FLAGGED · seen" : "FLAGGED · new") : r.status}
                  </span>
                ),
              },
              {
                key: "id", label: "Review", render: (r: any) => (
                  <span className="flex justify-end">
                    <button onClick={() => onOpen(r.id)} className="px-3 py-1.5 text-white rounded-lg font-semibold transition hover:brightness-110 active:scale-[0.98]" style={{ background: "linear-gradient(135deg,#1E2A78,#31439f)" }}>
                      Open review →
                    </button>
                  </span>
                ),
              },
            ]}
            rows={rows as any}
            searchKey="student_name"
            emptyTitle="Nothing in this view."
          />
        </div>
      )}
    </div>
  );
}

function TeacherSelfMark({ token }: { token: string }) {
  const qc = useQueryClient();
  const [key, setKey] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [sessionId, setSessionId] = useState("");
  const today = useQuery({
    queryKey: ["/attendance/today", token],
    queryFn: () => api("/attendance/today", token ?? ""),
    enabled: !!token,
    refetchInterval: 30000,
  });
  const open = ((today.data ?? []) as any[]).filter((s) => s.is_active && !s.my_status);

  async function mark() {
    if (!sessionId) return setMsg("Pick a session first.");
    if (!key.trim()) return setMsg("Enter the key displayed for the class.");
    setBusy(true);
    setMsg("");
    try {
      await api("/attendance/mark", token, {
        method: "POST",
        body: JSON.stringify({ session_id: sessionId, key: key.trim() }),
      });
      setKey("");
      setSessionId("");
      setMsg("Marked ✓");
      qc.invalidateQueries({ queryKey: ["/attendance/today"] });
      qc.invalidateQueries({ queryKey: ["/attendance/my-own"] });
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Marking failed");
    } finally {
      setBusy(false);
    }
  }

  if (open.length === 0) return null;
  return (
    <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 shadow-xs">
      <h2 className="text-sm font-bold text-blue-900 mb-1">Mark my own attendance</h2>
      <p className="text-[11px] text-blue-700 mb-3">Use the same key you displayed — teachers mark themselves per session.</p>
      <div className="flex gap-2 flex-wrap">
        <select value={sessionId} onChange={(e) => setSessionId(e.target.value)} className="border rounded-lg px-3 py-1.5 text-xs bg-white flex-1 min-w-44">
          <option value="">— Pick session —</option>
          {open.map((s: any) => (
            <option key={s.id} value={s.id}>
              {s.subject_name ?? "…"} · {s.division_name ?? "…"} · {s.session_type}
            </option>
          ))}
        </select>
        <input
          value={key}
          onChange={(e) => setKey(e.target.value.toUpperCase())}
          placeholder="6-char key"
          maxLength={6}
          className="border rounded-lg px-3 py-1.5 text-xs font-mono uppercase tracking-widest w-32"
        />
        <button onClick={mark} disabled={busy} className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50">
          {busy ? "…" : "Mark present"}
        </button>
      </div>
      {msg && <p className="text-[11px] text-blue-800 mt-2">{msg}</p>}
    </div>
  );
}

export default function TeacherDashboard() {
  const { token, email, logout } = useStore();
  const queryClient = useQueryClient();
  const [tab, setTab] = useUrlTab<"overview" | "review" | "assignments" | "rubrics" | "analytics" | "attendance" | "attendance-export" | "gradebook" | "performance" | "subjects" | "alerts" | "notifications" | "helpdesk" | "profile">(
    "/teacher",
    "overview",
    ["overview", "review", "assignments", "rubrics", "analytics", "attendance", "attendance-export", "gradebook", "performance", "subjects", "alerts", "notifications", "helpdesk", "profile"],
  );
  const location = useLocation();
  const navigate = useNavigate();
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string | null>(null);
  // Deep link /teacher/eval/:id derived during render (back/forward included);
  // in-page picks set pickedEvalId. Closing a URL eval returns to the review tab.
  const urlEvalId = location.pathname.match(/^\/teacher\/eval\/([^/]+)/)?.[1] ?? null;
  const [pickedEvalId, setPickedEvalId] = useState<string | null>(null);
  const activeEvalId = urlEvalId ?? pickedEvalId;
  const setActiveEvalId = (id: string | null) => {
    setPickedEvalId(id);
    if (id === null && urlEvalId) navigate("/teacher/review");
  };
  const teacherSubjectIdFromUrl = location.pathname.match(/^\/teacher\/subjects\/([^/]+)/)?.[1] ?? null;
  // Deep link /teacher/eval/:id opens the review on first load.
  const [reviewFilter, setReviewFilter] = useState<"all" | "pending" | "done">("pending");
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try { return localStorage.getItem("gf-sidebar-collapsed") === "1"; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem("gf-sidebar-collapsed", collapsed ? "1" : "0"); } catch { /* ignore */ }
  }, [collapsed]);

  const [aname, setAname] = useState("");
  const [arubric, setArubric] = useState("");
  const [adue, setAdue] = useState("");
  const [amsg, setAmsg] = useState("");
  const [evaluating, setEvaluating] = useState(false);

  const assignments = useQuery({
    queryKey: ["assignments", token],
    queryFn: () => api("/assignments", token ?? ""),
    enabled: !!token,
  });

  const rubrics = useQuery({
    queryKey: ["rubrics", token],
    queryFn: () => api("/rubrics", token ?? ""),
    enabled: !!token,
  });

  const rows: Assignment[] = assignments.data ?? [];
  const rrows: Rubric[] = rubrics.data ?? [];

  // Default to first assignment if none selected
  const activeAssignmentId = selectedAssignmentId || (rows[0]?.id ?? null);
  const activeAssignment = rows.find((a) => a.id === activeAssignmentId);

  const submissionsQuery = useQuery({
    queryKey: ["assignment_submissions", activeAssignmentId, token],
    queryFn: () =>
      activeAssignmentId
        ? api(`/assignments/${activeAssignmentId}/submissions`, token ?? "")
        : Promise.resolve([]),
    enabled: !!token && !!activeAssignmentId,
  });

  const submissions: SubmissionRow[] = submissionsQuery.data ?? [];

  const flaggedQ = useQuery({
    queryKey: ["/evaluations/flagged?status=pending", token],
    queryFn: () => api("/evaluations/flagged?status=pending", token ?? ""),
    enabled: !!token,
  });
  const flaggedCount = (flaggedQ.data ?? []).length;

  async function createAssignment(e: FormEvent) {
    e.preventDefault();
    if (!aname.trim()) return;
    setAmsg("");
    try {
      const created = await api("/assignments", token ?? "", {
        method: "POST",
        body: JSON.stringify({
          name: aname.trim(),
          rubric_id: arubric || null,
          due_date: adue ? new Date(`${adue}T23:59:00`).toISOString() : null,
        }),
      });
      setAname("");
      setArubric("");
      setAdue("");
      setSelectedAssignmentId(created.id);
      queryClient.invalidateQueries({ queryKey: ["assignments"] });
    } catch (err) {
      setAmsg(`Failed: ${err instanceof Error ? err.message : err}`);
    }
  }

  async function handleBatchEval() {
    if (!activeAssignmentId) return;
    setEvaluating(true);
    try {
      await api(`/assignments/${activeAssignmentId}/evaluate-batch`, token ?? "", {
        method: "POST",
      });
      queryClient.invalidateQueries({ queryKey: ["assignment_submissions", activeAssignmentId] });
    } catch (err) {
      alert(`Batch evaluation failed: ${err instanceof Error ? err.message : err}`);
    } finally {
      setEvaluating(false);
    }
  }

  async function handleSingleEval(submissionId: string) {
    setEvaluating(true);
    try {
      const res = await api(`/submissions/${submissionId}/evaluate`, token ?? "", {
        method: "POST",
      });
      if (res.evaluation_id) {
        setActiveEvalId(res.evaluation_id);
      }
      queryClient.invalidateQueries({ queryKey: ["assignment_submissions", activeAssignmentId] });
    } catch (err) {
      alert(`Evaluation failed: ${err instanceof Error ? err.message : err}`);
    } finally {
      setEvaluating(false);
    }
  }

  if (activeEvalId) {
    return (
      <EvalView
        evaluationId={activeEvalId}
        onBack={() => {
          setActiveEvalId(null);
          queryClient.invalidateQueries({ queryKey: ["assignment_submissions", activeAssignmentId] });
        }}
      />
    );
  }

  const sidebarBg = "linear-gradient(180deg,#121a52 0%,#1E2A78 42%,#2b3a9e 100%)";
  const navButtonCls = (isActive: boolean, iconOnly: boolean) =>
    `side-link relative w-full text-left px-3 py-2 rounded-xl text-xs flex items-center gap-2.5 transition ${iconOnly ? "justify-center" : "justify-between"} ${isActive ? "is-active font-bold" : ""}`;

  return (
    <div className="flex h-screen text-sm" style={{ background: "#f7f8fc" }}>
      {/* Left Sidebar (desktop) */}
      <aside className={`${collapsed ? "w-[72px] p-3" : "w-64 p-4"} border-r border-indigo-950/40 text-white hidden lg:flex flex-col shrink-0 transition-all duration-300`} style={{ background: sidebarBg }}>
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
          <div className={`flex ${collapsed ? "justify-center" : "justify-between"} items-center mb-3`}>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg text-indigo-950 flex items-center justify-center font-bold text-xs shadow-md" style={{ background: "linear-gradient(135deg,#F5A524,#fbbf24)" }}>
                GF
              </div>
              {!collapsed && (
                <div>
                  <h2 className="font-bold text-white leading-tight">GradeForge</h2>
                  <p className="text-[10px] text-indigo-200/80 leading-tight">DMSM University</p>
                </div>
              )}
            </div>
            {!collapsed && (
              <button onClick={logout} className="text-xs text-indigo-200/80 hover:text-rose-200 underline transition">
                logout
              </button>
            )}
          </div>
          {collapsed ? (
            <div className="flex justify-center mb-4 pb-2 border-b border-white/10">
              <NotificationBell token={token ?? ""} />
            </div>
          ) : (
            <p className="text-xs text-indigo-100/85 mb-4 pb-2 border-b border-white/10 flex items-center justify-between gap-2">
              <span className="truncate">{email} · <span className="font-semibold text-amber-300">Instructor</span></span>
              <NotificationBell token={token ?? ""} />
            </p>
          )}

          <nav className="space-y-1 mb-4" aria-label="Teacher sections">
            {TEACHER_NAV.map((item, idx) => {
              const showGroup = idx === 0 || TEACHER_NAV[idx - 1].group !== item.group;
              return (
                <div key={item.key}>
                  {showGroup && (collapsed
                    ? <div className="border-t border-white/10 my-2 mx-2" aria-hidden="true" />
                    : <div className="px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-widest text-indigo-200/60">{item.group}</div>)}
                  <button
                    type="button"
                    title={collapsed ? item.label : undefined}
                    onClick={() => setTab(item.key)}
                    aria-current={tab === item.key ? "page" : undefined}
                    className={navButtonCls(tab === item.key, collapsed)}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon name={SIDEBAR_ICONS[item.key] ?? "overview"} size={17} className="icon shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </span>
                    {item.key === "review" && flaggedCount > 0 && !collapsed && (
                      <span className="min-w-5 h-5 px-1 rounded-full bg-amber-400 text-indigo-950 text-[10px] font-bold flex items-center justify-center animate-pulse" aria-label={`${flaggedCount} pending reviews`}>
                        {flaggedCount > 99 ? "99+" : flaggedCount}
                      </span>
                    )}
                    {item.key === "review" && flaggedCount > 0 && collapsed && (
                      <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-400" aria-label={`${flaggedCount} pending reviews`} />
                    )}
                  </button>
                </div>
              );
            })}
          </nav>

          {tab === "assignments" && !collapsed && (
            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-indigo-200/70 uppercase tracking-wider mb-2">
                Assignments ({rows.length})
              </div>
              {rows.map((a) => (
                <div
                  key={a.id}
                  onClick={() => setSelectedAssignmentId(a.id)}
                  className={`px-3 py-2 rounded-xl text-xs flex items-center justify-between cursor-pointer transition hover:translate-x-0.5 ${
                    a.id === activeAssignmentId
                      ? "bg-white/15 text-white font-semibold border border-white/25"
                      : "text-indigo-100/85 hover:bg-white/10"
                  }`}
                >
                  <span className="truncate max-w-36">{a.name}</span>
                  {a.rubric_id ? (
                    <span className="text-[10px] text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded font-semibold">
                      rubric ✓
                    </span>
                  ) : (
                    <span className="text-[10px] text-indigo-200/70">no rubric</span>
                  )}
                </div>
              ))}
              {rows.length === 0 && (
                <p className="text-xs text-indigo-200/70 italic">No assignments yet.</p>
              )}
            </div>
          )}
        </div>

        <div className="pt-3 mt-4 border-t border-white/10 space-y-1.5">
          <button
            type="button"
            title={collapsed ? "Help" : undefined}
            onClick={() => setTab("helpdesk")}
            className={navButtonCls(tab === "helpdesk", collapsed)}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Icon name="helpdesk" size={17} className="icon shrink-0" />
              {!collapsed && <span>Help</span>}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={navButtonCls(false, collapsed)}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Icon name={collapsed ? "chevronRight" : "chevronLeft"} size={17} className="icon shrink-0" />
              {!collapsed && <span>Collapse</span>}
            </span>
          </button>
          {collapsed ? (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={logout}
                aria-label="Sign out"
                title={`Sign out (${email ?? ""})`}
                className="w-9 h-9 rounded-full text-indigo-950 font-bold text-xs flex items-center justify-center shadow-md"
                style={{ background: "linear-gradient(135deg,#F5A524,#fbbf24)" }}
              >
                {(email ?? "GF").slice(0, 2).toUpperCase()}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 px-1 pt-1">
              <span className="flex-1 min-w-0 text-xs text-indigo-100/85 truncate">{email}</span>
              <button type="button" onClick={logout} className="text-xs text-indigo-200/80 hover:text-rose-200 underline transition shrink-0">
                logout
              </button>
            </div>
          )}
          {!collapsed && <p className="text-[11px] text-indigo-200/70 px-1">GradeForge v0.1.0 · Teacher</p>}
        </div>
      </aside>

      {/* Mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setDrawer(false)} />
          <aside className="absolute left-0 top-0 bottom-0 w-64 p-4 overflow-y-auto text-white shadow-2xl" style={{ background: sidebarBg }}>
            <div className="flex justify-between items-center mb-3">
              <span className="font-bold">GradeForge</span>
              <button onClick={() => setDrawer(false)} aria-label="Close menu" className="text-indigo-100 text-lg leading-none w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 transition">✕</button>
            </div>
            <p className="text-xs text-indigo-100/85 mb-3 pb-2 border-b border-white/10 truncate">{email}</p>
            <nav className="space-y-1" aria-label="Teacher sections">
              {TEACHER_NAV.map((item, idx) => {
                const showGroup = idx === 0 || TEACHER_NAV[idx - 1].group !== item.group;
                return (
                  <div key={item.key}>
                    {showGroup && <div className="px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-widest text-indigo-200/60">{item.group}</div>}
                    <button
                      type="button"
                      onClick={() => { setTab(item.key); setDrawer(false); }}
                      aria-current={tab === item.key ? "page" : undefined}
                      className={navButtonCls(tab === item.key, false)}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon name={SIDEBAR_ICONS[item.key] ?? "overview"} size={17} className="icon shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.key === "review" && flaggedCount > 0 && (
                        <span className="min-w-5 h-5 px-1 rounded-full bg-amber-400 text-indigo-950 text-[10px] font-bold flex items-center justify-center">{flaggedCount > 99 ? "99+" : flaggedCount}</span>
                      )}
                    </button>
                  </div>
                );
              })}
            </nav>
            <button onClick={logout} className="mt-4 text-xs text-rose-200 underline">logout</button>
          </aside>
        </div>
      )}

      {/* Main Panel */}
      <main className="flex-1 overflow-y-auto min-w-0">
        <div className="lg:hidden sticky top-0 z-20 flex items-center justify-between gap-2 px-4 py-3 text-white shadow-lg" style={{ background: sidebarBg }}>
          <span className="font-bold text-sm">GradeForge · Teacher</span>
          <span className="flex items-center gap-2">
            <NotificationBell token={token ?? ""} />
            <button onClick={() => setDrawer(true)} aria-label="Open menu" className="px-2.5 py-1.5 border border-white/30 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 transition">Menu</button>
          </span>
        </div>
        <div key={tab} className="gf-page-enter gf-main-content">
        {tab === "overview" && <TeacherOverview token={token ?? ""} onNav={(t) => setTab(t)} />}

        {tab === "review" && (
          <ReviewQueue
            token={token ?? ""}
            filter={reviewFilter}
            onFilter={setReviewFilter}
            onOpen={(id) => setActiveEvalId(id)}
          />
        )}

        {tab === "assignments" && (
          <div className="p-6 space-y-6">
            {/* Create Assignment Bar */}
            <div className="bg-white border rounded-2xl p-4 shadow-xs">
              <h2 className="font-semibold text-gray-800 mb-2">Create New Assignment</h2>
              <form onSubmit={createAssignment} className="flex gap-3">
                <input
                  value={aname}
                  onChange={(e) => setAname(e.target.value)}
                  placeholder="Assignment title (e.g. CS101 Midterm Essay)"
                  className="flex-1 border rounded-xl px-3 py-2 text-xs"
                />
                <select
                  value={arubric}
                  onChange={(e) => setArubric(e.target.value)}
                  className="border rounded-xl px-3 py-2 text-xs bg-white min-w-44"
                >
                  <option value="">— Attach Rubric —</option>
                  {rrows.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} (v{r.version})
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={adue}
                  onChange={(e) => setAdue(e.target.value)}
                  title="Due date (optional)"
                  className="border rounded-xl px-3 py-2 text-xs bg-white"
                />
                <button className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs">
                  Create Assignment
                </button>
              </form>
              {amsg && <p className="text-xs text-red-600 mt-2">{amsg}</p>}
            </div>

            {/* Submissions Table for Active Assignment */}
            <div className="bg-white border rounded-2xl p-6 shadow-xs">
              <div className="flex justify-between items-center mb-4">
                <div>
                  <h1 className="text-lg font-bold text-gray-900">
                    {activeAssignment?.name || "Select an assignment"}
                  </h1>
                  <p className="text-xs text-gray-500">
                    {submissions.length} total submissions · Rubric:{" "}
                    {activeAssignment?.rubric_id ? "Attached" : "None"}
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={handleBatchEval}
                    disabled={evaluating || !activeAssignment?.rubric_id || submissions.length === 0}
                    className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold shadow-xs transition"
                  >
                    {evaluating ? "Evaluating..." : "Enqueue Batch Eval"}
                  </button>
                </div>
              </div>

              {submissions.length === 0 ? (
                <div className="py-12 text-center text-gray-400 text-xs">
                  No submissions received for this assignment yet.
                </div>
              ) : (
                <DataTable
                  columns={[
                    {
                      key: "student_name", label: "Student", render: (sub: any) => (
                        <span><span className="font-medium text-gray-900 block">{sub.student_name}</span><span className="text-[10px] text-gray-400">{sub.student_email}</span></span>
                      ),
                    },
                    { key: "file", label: "File", render: (sub: any) => <span className="text-gray-600">{sub.file}</span> },
                    { key: "submitted_at", label: "Submitted", render: (sub: any) => <span className="text-gray-400">{sub.submitted_at?.slice(0, 16).replace("T", " ") ?? "—"}</span> },
                    {
                      key: "status", label: "Status", render: (sub: any) => (
                        <span className="flex items-center gap-1.5">
                          <StatusBadge status={sub.status} />
                          {sub.consistency_flag && (
                            <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-semibold border border-amber-200">Δ &gt; 8</span>
                          )}
                        </span>
                      ),
                    },
                    { key: "final_score", label: "Score", render: (sub: any) => <span className="font-bold text-gray-800">{sub.final_score !== null ? `${sub.final_score}%` : "—"}</span> },
                    {
                      key: "id", label: "Actions", render: (sub: any) => (
                        <span className="flex justify-end">
                          {sub.evaluation_id ? (
                            <button onClick={() => setActiveEvalId(sub.evaluation_id)} className="px-3 py-1 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg font-medium border border-indigo-200 transition active:scale-[0.98]">
                              Review & Diff →
                            </button>
                          ) : (
                            <button onClick={() => handleSingleEval(sub.id)} disabled={evaluating || !activeAssignment?.rubric_id} className="px-3 py-1 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-lg font-medium border disabled:opacity-50 transition active:scale-[0.98]">
                              Run Eval
                            </button>
                          )}
                        </span>
                      ),
                    },
                  ]}
                  rows={submissions as any}
                  searchKey="student_name"
                  emptyTitle="No submissions match your search."
                />
              )}
            </div>
          </div>
        )}

        {tab === "rubrics" && (
          <div className="p-6 max-w-4xl mx-auto space-y-6">
            <h1 className="text-xl font-bold text-gray-900">Rubrics Management</h1>
            <div className="space-y-3">
              {rrows.map((r) => (
                <div key={r.id} className="bg-white border rounded-2xl px-5 py-4 flex justify-between items-center shadow-xs">
                  <div>
                    <span className="font-semibold text-gray-900 text-sm">{r.name}</span>
                    <span className="ml-2 text-xs text-gray-500">
                      ({r.assignment_type} · version {r.version})
                    </span>
                  </div>
                  <span className="text-xs text-green-700 bg-green-50 border border-green-200 font-semibold px-2.5 py-1 rounded-full">
                    Sum: 100% Validated
                  </span>
                </div>
              ))}
              {rrows.length === 0 && (
                <p className="text-xs text-gray-400">No rubrics yet — build the first one below.</p>
              )}
            </div>

            <div className="bg-white border rounded-2xl p-6 shadow-xs">
              <h2 className="font-semibold text-gray-800 mb-4 text-sm">Build New Rubric</h2>
              <RubricBuilder
                token={token ?? ""}
                onSaved={() => queryClient.invalidateQueries({ queryKey: ["rubrics"] })}
              />
            </div>
          </div>
        )}

        {tab === "analytics" && <Analytics />}

        {tab === "attendance" && (
          <div className="p-6 max-w-4xl mx-auto space-y-6">
            <h1 className="text-xl font-bold text-gray-900">Attendance</h1>
            <TeacherSelfMark token={token ?? ""} />
            <AttendanceManager token={token ?? ""} />
            <div>
              <h2 className="text-sm font-semibold text-gray-700 mb-2">Class history</h2>
              <AttendanceHistory token={token ?? ""} showExport />
            </div>
          </div>
        )}

        {tab === "attendance-export" && (
          <div className="p-6 max-w-4xl mx-auto space-y-6">
            <div>
              <h1 className="text-xl font-bold text-gray-900">Attendance Export</h1>
              <p className="text-xs text-gray-500 mt-1">Pick a subject, then export its attendance register as CSV.</p>
            </div>
            <AttendanceHistory token={token ?? ""} showExport />
          </div>
        )}

        {tab === "gradebook" && (
          <div className="p-6 max-w-4xl mx-auto space-y-6">
            <h1 className="text-xl font-bold text-gray-900">Gradebook</h1>
            <Gradebook token={token ?? ""} />
          </div>
        )}

        {tab === "performance" && (
          <div className="p-6 max-w-4xl mx-auto space-y-6">
            <h1 className="text-xl font-bold text-gray-900">Class Performance</h1>
            <ClassPerformance token={token ?? ""} />
          </div>
        )}

        {tab === "notifications" && (
          <div className="p-6 max-w-4xl mx-auto space-y-6">
            <h1 className="text-xl font-bold text-gray-900">Notifications</h1>
            <NotificationList token={token ?? ""} />
          </div>
        )}

        {tab === "subjects" && (
          <div className="p-6 max-w-4xl mx-auto space-y-6">
            <TeacherSubjects key={teacherSubjectIdFromUrl ?? "list"} token={token ?? ""} initialSelectedId={teacherSubjectIdFromUrl ?? undefined} />
          </div>
        )}

        {tab === "alerts" && (
          <div className="p-6 max-w-4xl mx-auto space-y-6">
            <AlertsPage token={token ?? ""} />
          </div>
        )}

        {tab === "helpdesk" && (
          <div className="p-6 max-w-6xl mx-auto space-y-6">
            <HelpdeskPage token={token ?? ""} />
          </div>
        )}

        {tab === "profile" && (
          <div className="p-6 max-w-4xl mx-auto space-y-6">
            <ProfilePage token={token ?? ""} />
          </div>
        )}
        </div>
      </main>
    </div>
  );
}
