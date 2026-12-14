import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { API_BASE, api } from "../lib/api";

const selectCls = "border rounded-lg px-3 py-2 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500";

type HistRow = {
  id: string;
  session_date: string | null;
  session_type: string | null;
  subject_id: string | null;
  subject_name: string | null;
  division_name: string | null;
  user_name: string | null;
  status: string;
  marked_at: string | null;
};

export default function AttendanceHistory({ token, showExport = false }: { token: string; showExport?: boolean }) {
  const [subjectId, setSubjectId] = useState("");
  const [divisionId, setDivisionId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const subjects = useQuery({
    queryKey: ["/institute/subjects", token],
    queryFn: () => api("/institute/subjects", token ?? ""),
    enabled: !!token,
  });
  const divisions = useQuery({
    queryKey: ["/institute/divisions", token],
    queryFn: () => api("/institute/divisions", token ?? ""),
    enabled: !!token,
  });

  const params = new URLSearchParams();
  if (subjectId) params.set("subject_id", subjectId);
  if (divisionId) params.set("division_id", divisionId);
  if (from) params.set("date_from", from);
  if (to) params.set("date_to", to);
  const qs = params.toString();

  const hist = useQuery({
    queryKey: [`/attendance/history?${qs}`, token],
    queryFn: () => api(`/attendance/history${qs ? `?${qs}` : ""}`, token ?? ""),
    enabled: !!token,
  });

  const rows: HistRow[] = hist.data ?? [];

  async function exportCsv() {
    if (!subjectId) return;
    const res = await fetch(`${API_BASE}/attendance/subject/${subjectId}/export.csv`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return;
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-${subjectId}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="bg-white border rounded-2xl p-4 shadow-xs space-y-3">
      <div className="flex gap-2 flex-wrap">
        <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className={selectCls}>
          <option value="">All subjects</option>
          {(subjects.data ?? []).map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select value={divisionId} onChange={(e) => setDivisionId(e.target.value)} className={selectCls}>
          <option value="">All divisions</option>
          {(divisions.data ?? []).map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={selectCls} />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={selectCls} />
        {(subjectId || divisionId || from || to) && (
          <button onClick={() => { setSubjectId(""); setDivisionId(""); setFrom(""); setTo(""); }} className="text-xs text-gray-400 underline">clear</button>
        )}
        {showExport && (
          <button
            onClick={exportCsv}
            disabled={!subjectId}
            title={subjectId ? "Download CSV for the selected subject" : "Pick a subject first"}
            className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold disabled:opacity-40 transition"
          >
            Export CSV
          </button>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="text-xs text-gray-400 py-4 text-center">No records match.</p>
      ) : (
        <table className="w-full text-xs">
          <thead><tr className="text-left text-gray-400 border-b"><th className="pb-2">Date</th><th className="pb-2">Subject</th><th className="pb-2">Div</th><th className="pb-2">Student</th><th className="pb-2">Status</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b last:border-0 hover:bg-gray-50/80">
                <td className="py-2 text-gray-500">{r.session_date ?? "—"}</td>
                <td className="py-2 font-medium text-gray-900">{r.subject_name ?? "—"}</td>
                <td className="py-2 text-gray-500">{r.division_name ?? "—"}</td>
                <td className="py-2 text-gray-700">{r.user_name ?? "—"}</td>
                <td className={`py-2 font-semibold ${r.status === "PRESENT" ? "text-green-700" : "text-red-600"}`}>{r.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
