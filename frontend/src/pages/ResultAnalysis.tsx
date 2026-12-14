import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { downloadProgressReport } from "../lib/reportDownload";

export default function ResultAnalysis({ token }: { token: string }) {
  const [divisionId, setDivisionId] = useState("");
  const divisionsQ = useQuery({
    queryKey: ["/institute/divisions", token],
    queryFn: () => api("/institute/divisions", token ?? ""),
    enabled: !!token,
  });
  const divisions: any[] = divisionsQ.data ?? [];

  const analysisQ = useQuery({
    queryKey: [`/marks/class/${divisionId}/result-analysis`, token],
    queryFn: () => api(`/marks/class/${divisionId}/result-analysis`, token ?? ""),
    enabled: !!token && !!divisionId,
  });
  const a: any = analysisQ.data;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Result Analysis</h1>
        <p className="text-xs text-gray-500 mt-1">Pass %, toppers and subject-wise failures for a division.</p>
      </div>

      <div className="bg-white border rounded-2xl p-4 shadow-xs">
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1 w-64">
          <span>Division</span>
          <select value={divisionId} onChange={(e) => setDivisionId(e.target.value)} className="border rounded-lg px-3 py-2 text-xs bg-white">
            <option value="">— pick a division —</option>
            {divisions.map((d: any) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </label>
      </div>

      {analysisQ.isLoading && <p className="text-xs text-gray-400">Loading analysis…</p>}
      {analysisQ.isError && <p className="text-xs text-red-600">Could not load analysis — you may not have access to this division.</p>}

      {a && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              ["Students", a.student_count],
              ["Pass %", `${a.pass_percent}%`],
              ["Average %", `${a.average_pct}%`],
              ["Wing", a.wing ?? "—"],
            ].map(([label, value]) => (
              <div key={label} className="bg-white border rounded-2xl p-4 shadow-xs">
                <div className="text-[11px] text-gray-400">{label}</div>
                <div className="text-xl font-bold text-gray-900">{value}</div>
              </div>
            ))}
          </div>

          <div className="bg-white border rounded-2xl p-4 shadow-xs">
            <h2 className="text-sm font-semibold text-gray-800 mb-2">Toppers</h2>
            {(a.toppers ?? []).length === 0 ? (
              <p className="text-xs text-gray-400">No students yet.</p>
            ) : (
              <ol className="space-y-1 text-xs">
                {(a.toppers ?? []).map((t: any, i: number) => (
                  <li key={t.user_id} className="flex justify-between border-b last:border-0 py-1">
                    <span>{i + 1}. {t.student_name}</span>
                    <span className="flex items-center gap-2">
                      <span className="text-gray-500">{t.overall_pct}% ({t.grade})</span>
                      <button
                        onClick={async () => {
                          try { await downloadProgressReport(token ?? "", t.user_id); }
                          catch (e) { window.alert(e instanceof Error ? e.message : "Download failed"); }
                        }}
                        className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-[11px] font-semibold border border-blue-200"
                      >
                        PDF
                      </button>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div className="bg-white border rounded-2xl overflow-hidden shadow-xs">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-gray-400 border-b bg-gray-50/50">
                  <th className="p-3">Subject</th>
                  <th className="p-3 text-right">Failures</th>
                </tr>
              </thead>
              <tbody>
                {(a.subject_failures ?? []).map((s: any) => (
                  <tr key={s.subject_id} className="border-b last:border-0">
                    <td className="p-3 font-medium text-gray-900">{s.subject_name}</td>
                    <td className={`p-3 text-right font-semibold ${s.failure_count > 0 ? "text-red-600" : "text-gray-500"}`}>{s.failure_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
