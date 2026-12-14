import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { downloadProgressReport } from "../lib/reportDownload";

const selectCls = "border rounded-lg px-3 py-2 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500";

const clsCls = (c: string) =>
  c === "Excellent"
    ? "text-green-700"
    : c === "Good"
      ? "text-blue-700"
      : "text-amber-700";

export default function ClassPerformance({ token }: { token: string }) {
  const [divisionId, setDivisionId] = useState("");

  const mine = useQuery({
    queryKey: ["/institute/teacher-subjects", token],
    queryFn: () => api("/institute/teacher-subjects", token ?? ""),
    enabled: !!token,
  });
  const divisions = [...new Map(
    ((mine.data ?? []) as any[]).map((a: any) => [a.division_id, a.division_name])
  ).entries()].map(([id, name]) => ({ id, name }));

  const cls = useQuery({
    queryKey: [`/analytics/performance/class/${divisionId}`, token],
    queryFn: () => api(`/analytics/performance/class/${divisionId}`, token ?? ""),
    enabled: !!token && !!divisionId,
  });
  const students: any[] = cls.data?.students ?? [];
  const flagged: any[] = cls.data?.flagged ?? [];

  return (
    <div className="space-y-4">
      <div className="bg-white border rounded-2xl p-4 shadow-xs flex gap-3 items-end flex-wrap">
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1">
          <span>Class (your divisions)</span>
          <select value={divisionId} onChange={(e) => setDivisionId(e.target.value)} className={selectCls}>
            <option value="">— pick —</option>
            {divisions.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        {cls.data && (
          <div className="text-xs text-gray-600 ml-auto">
            {cls.data.count} students · mean <span className="font-bold">{cls.data.mean_composite}%</span> ·{" "}
            <span className={flagged.length > 0 ? "text-red-600 font-semibold" : ""}>{flagged.length} flagged</span>
          </div>
        )}
      </div>

      {!divisionId ? (
        <p className="text-xs text-gray-400 py-6 text-center">Pick a class to see performance.</p>
      ) : students.length === 0 ? (
        <p className="text-xs text-gray-400 py-6 text-center">No students enrolled in this class.</p>
      ) : (
        <div className="bg-white border rounded-2xl p-4 shadow-xs">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-gray-400 border-b">
                <th className="pb-2">Student</th><th className="pb-2 text-right">Att</th>
                <th className="pb-2 text-right">Marks</th><th className="pb-2 text-right">Composite</th>
                <th className="pb-2">Level</th><th className="pb-2">Flags</th><th className="pb-2 text-right">Report</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s: any) => (
                <tr key={s.user_id} className="border-b last:border-0 hover:bg-gray-50/80">
                  <td className="py-2 font-medium text-gray-900">{s.student_name}</td>
                  <td className="py-2 text-right text-gray-500">{s.attendance_pct}%</td>
                  <td className="py-2 text-right text-gray-500">{s.marks_pct}%</td>
                  <td className="py-2 text-right font-bold">{s.composite}%</td>
                  <td className={`py-2 font-semibold ${clsCls(s.classification)}`}>{s.classification}</td>
                  <td className="py-2">
                    {s.flags.length === 0 ? <span className="text-gray-300">—</span> : (
                      <span className="text-[10px] font-bold text-red-700">{s.flags.join(", ")}</span>
                    )}
                  </td>
                  <td className="py-2 text-right">
                    <button
                      onClick={async () => {
                        try { await downloadProgressReport(token ?? "", s.user_id); }
                        catch (e) { window.alert(e instanceof Error ? e.message : "Download failed"); }
                      }}
                      className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-[11px] font-semibold border border-blue-200"
                    >
                      PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
