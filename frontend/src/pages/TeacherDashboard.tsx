import { useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useUrlTab } from "../lib/useUrlTab";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useStore } from "../store";
import RubricBuilder from "../components/RubricBuilder";
import { StatusBadge } from "../components/StatusBadge";
import { DataTable } from "../components/ui";
import DashShell from "../components/DashShell";
import TeacherOverview from "./teacher/TeacherOverview";
import ReviewQueue from "./teacher/ReviewQueue";
import TeacherSelfMark from "./teacher/TeacherSelfMark";
import EvalView from "./EvalView";
import Analytics from "./Analytics";
import AttendanceManager from "./AttendanceManager.tsx";
import AttendanceHistory from "./AttendanceHistory.tsx";
import Gradebook from "./Gradebook.tsx";
import ClassPerformance from "./ClassPerformance.tsx";
import NotificationList from "./NotificationList.tsx";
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

export default function TeacherDashboard() {
  const { token } = useStore();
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

  const dashNav = TEACHER_NAV.map((item) => ({
    key: item.key,
    label: item.label,
    group: item.group,
    badge: item.key === "review" && flaggedCount > 0 ? flaggedCount : undefined,
  }));

  return (
    <DashShell
      roleLabel="Teacher"
      nav={dashNav}
      active={tab}
      onNav={(k) => setTab(k as (typeof TEACHER_NAV)[number]["key"])}
      footer="GradeForge v0.1.0 · Teacher"
    >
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

            {/* Assignment picker (was in the old sidebar; now in-page chips) */}
            {rows.length > 0 && (
              <div className="flex flex-wrap gap-2 items-center" role="group" aria-label="Choose assignment">
                <span className="text-xs font-semibold" style={{ color: "var(--muted)" }}>Viewing:</span>
                {rows.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setSelectedAssignmentId(a.id)}
                    aria-pressed={a.id === activeAssignmentId}
                    className="text-xs font-semibold px-3 py-1.5 rounded-full border transition active:scale-[0.97]"
                    style={
                      a.id === activeAssignmentId
                        ? { background: "var(--brand)", color: "#fff", borderColor: "transparent" }
                        : { background: "var(--surface)", color: "var(--muted)", borderColor: "var(--border)" }
                    }
                  >
                    {a.name}
                    {a.rubric_id ? <span aria-label="rubric attached"> ✓</span> : null}
                  </button>
                ))}
              </div>
            )}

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
    </DashShell>
  );
}
