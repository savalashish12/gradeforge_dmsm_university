import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { Avatar, DataTable, EmptyState, PageHeader, ProgressBar, SearchInput, Skeleton, Tabs, WingBadge } from "../components/ui";
import { Icon } from "../lib/icons";
import emptySyllabus from "../assets/maroon/empty-syllabus.webp";

export function StudentSubjects({ token, initialSelectedId }: { token: string; initialSelectedId?: string }) {
  const [selectedId, setSelectedId] = useState(initialSelectedId ?? "");
  const [search, setSearch] = useState("");
  const [detailTab, setDetailTab] = useState("overview");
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
  const enrollmentsQ = useQuery({
    queryKey: ["/institute/student-enrollments", token],
    queryFn: () => api("/institute/student-enrollments", token ?? ""),
    enabled: !!token,
  });
  const pairsQ = useQuery({
    queryKey: ["/institute/teacher-subjects", token],
    queryFn: () => api("/institute/teacher-subjects", token ?? ""),
    enabled: !!token,
  });
  const subjects: any[] = q.data?.subjects ?? [];
  const attBySubject = new Map<string, any>(
    ((attQ.data as any)?.subjects ?? []).map((s: any) => [s.subject_id, s]),
  );
  const selected = subjects.find((s: any) => s.subject_id === selectedId) ?? null;
  const visibleSubjects = subjects.filter((s: any) =>
    !search || String(s.subject_name ?? "").toLowerCase().includes(search.trim().toLowerCase()),
  );
  const myDivs = new Set(((enrollmentsQ.data ?? []) as any[]).map((e) => e.division_id).filter(Boolean));
  const teacherBySubject = new Map<string, string>();
  for (const p of ((pairsQ.data ?? []) as any[])) {
    if (myDivs.has(p.division_id) && p.teacher_name) teacherBySubject.set(p.subject_id, p.teacher_name);
  }
  const wingColor = (w?: string | null) => (w === "junior" ? "#7c3aed" : w === "pg" ? "#059669" : "var(--brand)");

  return (
    <div className="space-y-4">
      <PageHeader
        title="My Subjects"
        subtitle="Enrolled subjects — marks appear here once your teacher publishes the subject."
      />
      <SearchInput value={search} onChange={setSearch} placeholder="Search subjects…" label="Search subjects" />
      {q.isLoading && <Skeleton lines={4} />}
      {q.isError && <p className="text-xs text-red-600">Could not load your subjects.</p>}
      {!q.isLoading && subjects.length === 0 && (
        <div className="bg-white border rounded-xl"><EmptyState title="No subjects yet" hint="Subjects appear once you are enrolled in a semester." illustration={<img src={emptySyllabus} alt="" width={600} height={450} loading="lazy" style={{ height: 110, width: "auto", maxWidth: "100%", objectFit: "contain" }} />} /></div>
      )}
      <div className="grid md:grid-cols-2 gap-3">
        {visibleSubjects.map((s: any) => {
          const att = attBySubject.get(s.subject_id);
          return (
            <button
              key={s.subject_id}
              onClick={() => setSelectedId(s.subject_id)}
              className={`gf-card is-interactive text-left overflow-hidden ${selectedId === s.subject_id ? "ring-2" : ""}`}
              style={selectedId === s.subject_id ? { boxShadow: "0 0 0 2px var(--brand)" } : undefined}
            >
              <span className="block h-1.5" style={{ background: wingColor(s.wing) }} aria-hidden="true" />
              <span className="block p-4">
              <span className="flex items-center justify-between gap-2">
                <span className="font-semibold" style={{ color: "var(--text)" }}>{s.subject_name}</span>
                <WingBadge wing={s.wing} />
              </span>
              {teacherBySubject.get(s.subject_id) && (
                <span className="flex items-center gap-1.5 text-[11px] mt-1.5" style={{ color: "var(--muted)" }}>
                  <Avatar name={teacherBySubject.get(s.subject_id)!} size={18} /> {teacherBySubject.get(s.subject_id)}
                </span>
              )}
              <div className="text-[11px] text-gray-500 mt-1">
                {s.published ? <>Marks: <span className="font-semibold text-gray-800">{s.pct}% ({s.grade})</span></> : "Results not published yet"}
                {att && <> · Attendance: <span className="font-semibold text-gray-800">{att.pct ?? "—"}%</span></>}
              </div>
              {att?.pct != null && <div className="mt-2"><ProgressBar value={att.pct} /></div>}
              <span className="gf-footer-link text-[11px] font-semibold inline-flex items-center gap-1 mt-2">Open <Icon name="arrowRight" size={12} /></span>
              </span>
            </button>
          );
        })}
      </div>

      {selected && (
        <section className="gf-card p-5 space-y-3" aria-label={`${selected.subject_name} detail`}>
          <h2 className="text-base font-bold flex items-center gap-2 flex-wrap" style={{ color: "var(--text)" }}>
            {selected.subject_name} <WingBadge wing={selected.wing} />
            {!selected.published && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">Not published yet</span>}
          </h2>
          <Tabs
            tabs={[
              { key: "overview", label: "Overview" },
              { key: "marks", label: "Marks" },
              { key: "attendance", label: "Attendance" },
            ]}
            active={detailTab}
            onChange={setDetailTab}
          />
          {detailTab === "overview" && (
            <div className="text-sm space-y-2" style={{ color: "var(--muted)" }}>
              <p>Credits: <strong style={{ color: "var(--text)" }}>{selected.credits}</strong>
                {teacherBySubject.get(selected.subject_id) && <> · Teacher: <strong style={{ color: "var(--text)" }}>{teacherBySubject.get(selected.subject_id)}</strong></>}
              </p>
              {selected.published ? (
                <p>Percentage <span className="font-bold" style={{ color: "var(--text)" }}>{selected.pct}%</span> · Grade <span className="font-bold" style={{ color: "var(--text)" }}>{selected.grade}</span>
                  {selected.points != null && <> · {selected.points} pts</>}</p>
              ) : (
                <p>Your teacher has not published results for this subject yet.</p>
              )}
              {attBySubject.get(selected.subject_id)?.pct != null && (
                <div>
                  <p>Attendance: <strong style={{ color: "var(--text)" }}>{attBySubject.get(selected.subject_id).pct}%</strong> ({attBySubject.get(selected.subject_id).present}/{attBySubject.get(selected.subject_id).total} sessions)</p>
                  <div className="relative mt-1.5 max-w-sm">
                    <ProgressBar value={attBySubject.get(selected.subject_id).pct} />
                    <span className="absolute -top-0.5" style={{ left: "75%", width: 2, height: 12, background: "var(--danger)" }} aria-hidden="true" />
                  </div>
                  <p className="text-[10px] mt-0.5">75% required</p>
                </div>
              )}
            </div>
          )}
          {detailTab === "marks" && (selected.published ? (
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
          ) : (
            <EmptyState title="Not published yet" hint="Component marks will appear here once your teacher publishes this subject." icon={<Icon name="marks" size={32} />} />
          ))}
          {detailTab === "attendance" && (
            attBySubject.get(selected.subject_id) ? (
              <div className="text-sm" style={{ color: "var(--muted)" }}>
                <p>Present <strong style={{ color: "var(--text)" }}>{attBySubject.get(selected.subject_id).present}</strong> of <strong style={{ color: "var(--text)" }}>{attBySubject.get(selected.subject_id).total}</strong> sessions ({attBySubject.get(selected.subject_id).pct ?? "—"}%)</p>
                <div className="relative mt-2 max-w-sm">
                  <ProgressBar value={attBySubject.get(selected.subject_id).pct ?? 0} />
                  <span className="absolute -top-0.5" style={{ left: "75%", width: 2, height: 12, background: "var(--danger)" }} aria-hidden="true" />
                </div>
                <p className="text-[10px] mt-0.5">75% required</p>
              </div>
            ) : (
              <EmptyState title="No attendance data yet" hint="Attendance appears after your first session." icon={<Icon name="attendance" size={32} />} />
            )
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
