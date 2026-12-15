import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { API_BASE, api } from "../lib/api";
import {
  Avatar, DataTable, EmptyState, ErrorState, PageHeader, Select, Skeleton, Spinner,
  StatCard, StatusPill, Tabs, WingBadge, useToast,
} from "../components/ui";
import { Icon } from "../lib/icons";

/** Teacher subjects with detail tabs: Students roster, Attendance, Assignments, Marks. */
export default function TeacherSubjects({ token, initialSelectedId }: { token: string; initialSelectedId?: string }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [selectedId, setSelectedId] = useState(initialSelectedId ?? "");
  const [detailTab, setDetailTab] = useState("students");
  const [divisionId, setDivisionId] = useState("");
  const [exporting, setExporting] = useState(false);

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
  const rosterQ = useQuery({
    queryKey: [`/institute/student-enrollments?division_id=${divisionId}`, token],
    queryFn: () => api(`/institute/student-enrollments?division_id=${divisionId}`, token ?? ""),
    enabled: !!token && !!divisionId && detailTab === "students",
  });
  const histQ = useQuery({
    queryKey: [`/attendance/history?subject_id=${selectedId}`, token],
    queryFn: () => api(`/attendance/history?subject_id=${selectedId}`, token ?? ""),
    enabled: !!token && !!selectedId && detailTab === "attendance",
  });
  const assignmentsQ = useQuery({
    queryKey: ["assignments", token],
    queryFn: () => api("/assignments", token ?? ""),
    enabled: !!token && detailTab === "assignments",
  });

  const assignments: any[] = mineQ.data ?? [];
  const subjects = [...new Map(assignments.map((a: any) => [a.subject_id, a.subject_name])).entries()]
    .map(([id, name]) => ({ id, name }));
  const summary: any = summaryQ.data;

  const divisionsForSelected = selectedId
    ? [...new Map(assignments.filter((a: any) => a.subject_id === selectedId && a.division_id).map((a: any) => [a.division_id, a.division_name])).entries()]
        .map(([id, name]) => ({ value: String(id), label: String(name ?? "Division") }))
    : [];

  useEffect(() => {
    if (divisionsForSelected.length > 0 && !divisionsForSelected.some((d) => d.value === divisionId)) {
      setDivisionId(divisionsForSelected[0].value);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, assignments.length]);

  const roster: any[] = rosterQ.data ?? [];
  const hist: any[] = histQ.data ?? [];
  const presentCount = hist.filter((h) => String(h.status).toUpperCase() === "PRESENT").length;
  const attPct = hist.length ? Math.round((presentCount / hist.length) * 100) : null;

  async function exportCsv() {
    if (!selectedId) return;
    setExporting(true);
    try {
      const res = await fetch(`${API_BASE}/attendance/subject/${selectedId}/export.csv`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `attendance-${selectedId}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.show("Attendance CSV downloaded.", "success");
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Export failed", "error");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="My Subjects"
        subtitle="Subjects assigned to you — pick one for roster, attendance, assignments and marks."
      />
      {mineQ.isLoading && <Skeleton lines={3} />}
      {mineQ.isError && (
        <ErrorState title="Could not load your subjects" message="Check your connection and try again." onRetry={() => mineQ.refetch()} />
      )}
      {!mineQ.isLoading && subjects.length === 0 && (
        <EmptyState title="No subjects assigned yet" hint="Your HOD/admin assigns subjects to you." icon={<Icon name="subjects" size={34} />} />
      )}
      <div className="grid md:grid-cols-2 gap-3">
        {subjects.map((s: any) => (
          <button
            key={s.id}
            type="button"
            onClick={() => { setSelectedId(s.id); setDetailTab("students"); }}
            aria-current={selectedId === s.id ? "true" : undefined}
            className={`gf-card is-interactive text-left p-4 ${selectedId === s.id ? "" : ""}`}
            style={selectedId === s.id ? { boxShadow: "0 0 0 2px var(--brand)" } : undefined}
          >
            <span className="font-semibold block" style={{ color: "var(--text)" }}>{s.name}</span>
            <span className="block text-[11px] mt-0.5" style={{ color: "var(--muted)" }}>
              {assignments.filter((a: any) => a.subject_id === s.id).map((a: any) => a.division_name).filter(Boolean).join(", ") || "—"}
            </span>
          </button>
        ))}
      </div>

      {selectedId && summaryQ.isLoading && <Skeleton lines={4} />}
      {selectedId && summary && (
        <section className="gf-card p-5 space-y-4" aria-label={`${summary.subject_name} detail`}>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <h2 className="text-base font-bold flex items-center gap-2" style={{ color: "var(--text)" }}>
              {summary.subject_name} <WingBadge wing={summary.wing} />
              {summary.published && <StatusPill status="published" label="Published" />}
            </h2>
            <div className="flex gap-2 flex-wrap">
              <button type="button" className="gf-btn-primary text-xs" style={{ padding: ".45rem .8rem" }} onClick={() => navigate("/teacher/attendance")}>
                <Icon name="attendance" size={14} /> Start attendance
              </button>
              <button type="button" className="gf-btn-ghost text-xs" style={{ padding: ".45rem .8rem" }} onClick={() => navigate("/teacher/assignments")}>
                New assignment
              </button>
              <button type="button" className="gf-btn-ghost text-xs" style={{ padding: ".45rem .8rem" }} onClick={() => navigate("/teacher/gradebook")}>
                Open gradebook
              </button>
              <button type="button" className="gf-btn-ghost text-xs" style={{ padding: ".45rem .8rem" }} disabled={exporting} onClick={exportCsv}>
                {exporting ? <Spinner size={13} /> : <Icon name="download" size={14} />} Export CSV
              </button>
            </div>
          </div>

          <Tabs
            tabs={[
              { key: "students", label: "Students" },
              { key: "attendance", label: "Attendance" },
              { key: "assignments", label: "Assignments" },
              { key: "marks", label: "Marks" },
            ]}
            active={detailTab}
            onChange={setDetailTab}
          />

          {detailTab === "students" && (
            <div className="space-y-3">
              {divisionsForSelected.length > 1 && (
                <Select label="Division" value={divisionId} onChange={setDivisionId} options={divisionsForSelected} />
              )}
              {rosterQ.isLoading ? (
                <Skeleton variant="table" lines={4} />
              ) : rosterQ.isError ? (
                <ErrorState title="Could not load the roster" onRetry={() => rosterQ.refetch()} />
              ) : (
                <DataTable
                  columns={[
                    {
                      key: "student_name", label: "Student", render: (e: any) => (
                        <span className="inline-flex items-center gap-2">
                          <Avatar name={e.student_name ?? e.name ?? "Student"} size={24} />
                          <span className="font-medium">{e.student_name ?? e.name ?? e.user_name ?? "—"}</span>
                        </span>
                      ),
                    },
                    { key: "roll_number", label: "Roll no.", render: (e: any) => e.roll_number ?? "—" },
                    { key: "email", label: "Email", render: (e: any) => e.email ?? "—" },
                    { key: "division_name", label: "Division", render: (e: any) => e.division_name ?? "—" },
                  ]}
                  rows={roster as any}
                  searchKey="student_name"
                  emptyTitle="No students enrolled in this division yet."
                />
              )}
            </div>
          )}

          {detailTab === "attendance" && (
            <div className="space-y-3">
              {histQ.isLoading ? (
                <Skeleton variant="table" lines={4} />
              ) : histQ.isError ? (
                <ErrorState title="Could not load attendance" onRetry={() => histQ.refetch()} />
              ) : hist.length === 0 ? (
                <EmptyState title="No attendance records yet" hint="Records appear after you take a session for this subject." icon={<Icon name="attendance" size={32} />} />
              ) : (
                <>
                  <p className="text-sm" style={{ color: "var(--muted)" }}>
                    Overall this term: <strong style={{ color: "var(--text)" }}>{attPct}% present</strong> ({presentCount}/{hist.length} records)
                  </p>
                  <DataTable
                    columns={[
                      { key: "session_date", label: "Date", render: (h: any) => String(h.session_date ?? "—").slice(0, 10) },
                      { key: "user_name", label: "Student", render: (h: any) => <span className="font-medium">{h.user_name ?? "—"}</span> },
                      { key: "division_name", label: "Division" },
                      { key: "session_type", label: "Type" },
                      { key: "status", label: "Status", render: (h: any) => <StatusPill status={h.status} label={h.status} /> },
                    ]}
                    rows={hist as any}
                    searchKey="user_name"
                    emptyTitle="No records match."
                  />
                </>
              )}
            </div>
          )}

          {detailTab === "assignments" && (
            <div className="space-y-3">
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                Assignments are created per class (not linked to a single subject in GradeForge yet) — here are yours:
              </p>
              {assignmentsQ.isLoading ? (
                <Skeleton variant="table" lines={3} />
              ) : (
                <DataTable
                  columns={[
                    { key: "name", label: "Assignment", render: (a: any) => <span className="font-medium">{a.name}</span> },
                    { key: "due_date", label: "Due", render: (a: any) => (a.due_date ? String(a.due_date).slice(0, 10) : "—") },
                    { key: "rubric_id", label: "Rubric", render: (a: any) => (a.rubric_id ? "Attached" : "None") },
                  ]}
                  rows={((assignmentsQ.data ?? []) as any)}
                  searchKey="name"
                  emptyTitle="No assignments yet — create one from the Assignments tab."
                />
              )}
            </div>
          )}

          {detailTab === "marks" && (
            <div className="space-y-4">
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
            </div>
          )}
        </section>
      )}
      {toast.node}
    </div>
  );
}
