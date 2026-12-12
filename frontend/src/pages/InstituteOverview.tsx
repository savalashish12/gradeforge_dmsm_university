import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../lib/api";

export default function InstituteOverview({ token }: { token: string }) {
  const q = useQuery({
    queryKey: ["/analytics/performance/institute", token],
    queryFn: () => api("/analytics/performance/institute", token ?? ""),
    enabled: !!token,
  });
  const d = q.data;
  if (!d) return <p className="text-xs text-gray-400 py-6 text-center">Loading institute overview…</p>;

  const chart = (d.departments ?? []).map((x: any) => ({
    name: x.department_name?.slice(0, 14) ?? "?",
    mean: x.mean_composite,
    students: x.students,
  }));

  return (
    <div className="space-y-5">
      <section className="grid grid-cols-3 gap-3">
        {[
          { label: "Students", value: d.count },
          { label: "Mean composite", value: `${d.mean_composite}%` },
          { label: "Flagged", value: d.flagged_count },
        ].map((c) => (
          <div key={c.label} className="bg-white border rounded-2xl p-4 shadow-xs text-center">
            <div className="text-2xl font-bold text-gray-900">{c.value}</div>
            <div className="text-[11px] text-gray-500">{c.label}</div>
          </div>
        ))}
      </section>

      <section className="bg-white border rounded-2xl p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-gray-800 mb-2">Department comparison (mean composite %)</h3>
        {chart.length === 0 ? (
          <p className="text-xs text-gray-400">No department data yet.</p>
        ) : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart} margin={{ top: 10, right: 10, left: -10, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="mean" fill="#2563eb" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
}
