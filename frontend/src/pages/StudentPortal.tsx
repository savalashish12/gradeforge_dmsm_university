import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, API_BASE } from "../lib/api";
import { useStore } from "../store";
import { useEvalStatus } from "../hooks/useEvalStatus";
import {
  Countdown, DataTable, EmptyState, FileDropzone, FilterChips, LiveStatus, ProgressBar,
  Select, Spinner, StatusPill, Stepper, useToast,
} from "../components/ui";
import { Icon } from "../lib/icons";
import AttendancePanel from "./AttendancePanel.tsx";
import MarksView from "./MarksView.tsx";
import NotificationBell from "../components/NotificationBell.tsx";
import PerformanceDashboard from "./PerformanceDashboard.tsx";
import emptyAssignments from "../assets/maroon/empty-assignments.webp";

type Assignment = { id: string; name: string; due_date: string | null };

function dueLabel(iso: string | null): { text: string; urgent: boolean; overdue: boolean; msLeft: number | null } {
  if (!iso) return { text: "No due date", urgent: false, overdue: false, msLeft: null };
  const ms = new Date(iso).getTime() - Date.now();
  const days = Math.floor(ms / 86400000);
  if (ms < 0) return { text: `Overdue by ${Math.max(1, -days)}d`, urgent: true, overdue: true, msLeft: ms };
  if (days === 0) return { text: "Due today", urgent: true, overdue: false, msLeft: ms };
  if (days === 1) return { text: "Due tomorrow", urgent: true, overdue: false, msLeft: ms };
  return { text: `Due in ${days}d`, urgent: days <= 3, overdue: false, msLeft: ms };
}
type Submission = {
  id: string;
  assignment_id: string;
  assignment_name: string;
  file: string;
  status: string;
  submitted_at: string | null;
  evaluation_id?: string | null;
  evaluation: { id?: string; score: number | null; flagged: boolean; status?: string } | null;
};

