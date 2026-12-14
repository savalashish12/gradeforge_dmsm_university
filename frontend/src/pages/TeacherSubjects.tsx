import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { DataTable, EmptyState, Skeleton, StatCard, WingBadge } from "../components/ui";

export default function TeacherSubjects({ token, initialSelectedId }: { token: string; initialSelectedId?: string }) {
  const [selectedId, setSelectedId] = useState(initialSelectedId ?? "");
  const mineQ = useQuery({
    queryKey: ["/institute/teacher-subjects", token],
    queryFn: () => api("/institute/teacher-subjects", token ?? ""),
    enabled: !!token,
  });
  const summaryQ = useQuery({
    queryKey: [`/marks/subject/${selectedId}/summary`, token],
    queryFn: () => api(`/marks/subject/${selectedId}/summary`, token ?? ""),
    enabled: !!token && !!selectedId,
  });

  const assignments: any[] = mineQ.data ?? [];
  const subjects = [...new Map(assignments.map((a: any) => [a.subject_id, a.subject_name])).entries()]
    .map(([id, name]) => ({ id, name }));
  const summary: any = summaryQ.data;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">My Subjects</h1>
        <p className="text-xs text-gray-500 mt-1">Subjects assigned to you — pick one for class stats and components.</p>
      </div>
      {mineQ.isLoading && <Skeleton lines={3} />}
      {mineQ.isError && <p className="text-xs text-red-600">Could not load your subjects.</p>}
      {!mineQ.isLoading && subjects.length === 0 && (
        <div className="bg-white border rounded-xl"><EmptyState title="No subjects assigned yet" hint="Your HOD/admin assigns subjects to you." /></div>
      )}
      <div className="grid md:grid-cols-2 gap-3">
        {subjects.map((s: any) => (
          <button
            key={s.id}
            onClick={() => setSelectedId(s.id)}
            className={`text-left bg-white border rounded-xl p-4 shadow-xs ${selectedId === s.id ? "border-blue-400" : ""}`}
          >
            <span className="font-semibold text-gray-900">{s.name}</span>
            <span className="block text-[11px] text-gray-400 mt-0.5">
              {assignments.filter((a: any) => a.subject_id === s.id).map((a: any) => a.division_name).filter(Boolean).join(", ") || "—"}
            </span>
          </button>
        ))}
      </div>

      {selectedId && summaryQ.isLoading && <Skeleton lines={3} />}
      {selectedId && summary && (
        <section className="bg-white border rounded-xl p-4 shadow-xs space-y-3">
          <h2 className="text-sm font-semibold text-gray-800 flex items-center gap-2">
            {summary.subject_name} <WingBadge wing={summary.wing} />
            {summary.published && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-800 border border-green-200">Published</span>}
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatCard label="Students" value={summary.stats?.count ?? 0} tone="primary" />
            <StatCard label="Class average %" value={summary.stats?.mean ?? "—"} tone="accent" />
            <StatCard label="Highest %" value={summary.stats?.max ?? "—"} tone="green" />
            <StatCard label="Weight total" value={`${summary.weight_total ?? 0}%`} tone="violet" />
          </div>
          <DataTable
            columns={[
              { key: "name", label: "Component", render: (c: any) => <span className="font-medium">{c.name}</span> },
              { key: "component_type", label: "Type", render: (c: any) => <span className="text-gray-500 capitalize">{c.component_type}</span> },
              { key: "max_marks", label: "Max" },
              { key: "weight_pct", label: "Weight %" },
            ]}
            rows={(summary.components ?? []) as any}
            emptyTitle="No components configured yet — add them in the Gradebook."
          />
        </section>
      )}
    </div>
  );
}
