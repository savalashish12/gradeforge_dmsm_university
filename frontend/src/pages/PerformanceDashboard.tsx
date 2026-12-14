import { useQuery } from "@tanstack/react-query";
import {
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
} from "recharts";
import { api } from "../lib/api";
import { downloadProgressReport } from "../lib/reportDownload";

const clsCls = (c: string) =>
  c === "Excellent"
    ? "bg-green-100 text-green-700 border-green-200"
    : c === "Good"
      ? "bg-blue-100 text-blue-700 border-blue-200"
      : "bg-amber-100 text-amber-800 border-amber-200";

const flagCls = "bg-red-100 text-red-700 border-red-200";

export default function PerformanceDashboard({ token }: { token: string }) {
  const q = useQuery({
    queryKey: ["/analytics/performance/student", token],
    queryFn: () => api("/analytics/performance/student", token ?? ""),
    enabled: !!token,
  });
  const d = q.data;
  if (!d) return <p className="text-xs text-gray-400 py-6 text-center">Loading performance…</p>;

  const radar = [
    { axis: "Attendance (20%)", value: d.attendance_pct },
    { axis: "Marks (50%)", value: d.marks_pct },
    { axis: "Assignments (20%)", value: d.assignments_pct },
    { axis: "AI Eval (10%)", value: d.eval_pct },
  ];

  return (
    <div className="space-y-6">
      <section className="bg-white border rounded-2xl p-5 shadow-xs flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">My Performance</h2>
          <p className="text-xs text-gray-500">Composite = attendance 20 · marks 50 · assignments 20 · AI eval 10</p>
          {(d.flags ?? []).length > 0 && (
            <div className="flex gap-1.5 mt-2 flex-wrap">
              {(d.flags ?? []).map((f: string) => (
                <span key={f} className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${flagCls}`}>
                  {f.replace("_", " ")}
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="text-right">
          <div className="text-3xl font-bold text-gray-900">{d.composite}%</div>
          <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${clsCls(d.classification)}`}>
            {d.classification}
          </span>
          <div className="mt-2">
            <button
              disabled={!d.user_id}
              onClick={async () => {
                try { await downloadProgressReport(token ?? "", d.user_id); }
                catch (e) { window.alert(e instanceof Error ? e.message : "Download failed"); }
              }}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold disabled:opacity-40"
            >
              Download progress report (PDF)
            </button>
          </div>
        </div>
      </section>

      <section className="bg-white border rounded-2xl p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-gray-800 mb-2">Score radar</h3>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radar} outerRadius="75%">
              <PolarGrid />
              <PolarAngleAxis dataKey="axis" tick={{ fontSize: 11 }} />
              <Radar dataKey="value" stroke="#2563eb" fill="#2563eb" fillOpacity={0.35} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="bg-white border rounded-2xl p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-gray-800 mb-3">Subject breakdown</h3>
        {(d.subjects ?? []).length === 0 ? (
          <p className="text-xs text-gray-400">No enrolled subjects yet.</p>
        ) : (
          <table className="w-full text-xs">
            <thead><tr className="text-left text-gray-400 border-b"><th className="pb-2">Subject</th><th className="pb-2 text-right">Marks %</th></tr></thead>
            <tbody>
              {(d.subjects ?? []).map((s: any) => (
                <tr key={s.subject_id} className="border-b last:border-0">
                  <td className="py-2 font-medium text-gray-900">{s.subject_name}</td>
                  <td className="py-2 text-right font-semibold">{s.pct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
