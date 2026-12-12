import { useState, type ChangeEvent, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useStore } from "../store";
import { StatusBadge } from "../components/StatusBadge";
import { useEvalStatus } from "../hooks/useEvalStatus";
import AttendancePanel from "./AttendancePanel.tsx";
import MarksView from "./MarksView.tsx";
import NotificationBell from "../components/NotificationBell.tsx";
import PerformanceDashboard from "./PerformanceDashboard.tsx";

type Assignment = { id: string; name: string; due_date: string | null };

function dueLabel(iso: string | null): { text: string; urgent: boolean } {
  if (!iso) return { text: "No due date", urgent: false };
  const ms = new Date(iso).getTime() - Date.now();
  const days = Math.floor(ms / 86400000);
  if (ms < 0) return { text: `Overdue by ${Math.max(1, -days)}d`, urgent: true };
  if (days === 0) return { text: "Due today", urgent: true };
  if (days === 1) return { text: "Due tomorrow", urgent: true };
  return { text: `Due in ${days}d`, urgent: days <= 3 };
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

  function pickFile(e: ChangeEvent<HTMLInputElement>) {
    setFile(e.target.files?.[0] ?? null);
    setMsg("");
  }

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
      const res = await fetch("http://127.0.0.1:8000/submissions/upload", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      if (!res.ok) throw new Error(await res.text());
      setMsg("Uploaded — status: QUEUED.");
      setFile(null);
      setUploadFor(null);
      queryClient.invalidateQueries({ queryKey: ["mine"] });
    } catch (err) {
      setMsg(`Upload failed: ${err instanceof Error ? err.message : err}`);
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
          <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex items-center justify-between text-xs text-blue-900">
            <div className="flex items-center gap-3">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-blue-500"></span>
              </span>
              <div>
                <span className="font-semibold">Live Evaluation in Progress:</span>{" "}
                {inFlightSub.assignment_name} ({inFlightSub.file})
                {liveStatus.step && (
                  <span className="ml-2 font-mono bg-blue-100 text-blue-800 px-2 py-0.5 rounded">
                    Step: {liveStatus.step}
                  </span>
                )}
              </div>
            </div>
            <StatusBadge status={liveStatus.status || inFlightSub.status} />
          </div>
        )}

        {/* Assignments */}
        <section>
          <h2 className="text-lg font-semibold mb-3 text-gray-900">My Assignments</h2>
          {rows.length === 0 && (
            <p className="text-gray-500">No assignments yet — your instructor will add them.</p>
          )}
          <div className="space-y-3">
            {rows.map((a) => {
              const due = dueLabel(a.due_date);
              return (
              <div key={a.id} className="bg-white border rounded-xl p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-medium text-gray-900">{a.name}</span>
                    <span
                      className={`ml-2 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                        due.urgent
                          ? "bg-red-100 text-red-700 border-red-200"
                          : "bg-gray-100 text-gray-500 border-gray-200"
                      }`}
                    >
                      {due.text}
                      {a.due_date ? ` · ${a.due_date.slice(0, 10)}` : ""}
                    </span>
                  </div>
                  <button
                    onClick={() => {
                      setUploadFor(uploadFor === a.id ? null : a.id);
                      setMsg("");
                    }}
                    className="text-xs px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition font-medium"
                  >
                    {uploadFor === a.id ? "Cancel" : "Upload submission"}
                  </button>
                </div>
                {uploadFor === a.id && (
                  <form onSubmit={(e) => doUpload(e, a.id)} className="mt-3 flex items-center gap-2">
                    <input type="file" accept=".pdf,.docx" onChange={pickFile} className="text-xs" />
                    <button
                      disabled={busy}
                      className="text-xs px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg disabled:opacity-50 font-medium transition"
                    >
                      {busy ? "Uploading…" : "Submit"}
                    </button>
                  </form>
                )}
              </div>
              );
            })}
          </div>
          {msg && <p className="text-xs mt-2 text-gray-600">{msg}</p>}
        </section>

        {/* Submissions */}
        <section>
          <h2 className="text-lg font-semibold mb-3 text-gray-900">My Submissions</h2>
          {subs.length === 0 ? (
            <p className="text-gray-500">Nothing submitted yet.</p>
          ) : (
            <div className="bg-white border rounded-xl overflow-hidden shadow-xs">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-gray-400 border-b bg-gray-50/50">
                    <th className="p-3">Assignment</th>
                    <th className="p-3">File</th>
                    <th className="p-3">Submitted</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {subs.map((s) => (
                    <tr key={s.id} className="border-b last:border-0 hover:bg-gray-50/50">
                      <td className="p-3 font-medium text-gray-900">{s.assignment_name}</td>
                      <td className="p-3 text-gray-600">{s.file}</td>
                      <td className="p-3 text-gray-500">
                        {s.submitted_at?.slice(0, 16).replace("T", " ") ?? "—"}
                      </td>
                      <td className="p-3">
                        <StatusBadge status={s.status} />
                      </td>
                      <td className="p-3 text-right">
                        {s.evaluation_id || s.evaluation?.id ? (
                          <button
                            onClick={() =>
                              setSelectedEvalId(
                                selectedEvalId === (s.evaluation_id || s.evaluation?.id)
                                  ? null
                                  : (s.evaluation_id || s.evaluation?.id)!
                              )
                            }
                            className="px-2.5 py-1 text-xs text-blue-600 hover:bg-blue-50 rounded font-medium transition"
                          >
                            {selectedEvalId === (s.evaluation_id || s.evaluation?.id)
                              ? "Close"
                              : "View Breakdown →"}
                          </button>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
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

        {/* Detailed Breakdown Modal / Card */}        {selectedEvalId && selectedEvalQuery.data && (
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
              <div className="text-right">
                <span className="text-xs text-gray-400">Final Score</span>
                <div className="text-2xl font-bold text-blue-600">
                  {selectedEvalQuery.data.final_score !== null
                    ? `${selectedEvalQuery.data.final_score}%`
                    : "—"}
                </div>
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
      </main>
    </div>
  );
}
