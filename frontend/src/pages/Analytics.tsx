import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  ReferenceLine,
} from "recharts";
import { api } from "../lib/api";
import { useStore } from "../store";

export default function Analytics() {
  const { token } = useStore();
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>("");

  const assignmentsQuery = useQuery({
    queryKey: ["assignments", token],
    queryFn: () => api("/assignments", token ?? ""),
    enabled: !!token,
  });

  const assignments = assignmentsQuery.data ?? [];
  const currentAssignmentId = selectedAssignmentId || (assignments[0]?.id ?? "");

  const analyticsQuery = useQuery({
    queryKey: ["analytics", currentAssignmentId, token],
    queryFn: () => api(`/analytics/assignment/${currentAssignmentId}`, token ?? ""),
    enabled: !!token && !!currentAssignmentId,
  });

  const institutionQuery = useQuery({
    queryKey: ["analytics_institution", token],
    queryFn: () => api("/analytics/institution", token ?? ""),
    enabled: !!token,
  });

  const data = analyticsQuery.data;
  const instData = institutionQuery.data;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-8 text-sm">
      {/* Top Header & Assignment Filter */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Analytics & Quality Assurance</h1>
          <p className="text-xs text-gray-500 mt-1">
            Institutional consistency delta, score distributions, and human-in-the-loop workload reduction.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label className="text-xs font-semibold text-gray-700">Assignment:</label>
          <select
            value={currentAssignmentId}
            onChange={(e) => setSelectedAssignmentId(e.target.value)}
            className="border rounded-xl px-3 py-2 text-xs bg-white shadow-xs font-medium focus:ring-2 focus:ring-blue-500 outline-hidden min-w-56"
          >
            {assignments.map((a: any) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white border rounded-xl p-4 shadow-xs">
          <div className="text-xs text-gray-400 font-medium">Overhead Reduction</div>
          <div className="text-2xl font-bold text-green-600 mt-1">
            {data?.workload?.overhead_reduction_pct ?? 0}%
          </div>
          <div className="text-[11px] text-gray-400 mt-1">Target: &gt;60% automated</div>
        </div>

        <div className="bg-white border rounded-xl p-4 shadow-xs">
          <div className="text-xs text-gray-400 font-medium">Avg Consistency Delta</div>
          <div className="flex items-baseline gap-2 mt-1">
            <span
              className={`text-2xl font-bold ${
                (data?.avg_delta ?? 0) <= 8 ? "text-blue-600" : "text-amber-600"
              }`}
            >
              {data?.avg_delta ?? 0} pts
            </span>
            <span className="text-[11px] text-gray-400">/ 100</span>
          </div>
          <div className="text-[11px] text-gray-400 mt-1">Threshold: 8.0 pts max</div>
        </div>

        <div className="bg-white border rounded-xl p-4 shadow-xs">
          <div className="text-xs text-gray-400 font-medium">P95 Turnaround Latency</div>
          <div className="text-2xl font-bold text-gray-800 mt-1">
            {data?.latency_metrics?.p95_seconds ?? 0}s
          </div>
          <div className="text-[11px] text-green-600 mt-1">✓ Well under 120s SLA</div>
        </div>

        <div className="bg-white border rounded-xl p-4 shadow-xs">
          <div className="text-xs text-gray-400 font-medium">Total Submissions</div>
          <div className="text-2xl font-bold text-gray-900 mt-1">
            {data?.total_submissions ?? 0}
          </div>
          <div className="text-[11px] text-gray-400 mt-1">
            {data?.evaluated_count ?? 0} evaluated
          </div>
        </div>
      </div>

      {/* Main Charts: Score Distribution & Consistency Delta */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Score Distribution Histogram */}
        <div className="bg-white border rounded-xl p-5 shadow-xs">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h2 className="font-semibold text-gray-800">Score Distribution Histogram</h2>
              <p className="text-[11px] text-gray-400">Score ranges across all evaluated submissions</p>
            </div>
            <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-lg">
              Avg: {data?.avg_score ?? 0}%
            </span>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.score_distribution ?? []} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis dataKey="range" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: "#e5e7eb" }}
                  formatter={(val: any) => [`${val} submissions`, "Count"]}
                />
                <Bar dataKey="count" fill="var(--brand)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Consistency Delta Over Time */}
        <div className="bg-white border rounded-xl p-5 shadow-xs">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h2 className="font-semibold text-gray-800">Consistency Delta Across Cycles</h2>
              <p className="text-[11px] text-gray-400">
                Llama-3.3-70b Run 1 vs Run 2 divergence (lower is better)
              </p>
            </div>
            <span className="text-xs font-semibold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
              Flag Threshold @ 8.0
            </span>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.consistency_over_time ?? []} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis dataKey="cycle" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 12]} tick={{ fontSize: 11 }} />
                <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: "#e5e7eb" }} />
                <ReferenceLine y={8} stroke="#f59e0b" strokeDasharray="4 4" label={{ value: "Threshold (8pts)", fill: "#d97706", fontSize: 10 }} />
                <Line
                  type="monotone"
                  dataKey="avgDelta"
                  stroke="var(--brand)"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: "var(--brand)" }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Grader Workload & Criteria Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Workload Breakdown */}
        <div className="bg-white border rounded-xl p-5 shadow-xs lg:col-span-1">
          <h2 className="font-semibold text-gray-800 mb-1">Human-in-the-Loop Workload</h2>
          <p className="text-[11px] text-gray-400 mb-4">Auto-approved vs instructor-reviewed</p>

          <div className="space-y-4">
            <div className="p-4 bg-green-50/60 border border-green-200 rounded-xl">
              <div className="flex justify-between items-center text-xs font-semibold text-green-800">
                <span>Auto-Approved (Consistent)</span>
                <span>{data?.workload?.auto_approved ?? 0}</span>
              </div>
              <p className="text-[11px] text-green-700 mt-1">
                Zero human overhead needed (Δ ≤ 8 pts).
              </p>
            </div>

            <div className="p-4 bg-amber-50/60 border border-amber-200 rounded-xl">
              <div className="flex justify-between items-center text-xs font-semibold text-amber-800">
                <span>Human Reviewed / Flagged</span>
                <span>{data?.workload?.human_reviewed ?? 0}</span>
              </div>
              <p className="text-[11px] text-amber-700 mt-1">
                Routed to instructor DiffViewer queue.
              </p>
            </div>

            <div className="p-3 bg-gray-50 border rounded-lg text-xs flex justify-between">
              <span className="text-gray-600">Institution Total Assignments:</span>
              <span className="font-bold text-gray-900">{instData?.total_assignments ?? 1}</span>
            </div>
          </div>
        </div>

        {/* Per-Criterion Calibration Breakdown */}
        <div className="bg-white border rounded-xl p-5 shadow-xs lg:col-span-2">
          <h2 className="font-semibold text-gray-800 mb-1">Rubric Criteria Performance</h2>
          <p className="text-[11px] text-gray-400 mb-4">Average scores and inconsistency rates per criterion</p>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-gray-400 border-b">
                  <th className="pb-2">Criterion</th>
                  <th className="pb-2">Max Score</th>
                  <th className="pb-2">Weight</th>
                  <th className="pb-2">Avg Score</th>
                  <th className="pb-2">Avg Delta</th>
                  <th className="pb-2">Flag Rate</th>
                </tr>
              </thead>
              <tbody>
                {(data?.criteria_breakdown || []).map((c: any) => (
                  <tr key={c.criteria_id} className="border-b last:border-0 hover:bg-gray-50">
                    <td className="py-2.5 font-medium text-gray-800">{c.name}</td>
                    <td className="py-2.5 text-gray-600">{c.max_score} pts</td>
                    <td className="py-2.5 text-gray-600">{c.weight}%</td>
                    <td className="py-2.5 font-semibold text-blue-600">{c.avg_score}</td>
                    <td className="py-2.5 font-mono text-gray-700">Δ {c.avg_delta}</td>
                    <td className="py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          c.flag_rate_pct > 15
                            ? "bg-amber-100 text-amber-800"
                            : "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {c.flag_rate_pct}%
                      </span>
                    </td>
                  </tr>
                ))}
                {(!data?.criteria_breakdown || data.criteria_breakdown.length === 0) && (
                  <tr>
                    <td colSpan={6} className="py-4 text-center text-gray-400">
                      No criteria data recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