export default function StudentPortal({ embedded = false }: { embedded?: boolean }) {
  const { token, email, logout } = useStore();
  const queryClient = useQueryClient();
  const [uploadFor, setUploadFor] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [selectedEvalId, setSelectedEvalId] = useState<string | null>(null);
  const [chip, setChip] = useState<string[]>([]);
  const [subjectFilter, setSubjectFilter] = useState("");
  const toast = useToast();

  const assignments = useQuery({
    queryKey: ["assignments", token],
    queryFn: () => api("/assignments", token ?? ""),
    enabled: !!token,
  });
  const mine = useQuery({
    queryKey: ["mine", token],
    queryFn: () => api("/submissions/mine", token ?? ""),
    enabled: !!token,
  });

  const selectedEvalQuery = useQuery({
    queryKey: ["eval_detail", selectedEvalId, token],
    queryFn: () => api(`/evaluations/${selectedEvalId}`, token ?? ""),
    enabled: !!token && !!selectedEvalId,
  });

  const rows: Assignment[] = assignments.data ?? [];
  const subs: Submission[] = mine.data ?? [];

  // Track latest in-flight submission for real-time SSE updates
  const inFlightSub = subs.find((s) => s.status === "QUEUED" || s.status === "PROCESSING");
  const liveStatus = useEvalStatus(inFlightSub ? inFlightSub.id : null);

  function pickFile(f: File | null) {
    setFile(f);
    setMsg("");
  }

  const subFor = (assignmentId: string) => subs.find((s) => s.assignment_id === assignmentId);
  const chipActive = chip[0] ?? "all";
  const visibleRows = rows.filter((a) => {
    const sub = subFor(a.id);
    if (chipActive === "not-submitted" && sub) return false;
    if (chipActive === "submitted" && !sub) return false;
    if (chipActive === "evaluated" && !(sub && ["DONE", "PUBLISHED", "FLAGGED"].includes(sub.status))) return false;
    if (subjectFilter && (a as any).subject_id !== subjectFilter && (a as any).subject_name !== subjectFilter) return false;
    return true;
  });
  const subjectSeen = new Map<string, string>();
  rows.forEach((a: any) => {
    if (a.subject_name) subjectSeen.set(String(a.subject_id ?? a.subject_name), String(a.subject_name));
  });
  const subjectOptions = [...subjectSeen.entries()].map(([value, label]) => ({ value, label }));
  const liveStepIndex = (() => {
    const st = (liveStatus.step ?? "").toLowerCase();
    const status = liveStatus.status || inFlightSub?.status || "";
    if (["DONE", "PUBLISHED", "FLAGGED"].includes(status)) return 4;
    if (st.includes("consistency")) return 3;
    if (st.includes("ai") || st.includes("evaluation")) return 2;
    if (st.includes("pars") || status === "PROCESSING") return 1;
    return 0;
  })();

  async function doUpload(e: FormEvent, assignmentId: string) {
    e.preventDefault();
    if (!file) {
      setMsg("Choose a PDF or DOCX file first.");
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      const form = new FormData();
      form.append("assignment_id", assignmentId);
      form.append("file", file);
      const res = await fetch(`${API_BASE}/submissions/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      if (!res.ok) throw new Error(await res.text());
      setMsg("Uploaded — status: QUEUED.");
      toast.show("Submitted — evaluation queued.", "success");
      setFile(null);
      setUploadFor(null);
      queryClient.invalidateQueries({ queryKey: ["mine"] });
    } catch (err) {
      setMsg(`Upload failed: ${err instanceof Error ? err.message : err}`);
      toast.show("Upload failed — please try again.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={embedded ? "text-sm" : "min-h-screen bg-gray-50 text-sm"}>
      {!embedded && (
      <header className="bg-white border-b">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold">
              G
            </div>
            <span className="font-semibold">GradeForge · Student</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-gray-500">{email}</span>
            <NotificationBell token={token ?? ""} />
            <button onClick={logout} className="text-xs text-gray-500 hover:text-red-600 underline">
              logout
            </button>
          </div>
        </div>
      </header>
      )}

      <main className={embedded ? "space-y-8" : "max-w-4xl mx-auto px-6 py-8 space-y-8"}>
        {/* Realtime Live Processing Alert */}
        {inFlightSub && (
          <div className="rounded-2xl border p-4 space-y-3" style={{ background: "color-mix(in srgb, var(--info) 7%, var(--surface))", borderColor: "var(--border)" }}>
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3 text-xs" style={{ color: "var(--text)" }}>
                <span className="live-dot" aria-hidden="true" />
                <div>
                  <span className="font-semibold">Live Evaluation in Progress:</span>{" "}
                  {inFlightSub.assignment_name} ({inFlightSub.file})
                </div>
              </div>
              <span className="flex items-center gap-2">
                <LiveStatus label="Connected" />
                <StatusPill status={liveStatus.status || inFlightSub.status} />
              </span>
            </div>
            <Stepper
              steps={["Queued", "Processing", "AI Evaluation", "Consistency Check", "Completed"]}
              current={liveStepIndex}
            />
          </div>
        )}

        {/* Assignments */}
        <section>
          <h2 className="text-lg font-semibold mb-3" style={{ color: "var(--text)" }}>My Assignments</h2>
          <div className="flex flex-wrap items-end gap-3 mb-3">
            <FilterChips
              label="Filter assignments"
              options={[
                { value: "all", label: "All" },
                { value: "not-submitted", label: "Not submitted" },
                { value: "submitted", label: "Submitted" },
                { value: "evaluated", label: "Evaluated" },
              ]}
              values={chip}
              onToggle={(v) => setChip(v === "all" ? [] : chip.includes(v) ? [] : [v])}
            />
            {subjectOptions.length > 0 && (
              <Select
                label="Subject"
                value={subjectFilter}
                onChange={setSubjectFilter}
                options={[{ value: "", label: "All subjects" }, ...subjectOptions]}
              />
            )}
          </div>
          {rows.length === 0 && (
            <EmptyState title="No assignments yet" hint="Your instructor will add assignments here." illustration={<img src={emptyAssignments} alt="" width={600} height={450} loading="lazy" style={{ height: 110, width: "auto", maxWidth: "100%", objectFit: "contain" }} />} />
          )}
          {rows.length > 0 && visibleRows.length === 0 && (
            <EmptyState title="No assignments match this filter" hint="Try a different filter above." icon={<Icon name="assignments" size={34} />} />
          )}
          <div className="space-y-3">
            {visibleRows.map((a) => {
              const due = dueLabel(a.due_date);
              const dueTone = due.overdue ? "var(--danger)" : due.urgent ? "var(--warn)" : "var(--ok)";
              const sub = subFor(a.id);
              return (
              <div key={a.id} className="gf-card p-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span className="font-medium" style={{ color: "var(--text)" }}>{a.name}</span>
                    {sub && <StatusPill status={sub.status} />}
                    <span
                      className="text-[11px] font-semibold px-2 py-0.5 rounded-full border inline-flex items-center gap-1"
                      style={{ color: dueTone, borderColor: "var(--border)", background: "var(--surface)" }}
                    >
                      <Icon name="years" size={12} />
                      {due.msLeft !== null && due.msLeft > 0 && due.msLeft < 86400000 && a.due_date ? <><Countdown to={a.due_date} /> left</> : due.text}
                      {a.due_date ? ` · ${a.due_date.slice(0, 10)}` : ""}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setUploadFor(uploadFor === a.id ? null : a.id);
                      setMsg("");
                    }}
                    className="gf-btn-primary text-xs"
                    style={{ padding: ".45rem .8rem" }}
                  >
                    <Icon name="upload" size={14} /> {uploadFor === a.id ? "Cancel" : "Upload submission"}
                  </button>
                </div>
                {uploadFor === a.id && (
                  <form onSubmit={(e) => doUpload(e, a.id)} className="mt-3 space-y-2">
                    <FileDropzone onFile={(f) => pickFile(f)} accept=".pdf,.docx" maxMB={10} label="Drop your PDF/DOCX here, or click to browse" />
                    {file && <p className="text-xs" style={{ color: "var(--muted)" }}>Selected: {file.name}</p>}
                    <button
                      type="submit"
                      disabled={busy || !file}
                      className="gf-btn-primary nudge text-xs disabled:opacity-50"
                    >
                      {busy ? <Spinner size={14} /> : <Icon name="upload" size={14} />} {busy ? "Uploading…" : "Submit assignment"}
                    </button>
                  </form>
                )}
              </div>
              );
            })}
          </div>
          {msg && <p className="text-xs mt-2" style={{ color: "var(--muted)" }} role="status">{msg}</p>}
        </section>

        {/* Submissions */}
        <section>
          <h2 className="text-lg font-semibold mb-3 text-gray-900">My Submissions</h2>
          {subs.length === 0 ? (
            <EmptyState title="Nothing submitted yet" hint="Upload a submission from the assignments list above." illustration={<img src={emptyAssignments} alt="" width={600} height={450} loading="lazy" style={{ height: 110, width: "auto", maxWidth: "100%", objectFit: "contain" }} />} />
          ) : (
            <div className="gf-card p-3">
              <DataTable
                columns={[
                  { key: "assignment_name", label: "Assignment", render: (s: any) => <span className="font-medium" style={{ color: "var(--text)" }}>{s.assignment_name}</span> },
                  { key: "file", label: "File", render: (s: any) => <span style={{ color: "var(--muted)" }}>{s.file}</span> },
                  { key: "submitted_at", label: "Submitted", render: (s: any) => <span style={{ color: "var(--muted)" }}>{s.submitted_at?.slice(0, 16).replace("T", " ") ?? "—"}</span> },
                  { key: "status", label: "Status", render: (s: any) => <StatusPill status={s.status} /> },
                  {
                    key: "id", label: "Details", render: (s: any) => {
                      const evalId = s.evaluation_id || s.evaluation?.id;
                      return evalId ? (
                        <button
                          type="button"
                          onClick={() => setSelectedEvalId(selectedEvalId === evalId ? null : evalId)}
                          className="gf-footer-link text-xs font-semibold inline-flex items-center gap-1"
                        >
                          {selectedEvalId === evalId ? "Close" : "View Breakdown"} <Icon name="arrowRight" size={12} />
                        </button>
                      ) : <span style={{ color: "var(--muted)" }}>—</span>;
                    },
                  },
                ]}
                rows={subs as any}
                searchKey="assignment_name"
                emptyTitle="No submissions match your search."
              />
            </div>
          )}
        </section>

        {/* Attendance */}
        <section>
          <AttendancePanel token={token ?? ""} />
        </section>

        {/* Marks */}
        <section>
          <MarksView token={token ?? ""} />
        </section>

        {/* Performance */}
        <section>
          <PerformanceDashboard token={token ?? ""} />
        </section>

        {/* Detailed Breakdown Modal / Card */}
        {selectedEvalId && selectedEvalQuery.data && (
          <section className="bg-white border-2 border-blue-200 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex justify-between items-start border-b pb-3">
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  {selectedEvalQuery.data.assignment_name} — Detailed Feedback
                </h3>
                <p className="text-xs text-gray-500">
                  File: {selectedEvalQuery.data.file_name} · Status:{" "}
                  <span className="font-semibold text-green-700">
                    {selectedEvalQuery.data.status}
                  </span>
                </p>
              </div>
              <div className="text-right flex flex-col items-end gap-1.5">
                <span className="relative inline-flex items-center justify-center" role="img" aria-label={`Final score ${selectedEvalQuery.data.final_score ?? "—"} percent`}>
                  <svg width="72" height="72" viewBox="0 0 72 72" aria-hidden="true">
                    <circle cx="36" cy="36" r="30" fill="none" stroke="var(--border)" strokeWidth="7" />
                    <circle
                      cx="36" cy="36" r="30" fill="none"
                      stroke="var(--brand)" strokeWidth="7" strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 30}
                      strokeDashoffset={2 * Math.PI * 30 * (1 - ((selectedEvalQuery.data.final_score ?? 0) / 100))}
                      transform="rotate(-90 36 36)"
                      style={{ transition: "stroke-dashoffset .6s ease" }}
                    />
                  </svg>
                  <span className="absolute text-sm font-bold" style={{ color: "var(--brand)" }}>
                    {selectedEvalQuery.data.final_score !== null ? `${Math.round(selectedEvalQuery.data.final_score)}` : "—"}
                  </span>
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wide" style={{ color: "var(--muted)" }}>Final score</span>
                {(selectedEvalQuery.data.reviews ?? []).length > 0
                  ? <StatusPill status="published" label="Human reviewed" />
                  : <StatusPill status="done" label="AI evaluated" />}
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <h4 className="text-xs font-semibold text-gray-700 uppercase tracking-wider">
                Why this score: Per-Criterion Justifications
              </h4>
              {(selectedEvalQuery.data.rubric?.criteria || []).map((crit: any) => {
                const fb = (selectedEvalQuery.data.final_feedback || []).find(
                  (f: any) => f.criteria_id === crit.id
                );
                const rev = (selectedEvalQuery.data.reviews || []).find(
                  (r: any) => r.criteria_id === crit.id
                );
                const awarded =
                  rev && rev.action === "EDIT" && rev.edited_score !== null
                    ? rev.edited_score
                    : fb?.score ?? crit.max_score;

                return (
                  <div
                    key={crit.id}
                    className="p-4 rounded-xl border border-gray-200 bg-gray-50/50 space-y-2 text-xs"
                  >
                    <div className="flex justify-between items-center font-semibold">
                      <span className="text-gray-900">
                        {crit.name}{" "}
                        <span className="text-gray-400 font-normal">
                          ({crit.weight}% weight)
                        </span>
                      </span>
                      <span className="text-blue-700 font-bold">
                        {awarded} / {crit.max_score} pts
                      </span>
                    </div>
                    <ProgressBar value={crit.max_score ? (Number(awarded) / Number(crit.max_score)) * 100 : 0} />
                    {crit.description && (
                      <p className="text-gray-500 italic">{crit.description}</p>
                    )}
                    <div className="bg-white p-3 rounded-lg border border-gray-100 text-gray-700 leading-relaxed">
                      <span className="font-semibold text-gray-800">Evaluator Feedback: </span>
                      {fb?.justification || "Meets all criteria requirements."}
                    </div>
                    {rev?.notes && (
                      <div className="bg-blue-50/60 p-2.5 rounded-lg border border-blue-100 text-blue-900">
                        <span className="font-semibold">Instructor Note: </span>
                        {rev.notes}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
        {toast.node}
      </main>
    </div>
  );
}
