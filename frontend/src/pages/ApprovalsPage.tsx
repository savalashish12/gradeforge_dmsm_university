import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { Avatar, DataTable, EmptyState, ErrorState, Modal, Skeleton, StatusPill, Toast } from "../components/ui";
import { Icon } from "../lib/icons";

/** UI-2: pending registration approvals (admin: everyone; HOD: own-department instructors). */
export default function ApprovalsPage({ token }: { token: string }) {
  const qc = useQueryClient();
  const [busyId, setBusyId] = useState("");
  const [rejectTarget, setRejectTarget] = useState<any | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [msg, setMsg] = useState("");

  const q = useQuery({
    queryKey: ["/users/pending", token],
    queryFn: () => api("/users/pending", token ?? ""),
    enabled: !!token,
  });
  const deptsQ = useQuery({
    queryKey: ["/institute/departments", token],
    queryFn: () => api("/institute/departments", token ?? ""),
    enabled: !!token,
  });
  const rows: any[] = q.data ?? [];
  const deptName = (id: string | null) =>
    ((deptsQ.data ?? []) as any[]).find((d) => d.id === id)?.name ?? "—";

  async function review(user: any, status: "approved" | "rejected", reason?: string) {
    setBusyId(user.id);
    setMsg("");
    try {
      await api(`/users/${user.id}/approval`, token, {
        method: "PATCH",
        body: JSON.stringify({ approval_status: status, ...(reason ? { reason } : {}) }),
      });
      setMsg(`${user.name} ${status === "approved" ? "approved" : "rejected"}`);
      qc.invalidateQueries({ queryKey: ["/users/pending"] });
      qc.invalidateQueries({ queryKey: ["/users"] });
    } catch (err) {
      setMsg(err instanceof Error ? err.message.replace(/^\d+\s*/, "") : "Action failed");
    } finally {
      setBusyId("");
      setRejectTarget(null);
      setRejectReason("");
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold" style={{ color: "var(--text)" }}>Approvals</h1>
        <p className="text-xs mt-1" style={{ color: "var(--muted)" }}>
          Teacher and HOD registrations waiting for approval. Students are active immediately.
        </p>
      </div>
      {q.isLoading && <Skeleton variant="table" lines={4} />}
      {q.isError && (
        <ErrorState
          title="Could not load pending accounts"
          message="Check your connection and try again."
          onRetry={() => q.refetch()}
        />
      )}
      {!q.isLoading && !q.isError && rows.length === 0 && (
        <EmptyState
          title="Nothing waiting"
          hint="New staff registrations will appear here for review."
          icon={<Icon name="approvals" size={34} />}
        />
      )}
      {rows.length > 0 && (
        <div className="gf-card p-3">
          <DataTable
            columns={[
              {
                key: "name", label: "Name", render: (u: any) => (
                  <span className="inline-flex items-center gap-2">
                    <Avatar name={u.name} size={26} />
                    <span className="font-medium" style={{ color: "var(--text)" }}>{u.name}</span>
                  </span>
                ),
              },
              { key: "email", label: "Email", render: (u: any) => <span style={{ color: "var(--muted)" }}>{u.email}</span> },
              {
                key: "role", label: "Role", render: (u: any) => (
                  <StatusPill status="processing" label={u.role === "instructor" ? "Teacher" : u.role} />
                ),
              },
              { key: "department_id", label: "Department", render: (u: any) => deptName(u.department_id) },
              { key: "roll_number", label: "Employee ID", render: (u: any) => u.roll_number ?? "—" },
              { key: "created_at", label: "Registered", render: (u: any) => String(u.created_at ?? "").slice(0, 10) || "—" },
              {
                key: "id", label: "Decision", render: (u: any) => (
                  <span className="flex gap-1.5 justify-end whitespace-nowrap">
                    <button
                      type="button"
                      disabled={busyId === u.id}
                      onClick={() => review(u, "approved")}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white disabled:opacity-50 transition hover:brightness-110 active:scale-[0.98]"
                      style={{ background: "var(--ok)" }}
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === u.id}
                      onClick={() => { setRejectTarget(u); setRejectReason(""); }}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white border disabled:opacity-50 transition active:scale-[0.98]"
                      style={{ borderColor: "var(--border)", color: "var(--danger)" }}
                    >
                      Reject
                    </button>
                  </span>
                ),
              },
            ]}
            rows={rows as any}
            searchKey="email"
            emptyTitle="No pending accounts match."
          />
        </div>
      )}

      <Modal
        open={!!rejectTarget}
        title="Reject this registration?"
        onClose={() => { setRejectTarget(null); setRejectReason(""); }}
        footer={
          <>
            <button type="button" className="gf-btn-ghost" onClick={() => { setRejectTarget(null); setRejectReason(""); }}>Cancel</button>
            <button
              type="button"
              className="gf-btn-primary disabled:opacity-50"
              style={{ background: "var(--danger)" }}
              disabled={!rejectReason.trim() || busyId === rejectTarget?.id}
              onClick={() => rejectTarget && review(rejectTarget, "rejected", rejectReason.trim())}
            >
              Reject registration
            </button>
          </>
        }
      >
        <p>
          {rejectTarget?.name} ({rejectTarget?.email}) will not be able to sign in.
          A reason is required — it is stored in the security audit log.
        </p>
        <label className="block mt-3 text-xs font-semibold" htmlFor="gf-reject-reason" style={{ color: "var(--text)" }}>
          Reason for rejection
        </label>
        <textarea
          id="gf-reject-reason"
          rows={3}
          className="gf-input w-full mt-1.5"
          style={{ padding: ".55rem .75rem", resize: "vertical" }}
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          placeholder="e.g. Employee ID could not be verified with the department office"
          autoFocus
        />
      </Modal>
      <Toast msg={msg} />
    </div>
  );
}
