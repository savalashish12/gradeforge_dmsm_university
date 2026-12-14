import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { DataTable, EmptyState, Skeleton, StatCard, WingBadge } from "../components/ui";

function useList(token: string, path: string) {
  return useQuery({
    queryKey: [path, token],
    queryFn: () => api(path, token ?? ""),
    enabled: !!token,
  });
}

/** P8: university structure tree (departments → programmes → semesters → divisions/subjects). */
export function StructurePage({ token }: { token: string }) {
  const depsQ = useList(token, "/institute/departments");
  const coursesQ = useList(token, "/institute/courses");
  const semsQ = useList(token, "/institute/semesters");
  const divsQ = useList(token, "/institute/divisions");
  const subsQ = useList(token, "/institute/subjects");
  const loading = depsQ.isLoading || coursesQ.isLoading;
  const departments: any[] = depsQ.data ?? [];
  const courses: any[] = coursesQ.data ?? [];
  const semesters: any[] = semsQ.data ?? [];
  const divisions: any[] = divsQ.data ?? [];
  const subjects: any[] = subsQ.data ?? [];

  const bySemester = new Map<string, any[]>();
  for (const d of divisions) bySemester.set(d.semester_id, [...(bySemester.get(d.semester_id) ?? []), d]);
  const subsBySem = new Map<string, any[]>();
  for (const s of subjects) subsBySem.set(s.semester_id, [...(subsBySem.get(s.semester_id) ?? []), s]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">University Structure</h1>
        <p className="text-xs text-gray-500 mt-1">Departments → programmes → semesters → divisions & subjects.</p>
      </div>
      {loading && <Skeleton lines={5} />}
      {!loading && departments.length === 0 && (
        <div className="bg-white border rounded-xl"><EmptyState title="No structure yet" hint="Create departments and programmes in Institute Setup." /></div>
      )}
      <div className="space-y-3">
        {departments.map((dep: any) => (
          <details key={dep.id} open className="bg-white border rounded-xl p-4 shadow-xs">
            <summary className="font-semibold text-gray-900 cursor-pointer">
              {dep.name} <span className="text-gray-400 font-normal text-xs">{dep.code ?? ""}</span>
            </summary>
            <div className="mt-3 space-y-3 pl-3 border-l-2 border-gray-100">
              {courses.filter((c: any) => c.department_id === dep.id).length === 0 && (
                <p className="text-[11px] text-gray-400">No programmes in this department.</p>
              )}
              {courses.filter((c: any) => c.department_id === dep.id).map((c: any) => (
                <details key={c.id} open className="pl-2">
                  <summary className="font-medium text-gray-800 cursor-pointer flex items-center gap-2">
                    {c.name} <WingBadge wing={c.wing} /> <span className="text-gray-400 font-normal text-[11px]">{c.term_type}</span>
                  </summary>
                  <div className="mt-2 space-y-2 pl-3 border-l-2 border-gray-100">
                    {semesters.filter((s: any) => s.course_id === c.id).length === 0 && (
                      <p className="text-[11px] text-gray-400">No semesters yet.</p>
                    )}
                    {semesters.filter((s: any) => s.course_id === c.id).map((s: any) => (
                      <div key={s.id} className="text-xs">
                        <span className="font-semibold text-gray-700">{s.name}</span>
                        <span className="text-gray-400"> · Divisions: {(bySemester.get(s.id) ?? []).map((d: any) => d.name).join(", ") || "—"}</span>
                        <span className="block text-gray-500 mt-0.5">Subjects: {(subsBySem.get(s.id) ?? []).map((x: any) => x.name).join(", ") || "—"}</span>
                      </div>
                    ))}
                  </div>
                </details>
              ))}
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}

/** P8: security audit log (admin). */
export function SecurityAuditPage({ token }: { token: string }) {
  const [action, setAction] = useState("");
  const [date, setDate] = useState("");
  const params = new URLSearchParams();
  if (action) params.set("action", action);
  if (date) { params.set("date_from", date); params.set("date_to", date); }
  params.set("limit", "200");
  const q = useQuery({
    queryKey: [`/audit/log?${params.toString()}`, token],
    queryFn: () => api(`/audit/log?${params.toString()}`, token ?? ""),
    enabled: !!token,
  });
  const rows = ((q.data ?? []) as any[]).map((r: any) => ({
    actor_name: r.actor_name || "—",
    action: r.action,
    target_type: r.target_type,
    target_id: r.target_id ?? "—",
    created_at: String(r.created_at ?? "").slice(0, 19).replace("T", " "),
  }));
  const actions = ["user_approve", "user_reject", "user_activate", "user_deactivate", "marks_publish", "document_revoke", "attendance_manual", "service_approve_hod", "service_issue", "service_reject", "guardian_email_update"];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Security Audit</h1>
        <p className="text-xs text-gray-500 mt-1">Approvals, deactivations, result publishing, revokes and manual attendance — who did what, when.</p>
      </div>
      <div className="flex gap-3 flex-wrap items-end">
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1">
          <span>Action</span>
          <select value={action} onChange={(e) => setAction(e.target.value)} className="border rounded-lg px-3 py-2 text-xs bg-white">
            <option value="">All actions</option>
            {actions.map((a) => <option key={a}>{a}</option>)}
          </select>
        </label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1">
          <span>Date</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="border rounded-lg px-3 py-2 text-xs bg-white" />
        </label>
      </div>
      {q.isLoading && <Skeleton lines={4} />}
      {q.isError && <p className="text-xs text-red-600">Could not load the audit log.</p>}
      {!q.isLoading && (
        <div className="bg-white border rounded-xl p-4 shadow-xs">
          <DataTable
            columns={[
              { key: "created_at", label: "When" },
              { key: "actor_name", label: "Actor" },
              { key: "action", label: "Action" },
              { key: "target_type", label: "Target type" },
              { key: "target_id", label: "Target" },
            ]}
            rows={rows}
            searchKey="actor_name"
            emptyTitle="No audit entries for these filters."
          />
        </div>
      )}
    </div>
  );
}

/** P8: system health (admin). */
export function SystemHealthPage({ token }: { token: string }) {
  const healthQ = useQuery({ queryKey: ["health"], queryFn: () => api("/health"), enabled: !!token });
  const usersQ = useQuery({
    queryKey: ["/users?include_inactive=true", token],
    queryFn: () => api("/users?include_inactive=true", token ?? ""),
    enabled: !!token,
  });
  const users: any[] = usersQ.data ?? [];
  const byRole = (r: string) => users.filter((u: any) => u.role === r && u.is_active).length;
  const pending = users.filter((u: any) => u.approval_status === "pending");
  const deactivated = users.filter((u: any) => !u.is_active);
  const unverified = users.filter((u: any) => !u.email_verified);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">System Health</h1>
        <p className="text-xs text-gray-500 mt-1">API, database and account posture at a glance.</p>
      </div>
      {healthQ.isLoading || usersQ.isLoading ? <Skeleton lines={3} /> : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatCard label="API status" value={healthQ.data ? "Online" : "Unreachable"} hint={healthQ.data?.db ?? ""} />
            <StatCard label="Students (active)" value={byRole("student")} />
            <StatCard label="Staff (active)" value={byRole("instructor") + byRole("hod") + byRole("tp_officer")} />
            <StatCard label="Pending approvals" value={pending.length} hint="waiting for admin review" />
            <StatCard label="Deactivated accounts" value={deactivated.length} />
            <StatCard label="Unverified emails" value={unverified.length} />
            <StatCard label="HODs (active)" value={byRole("hod")} />
            <StatCard label="TP officers (active)" value={byRole("tp_officer")} />
          </div>
          <section className="bg-white border rounded-xl p-4 shadow-xs">
            <h2 className="text-sm font-semibold text-gray-800 mb-2">Pending approvals ({pending.length})</h2>
            {pending.length === 0 ? (
              <EmptyState title="Nothing pending" hint="New teacher/HOD registrations will appear here until approved in Users." />
            ) : (
              <ul className="space-y-1 text-xs">
                {pending.map((u: any) => (
                  <li key={u.id} className="flex justify-between border-b last:border-0 py-1.5">
                    <span className="font-medium text-gray-800">{u.name} <span className="text-gray-400 font-normal">· {u.role}</span></span>
                    <span className="text-gray-500">{u.email}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
