import { useState } from "react";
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
import { EmptyState, ErrorState, Skeleton, Spinner, useToast } from "../components/ui";
import { Icon } from "../lib/icons";
import emptySyllabus from "../assets/maroon/empty-syllabus.webp";

const FLAG_ACTIONS: Record<string, string> = {
  low_attendance: "Attend the next entry/exit sessions to climb back above 75%.",
  low_marks: "Revise weak components and attempt pending assignments first.",
  low_composite: "Marks carry 50% of your composite — start there.",
  missing_submissions: "Submit pending assignments before their due dates.",
};

const clsCls = (c: string) =>
  c === "Excellent"
    ? "bg-green-100 text-green-700 border-green-200"
    : c === "Good"
      ? "bg-blue-100 text-blue-700 border-blue-200"
      : "bg-amber-100 text-amber-800 border-amber-200";

export default function PerformanceDashboard({ token }: { token: string }) {
  const q = useQuery({
    queryKey: ["/analytics/performance/student", token],
    queryFn: () => api("/analytics/performance/student", token ?? ""),
    enabled: !!token,
  });
  const toast = useToast();
  const [downloading, setDownloading] = useState(false);
  const d = q.data;
  if (q.isLoading) {
    return (
      <div className="space-y-4" aria-label="Loading performance">
        <Skeleton variant="card" />
        <Skeleton variant="chart" />
      </div>
    );
  }
  if (q.isError || !d) {
    return <ErrorState title="Could not load your performance" message="Check your connection and try again." onRetry={() => q.refetch()} />;
  }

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
            <p className="text-xs font-semibold mt-2" style={{ color: "var(--danger)" }}>
              {(d.flags ?? []).length} flag{(d.flags ?? []).length === 1 ? "" : "s"} need attention — see actions below.
            </p>
          )}
        </div>
        <div className="flex flex-col items-end gap-2">
          <span className="relative inline-flex items-center justify-center" role="img" aria-label={`Composite score ${d.composite} percent`}>
            <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
              <circle cx="48" cy="48" r="40" fill="none" stroke="var(--border)" strokeWidth="8" />
              <circle
                cx="48" cy="48" r="40" fill="none"
                stroke="var(--brand)" strokeWidth="8" strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 40}
                strokeDashoffset={2 * Math.PI * 40 * (1 - (Number(d.composite) || 0) / 100)}
                transform="rotate(-90 48 48)"
                style={{ transition: "stroke-dashoffset .7s ease" }}
              />
            </svg>
            <span className="absolute text-xl font-bold" style={{ color: "var(--text)" }}>{d.composite}%</span>
          </span>
          <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${clsCls(d.classification)}`}>
            {d.classification}
          </span>
          <button
            type="button"
            disabled={!d.user_id || downloading}
            onClick={async () => {
              setDownloading(true);
              try {
                await downloadProgressReport(token ?? "", d.user_id);
                toast.show("Progress report downloaded.", "success");
              } catch (e) {
                toast.show(e instanceof Error ? e.message : "Download failed", "error");
              } finally {
                setDownloading(false);
              }
            }}
            className="gf-btn-primary text-xs disabled:opacity-40"
            style={{ padding: ".5rem .9rem" }}
          >
            {downloading ? <Spinner size={14} /> : <Icon name="download" size={14} />}
            {downloading ? "Preparing PDF…" : "Download progress report (PDF)"}
          </button>
        </div>
      </section>

      <section className="bg-white border rounded-2xl p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-gray-800 mb-2">Score radar</h3>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radar} outerRadius="75%">
              <PolarGrid stroke="var(--border)" />
              <PolarAngleAxis dataKey="axis" tick={{ fontSize: 11, fill: "var(--muted)" }} />
              <Radar dataKey="value" stroke="var(--brand)" fill="var(--brand)" fillOpacity={0.35} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {(d.flags ?? []).length > 0 && (
        <section className="bg-white border rounded-2xl p-5 shadow-xs" aria-label="Flags and suggested actions">
          <h3 className="text-sm font-semibold text-gray-800 mb-3 flex items-center gap-2">
            <span style={{ color: "var(--danger)" }} aria-hidden="true"><Icon name="alerts" size={16} /></span>
            Flags &amp; suggested actions
          </h3>
          <ul className="space-y-2.5">
            {(d.flags ?? []).map((f: string) => (
              <li key={f} className="flex items-start gap-2.5 rounded-xl border p-3" style={{ borderColor: "var(--border)", background: "color-mix(in srgb, var(--danger) 5%, var(--surface))" }}>
                <span className="mt-0.5 shrink-0" style={{ color: "var(--danger)" }} aria-hidden="true"><Icon name="alerts" size={16} /></span>
                <span>
                  <span className="block text-sm font-semibold capitalize" style={{ color: "var(--text)" }}>{f.replace(/_/g, " ")}</span>
                  <span className="block text-xs mt-0.5" style={{ color: "var(--muted)" }}>
                    {FLAG_ACTIONS[f] ?? "Review this area with your teacher during the next class."}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="bg-white border rounded-2xl p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-gray-800 mb-3">Subject breakdown</h3>
        {(d.subjects ?? []).length === 0 ? (
          <EmptyState title="No enrolled subjects yet" hint="Subjects appear here once you are enrolled in a semester." illustration={<img src={emptySyllabus} alt="" width={600} height={450} loading="lazy" style={{ height: 110, width: "auto", maxWidth: "100%", objectFit: "contain" }} />} />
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
      {toast.node}
    </div>
  );
}
