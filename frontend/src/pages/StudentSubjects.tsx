import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { DataTable, EmptyState, ProgressBar, Skeleton, WingBadge } from "../components/ui";

export function StudentSubjects({ token, initialSelectedId }: { token: string; initialSelectedId?: string }) {
  const [selectedId, setSelectedId] = useState(initialSelectedId ?? "");
  const q = useQuery({
    queryKey: ["/marks/mine/subjects", token],
    queryFn: () => api("/marks/mine/subjects", token ?? ""),
    enabled: !!token,
  });
  const attQ = useQuery({
    queryKey: ["/attendance/summary", token],
    queryFn: () => api("/attendance/summary", token ?? ""),
    enabled: !!token,
  });
  const subjects: any[] = q.data?.subjects ?? [];
  const attBySubject = new Map<string, any>(
    ((attQ.data as any)?.subjects ?? []).map((s: any) => [s.subject_id, s]),
  );
  const selected = subjects.find((s: any) => s.subject_id === selectedId) ?? null;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">My Subjects</h1>
        <p className="text-xs text-gray-500 mt-1">Enrolled subjects — marks appear here once your teacher publishes the subject.</p>
      </div>
      {q.isLoading && <Skeleton lines={4} />}
      {q.isError && <p className="text-xs text-red-600">Could not load your subjects.</p>}
      {!q.isLoading && subjects.length === 0 && (
        <div className="bg-white border rounded-xl"><EmptyState title="No subjects yet" hint="Subjects appear once you are enrolled in a semester." /></div>
      )}
      <div className="grid md:grid-cols-2 gap-3">
        {subjects.map((s: any) => {
          const att = attBySubject.get(s.subject_id);
          return (
            <button
              key={s.subject_id}
              onClick={() => setSelectedId(s.subject_id)}
              className={`text-left bg-white border rounded-xl p-4 shadow-xs ${selectedId === s.subject_id ? "border-blue-400" : ""}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-gray-900">{s.subject_name}</span>
                <WingBadge wing={s.wing} />
              </div>
              <div className="text-[11px] text-gray-500 mt-1">
                {s.published ? <>Marks: <span className="font-semibold text-gray-800">{s.pct}% ({s.grade})</span></> : "Results not published yet"}
                {att && <> · Attendance: <span className="font-semibold text-gray-800">{att.pct ?? "—"}%</span></>}
              </div>
              {att?.pct != null && <div className="mt-2"><ProgressBar value={att.pct} /></div>}
            </button>
          );
        })}
      </div>

      {selected && (
        <section className="bg-white border rounded-xl p-4 shadow-xs space-y-3">
          <h2 className="text-sm font-semibold text-gray-800 flex items-center gap-2">
            {selected.subject_name} <WingBadge wing={selected.wing} />
            {!selected.published && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">Not published yet</span>}
          </h2>
          {selected.published ? (
            <>
              <p className="text-xs text-gray-600">Percentage <span className="font-bold">{selected.pct}%</span> · Grade <span className="font-bold">{selected.grade}</span>
                {selected.points != null && <> · {selected.points} pts</>} · {selected.credits} credits</p>
              <DataTable
                columns={[
                  { key: "component_name", label: "Component", render: (c: any) => <span className="font-medium">{c.component_name}</span> },
                  { key: "component_type", label: "Type", render: (c: any) => <span className="text-gray-500 capitalize">{c.component_type}</span> },
                  { key: "weight_pct", label: "Weight", render: (c: any) => `${c.weight_pct}%` },
                  { key: "obtained", label: "Marks", render: (c: any) => <span className="font-semibold">{c.obtained === null ? "—" : `${c.obtained} / ${c.max_marks}`}</span> },
                ]}
                rows={(selected.components ?? []) as any}
                emptyTitle="No components yet."
              />
            </>
          ) : (
            <p className="text-xs text-gray-400">Your teacher has not published results for this subject yet.</p>
          )}
        </section>
      )}
    </div>
  );
}

export function StudentResults({ token }: { token: string }) {
  const q = useQuery({
    queryKey: ["/marks/mine/transcript", token],
    queryFn: () => api("/marks/mine/transcript", token ?? ""),
    enabled: !!token,
  });
  const t: any = q.data;
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">My Results</h1>
        <p className="text-xs text-gray-500 mt-1">Published term results — SGPA/CGPA for UG/PG, overall % and class for Junior.</p>
      </div>
      {q.isLoading && <Skeleton lines={4} />}
      {q.isError && <p className="text-xs text-red-600">Could not load your results.</p>}
      {t && (
        <>
          <div className="flex gap-2 flex-wrap">
            {t.cgpa !== null && t.cgpa !== undefined && (
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-green-100 text-green-800 border border-green-200">CGPA {t.cgpa}</span>
            )}
            {(t.backlogs ?? []).length > 0 && (
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-red-100 text-red-700 border border-red-200">
                {(t.backlogs ?? []).length} backlog(s): {(t.backlogs ?? []).map((b: any) => b.subject_name ?? b.name).join(", ")}
              </span>
            )}
            {t.wing && <WingBadge wing={t.wing} />}
          </div>
          {(t.terms ?? []).length === 0 ? (
            <div className="bg-white border rounded-xl"><EmptyState title="No published results yet" hint="Results appear here after your teacher publishes a subject." /></div>
          ) : (
            (t.terms ?? []).map((term: any) => (
              <section key={term.semester_id} className="bg-white border rounded-xl p-4 shadow-xs">
                <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                  <h2 className="text-sm font-semibold text-gray-800">{term.term_label}</h2>
                  <span className="text-xs text-gray-500">
                    {term.sgpa !== null && term.sgpa !== undefined ? `SGPA ${term.sgpa}` : `Overall ${term.overall_pct}%`} · {term.result}
                  </span>
                </div>
                <DataTable
                  columns={[
                    { key: "name", label: "Subject", render: (s: any) => <span className="font-medium">{s.name ?? s.subject_name}</span> },
                    { key: "credits", label: "Credits" },
                    { key: "pct", label: "%", render: (s: any) => <span className="font-semibold">{s.pct}%</span> },
                    { key: "grade", label: "Grade" },
                    { key: "points", label: "Points" },
                  ]}
                  rows={(term.subjects ?? []) as any}
                  emptyTitle="No subjects in this term."
                />
                {(term.failed_subjects ?? []).length > 0 && (
                  <p className="text-[11px] text-red-600 mt-2">Backlogs: {(term.failed_subjects ?? []).join(", ")}</p>
                )}
              </section>
            ))
          )}
        </>
      )}
    </div>
  );
}
