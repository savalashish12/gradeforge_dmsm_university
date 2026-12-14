import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { ConfirmModal, EmptyState, ErrorState, Skeleton, Toast } from "../components/ui";

/** P8: pending registration approvals (admin: everyone; HOD: own-department instructors). */
export default function ApprovalsPage({ token }: { token: string }) {
  const qc = useQueryClient();
  const [busyId, setBusyId] = useState("");
  const [rejectTarget, setRejectTarget] = useState<any | null>(null);
  const [msg, setMsg] = useState("");

  const q = useQuery({
    queryKey: ["/users/pending", token],
    queryFn: () => api("/users/pending", token ?? ""),
    enabled: !!token,
  });
  const rows: any[] = q.data ?? [];

  async function review(user: any, status: "approved" | "rejected") {
    setBusyId(user.id);
    setMsg("");
    try {
      await api(`/users/${user.id}/approval`, token, {
        method: "PATCH",
        body: JSON.stringify({ approval_status: status }),
      });
      setMsg(`${user.name} ${status === "approved" ? "approved" : "rejected"}`);
      qc.invalidateQueries({ queryKey: ["/users/pending"] });
      qc.invalidateQueries({ queryKey: ["/users"] });
    } catch (err) {
      setMsg(err instanceof Error ? err.message.replace(/^\d+\s*/, "") : "Action failed");
    } finally {
      setBusyId("");
      setRejectTarget(null);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Approvals</h1>
        <p className="text-xs text-gray-500 mt-1">
          Teacher and HOD registrations waiting for approval. Students are active immediately.
        </p>
      </div>
      {q.isLoading && <Skeleton lines={4} />}
      {q.isError && (
        <ErrorState
          title="Could not load pending accounts"
          message="Check your connection and try again."
          onRetry={() => q.refetch()}
        />
      )}
      {!q.isLoading && !q.isError && rows.length === 0 && (
        <div className="bg-white border border-dashed border-indigo-200 rounded-xl">
          <EmptyState title="No accounts waiting" hint="New staff registrations will appear here for review." />
        </div>
      )}
      {rows.length > 0 && (
        <div className="bg-white border rounded-xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs min-w-[560px]">
              <thead>
                <tr className="text-left text-gray-400 border-b bg-gray-50/60">
                  <th className="p-3">Name</th>
                  <th className="p-3">Email</th>
                  <th className="p-3">Role</th>
                  <th className="p-3">Requested</th>
                  <th className="p-3 text-right">Decision</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((u: any) => (
                  <tr key={u.id} className="border-b last:border-0 hover:bg-indigo-50/50 transition">
                    <td className="p-3 font-medium text-gray-900">{u.name}</td>
                    <td className="p-3 text-gray-600">{u.email}</td>
                    <td className="p-3 capitalize text-gray-600">{u.role === "instructor" ? "Teacher" : u.role}</td>
                    <td className="p-3 text-gray-400">{String(u.created_at ?? "").slice(0, 10) || "—"}</td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <button
                        disabled={busyId === u.id}
                        onClick={() => review(u, "approved")}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-green-600 hover:bg-green-700 text-white disabled:opacity-50 transition"
                      >
                        Approve
                      </button>{" "}
                      <button
                        disabled={busyId === u.id}
                        onClick={() => setRejectTarget(u)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50 transition"
                      >
                        Reject
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <ConfirmModal
        open={!!rejectTarget}
        title="Reject this registration?"
        message={`${rejectTarget?.name} (${rejectTarget?.email}) will not be able to sign in.`}
        confirmLabel="Reject"
        danger
        onCancel={() => setRejectTarget(null)}
        onConfirm={() => rejectTarget && review(rejectTarget, "rejected")}
      />
      <Toast msg={msg} />
    </div>
  );
}
