import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { DataTable } from "../../components/ui";

export type FlaggedRow = {
  id: string;
  submission_id: string;
  assignment_id: string;
  assignment_name: string;
  student_name: string;
  status: string;
  final_score: number | null;
  reviewed: boolean;
  created_at: string | null;
};

export default function ReviewQueue({ token, filter, onFilter, onOpen }: {
  token: string;
  filter: "all" | "pending" | "done";
  onFilter: (f: "all" | "pending" | "done") => void;
  onOpen: (evaluationId: string) => void;
}) {
  const q = useQuery({
    queryKey: [`/evaluations/flagged?status=${filter}`, token],
    queryFn: () => api(`/evaluations/flagged?status=${filter}`, token ?? ""),
    enabled: !!token,
  });
  const rows: FlaggedRow[] = q.data ?? [];
  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-gray-900">Review Queue</h1>
        <div className="flex gap-1 bg-gray-100 p-1 rounded-xl">
          {(["all", "pending", "done"] as const).map((f) => (
            <button
              key={f}
              onClick={() => onFilter(f)}
              className={`px-3 py-1 text-xs rounded-lg font-medium capitalize transition ${
                filter === f ? "bg-white text-blue-600 shadow-xs" : "text-gray-600 hover:text-gray-900"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>
      {q.isLoading && <p className="text-xs text-gray-400">Loading queue…</p>}
      {rows.length === 0 && !q.isLoading ? (
        <p className="text-xs text-gray-400 bg-white border rounded-2xl p-5">
          {filter === "pending" ? "Queue is clear — no inconsistent evaluations waiting. ✓" : "Nothing in this view."}
        </p>
      ) : (
        <div className="bg-white border border-indigo-100 rounded-2xl p-3 shadow-xs">
          <DataTable
            columns={[
              { key: "assignment_name", label: "Assignment", render: (r: any) => <span className="font-medium text-gray-900">{r.assignment_name}</span> },
              { key: "student_name", label: "Student", render: (r: any) => <span className="text-gray-600">{r.student_name}</span> },
              { key: "final_score", label: "Score", render: (r: any) => <span className="font-semibold">{r.final_score ?? "—"}</span> },
              {
                key: "status", label: "Status", render: (r: any) => (
                  <span className={`font-semibold px-2 py-0.5 rounded-full border text-[11px] ${r.status === "FLAGGED" ? "bg-amber-100 text-amber-800 border-amber-200" : "bg-green-100 text-green-700 border-green-200"}`}>
                    {r.status === "FLAGGED" ? (r.reviewed ? "FLAGGED · seen" : "FLAGGED · new") : r.status}
                  </span>
                ),
              },
              {
                key: "id", label: "Review", render: (r: any) => (
                  <span className="flex justify-end">
                    <button onClick={() => onOpen(r.id)} className="px-3 py-1.5 text-white rounded-lg font-semibold transition hover:brightness-110 active:scale-[0.98]" style={{ background: "linear-gradient(135deg,#1E2A78,#31439f)" }}>
                      Open review →
                    </button>
                  </span>
                ),
              },
            ]}
            rows={rows as any}
            searchKey="student_name"
            emptyTitle="Nothing in this view."
          />
        </div>
      )}
    </div>
  );
}

