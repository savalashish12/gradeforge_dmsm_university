import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { DataTable, EmptyState, Skeleton } from "../components/ui";

/** P8: HOD Teachers — instructors in the HOD's department with their subjects. */
export default function HodTeachers({ token }: { token: string }) {
  const teachersQ = useQuery({
    queryKey: ["/institute/teachers", token],
    queryFn: () => api("/institute/teachers", token ?? ""),
    enabled: !!token,
  });
  const assignsQ = useQuery({
    queryKey: ["/institute/teacher-subjects", token],
    queryFn: () => api("/institute/teacher-subjects", token ?? ""),
    enabled: !!token,
  });
  const subjectsQ = useQuery({
    queryKey: ["/institute/subjects", token],
    queryFn: () => api("/institute/subjects", token ?? ""),
    enabled: !!token,
  });

  const teachers: any[] = teachersQ.data ?? [];
  const assigns: any[] = assignsQ.data ?? [];
  const subjectNames = new Map<string, string>(
    ((subjectsQ.data ?? []) as any[]).map((s: any) => [s.id, s.name]),
  );
  const byTeacher = new Map<string, string[]>();
  for (const a of assigns) {
    const name = subjectNames.get(a.subject_id) ?? a.subject_name ?? "Subject";
    const list = byTeacher.get(a.user_id) ?? [];
    if (!list.includes(name)) list.push(name);
    byTeacher.set(a.user_id, list);
  }

  const rows = teachers.map((t: any) => ({
    name: t.name,
    email: t.email,
    subjects: (byTeacher.get(t.id) ?? []).join(", ") || "—",
    count: String((byTeacher.get(t.id) ?? []).length),
  }));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Teachers</h1>
        <p className="text-xs text-gray-500 mt-1">Instructors in your department and the subjects they teach.</p>
      </div>
      {teachersQ.isLoading ? <Skeleton lines={4} /> : teachers.length === 0 ? (
        <div className="bg-white border rounded-xl"><EmptyState title="No teachers in your department yet" /></div>
      ) : (
        <div className="bg-white border rounded-xl p-4 shadow-xs">
          <DataTable
            columns={[
              { key: "name", label: "Teacher" },
              { key: "email", label: "Email" },
              { key: "subjects", label: "Subjects" },
              { key: "count", label: "Subjects count" },
            ]}
            rows={rows}
            searchKey="name"
            emptyTitle="No teachers match."
          />
        </div>
      )}
    </div>
  );
}
