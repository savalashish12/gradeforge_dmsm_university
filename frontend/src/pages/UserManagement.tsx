import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import {
  Avatar, ConfirmDialog, DataTable, FilterChips, Modal, PageHeader, SearchInput,
  Skeleton, StatusPill, Switch, useToast,
} from "../components/ui";
import { Icon } from "../lib/icons";

type U = {
  id: string;
  name: string;
  email: string;
  role: string;
  is_active: boolean;
  approval_status?: string;
  guardian_email?: string | null;
  email_verified: boolean;
  department_id?: string | null;
  created_at: string | null;
};

const ROLES = ["", "student", "instructor", "hod", "admin"];
const ROLE_LABEL: Record<string, string> = {
  student: "Student",
  instructor: "Teacher",
  hod: "HOD",
  admin: "Admin",
  tp_officer: "T&P Officer",
};

export default function UserManagement({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [role, setRole] = useState("");
  const [q, setQ] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [showPending, setShowPending] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmToggle, setConfirmToggle] = useState<U | null>(null);
  const [guardianTarget, setGuardianTarget] = useState<U | null>(null);
  const [guardianValue, setGuardianValue] = useState("");

  const params = new URLSearchParams();
  if (role) params.set("role", role);
  if (appliedQ.trim()) params.set("q", appliedQ.trim());
  if (showInactive) params.set("include_inactive", "true");
  if (showPending) params.set("approval_status", "pending");

  const usersQ = useQuery({
    queryKey: [`/users?${params.toString()}`, token],
    queryFn: () => api(`/users?${params.toString()}`, token ?? ""),
    enabled: !!token,
  });
  const deptsQ = useQuery({
    queryKey: ["/institute/departments", token],
    queryFn: () => api("/institute/departments", token ?? ""),
    enabled: !!token,
  });
  const users: U[] = usersQ.data ?? [];
  const deptName = (id?: string | null) =>
    ((deptsQ.data ?? []) as any[]).find((d) => d.id === id)?.name ?? "—";

  async function submitGuardian() {
    if (!guardianTarget) return;
    try {
      await api(`/users/${guardianTarget.id}/guardian-email`, token, {
        method: "PATCH",
        body: JSON.stringify({ guardian_email: guardianValue.trim() || null }),
      });
      toast.show(`Guardian email updated for ${guardianTarget.name}.`, "success");
      setGuardianTarget(null);
      queryClient.invalidateQueries({ predicate: (qq) => String(qq.queryKey[0]).startsWith("/users?") });
    } catch (err) {
      toast.show(err instanceof Error ? err.message : "Update failed", "error");
    }
  }

  async function review(u: U, approvalStatus: "approved" | "rejected") {
    setBusyId(u.id);
    try {
      await api(`/users/${u.id}/approval`, token, {
        method: "PATCH",
        body: JSON.stringify({ approval_status: approvalStatus }),
      });
      toast.show(`${u.name} ${approvalStatus === "approved" ? "approved" : "rejected"}.`, "success");
      queryClient.invalidateQueries({ predicate: (qq) => String(qq.queryKey[0]).startsWith("/users?") });
      queryClient.invalidateQueries({ queryKey: ["/users/pending"] });
    } catch (err) {
      toast.show(err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function toggle(u: U) {
    setBusyId(u.id);
    try {
      await api(`/users/${u.id}/status`, token, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !u.is_active }),
      });
      toast.show(`${u.name} ${u.is_active ? "deactivated" : "reactivated"}.`, "success");
      queryClient.invalidateQueries({ predicate: (qq) => String(qq.queryKey[0]).startsWith("/users?") });
    } catch (err) {
      toast.show(err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="User Management"
        subtitle="Institution-scoped directory. Approve pending Teacher/HOD accounts or deactivate users — deactivated accounts cannot sign in."
      />

      <section className="gf-card p-4 flex gap-3 flex-wrap items-end" aria-label="User filters">
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-medium" style={{ color: "var(--muted)" }}>Role</span>
          <FilterChips
            label="Filter by role"
            options={ROLES.map((r) => ({ value: r, label: r === "" ? "All roles" : ROLE_LABEL[r] ?? r }))}
            values={role ? [role] : []}
            onToggle={(v) => setRole(role === v ? "" : v)}
          />
        </div>
        <div onKeyDown={(e) => { if (e.key === "Enter") setAppliedQ(q); }}>
          <SearchInput value={q} onChange={setQ} placeholder="Search name / email…" label="Search users" />
        </div>
        <button type="button" onClick={() => setAppliedQ(q)} className="gf-btn-primary text-xs" style={{ padding: ".5rem .9rem" }}>
          Search
        </button>
        <Switch label="Pending approvals" checked={showPending} onChange={setShowPending} />
        <Switch label="Show deactivated" checked={showInactive} onChange={setShowInactive} />
      </section>

      {usersQ.isLoading ? (
        <Skeleton variant="table" lines={5} />
      ) : (
        <section className="gf-card p-3" aria-label="Users">
          <DataTable
            columns={[
              {
                key: "name", label: "Name", render: (u: any) => (
                  <span className="inline-flex items-center gap-2">
                    <Avatar name={u.name} size={26} />
                    <span className="font-medium" style={{ color: "var(--text)" }}>{u.name}</span>
                    {!u.email_verified && <StatusPill status="flagged" label="unverified" />}
                  </span>
                ),
              },
              { key: "email", label: "Email", render: (u: any) => <span style={{ color: "var(--muted)" }}>{u.email}</span> },
              { key: "role", label: "Role", render: (u: any) => <StatusPill status="processing" label={ROLE_LABEL[u.role] ?? u.role} /> },
              { key: "department_id", label: "Department", render: (u: any) => deptName(u.department_id) },
              {
                key: "is_active", label: "Status", render: (u: any) => (
                  <span>
                    <StatusPill status={u.is_active ? "published" : "failed"} label={u.is_active ? "Active" : "Deactivated"} />
                    {u.approval_status && u.approval_status !== "approved" && (
                      <span className="ml-1 text-[11px] font-semibold" style={{ color: "var(--warn)" }}>· {u.approval_status}</span>
                    )}
                    {u.role === "student" && (
                      <span className="block mt-1 text-[11px]" style={{ color: "var(--muted)" }}>
                        Guardian: {u.guardian_email ?? "—"}{" "}
                        <button
                          type="button"
                          className="gf-footer-link font-semibold"
                          onClick={() => { setGuardianTarget(u); setGuardianValue(u.guardian_email ?? ""); }}
                        >
                          edit
                        </button>
                      </span>
                    )}
                  </span>
                ),
              },
              {
                key: "id", label: "Action", render: (u: any) => (
                  <span className="flex gap-1 justify-end whitespace-nowrap">
                    {u.approval_status === "pending" ? (
                      <>
                        <button
                          type="button"
                          onClick={() => review(u, "approved")}
                          disabled={busyId === u.id}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white disabled:opacity-50 transition hover:brightness-110 active:scale-[0.98]"
                          style={{ background: "var(--ok)" }}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => review(u, "rejected")}
                          disabled={busyId === u.id}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white border disabled:opacity-50 transition active:scale-[0.98]"
                          style={{ borderColor: "var(--border)", color: "var(--danger)" }}
                        >
                          Reject
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmToggle(u)}
                        disabled={busyId === u.id}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold border disabled:opacity-50 transition active:scale-[0.98]"
                        style={
                          u.is_active
                            ? { background: "color-mix(in srgb, var(--danger) 10%, transparent)", color: "var(--danger)", borderColor: "var(--border)" }
                            : { background: "color-mix(in srgb, var(--ok) 12%, transparent)", color: "var(--ok)", borderColor: "var(--border)" }
                        }
                      >
                        {busyId === u.id ? "…" : u.is_active ? "Deactivate" : "Reactivate"}
                      </button>
                    )}
                  </span>
                ),
              },
            ]}
            rows={users as any}
            searchKey="email"
            emptyTitle="No users match these filters."
          />
        </section>
      )}
      <p className="text-[11px]" style={{ color: "var(--muted)" }}>
        {usersQ.isLoading ? "Loading…" : `${users.length} user${users.length === 1 ? "" : "s"} shown`} · admins cannot change their own status.
      </p>

      <ConfirmDialog
        open={!!confirmToggle}
        title={confirmToggle?.is_active ? "Deactivate this user?" : "Reactivate this user?"}
        message={
          confirmToggle
            ? confirmToggle.is_active
              ? `${confirmToggle.name} will not be able to sign in until reactivated.`
              : `${confirmToggle.name} will be able to sign in again.`
            : ""
        }
        confirmLabel={confirmToggle?.is_active ? "Deactivate" : "Reactivate"}
        danger={Boolean(confirmToggle?.is_active)}
        onCancel={() => setConfirmToggle(null)}
        onConfirm={() => {
          const u = confirmToggle;
          setConfirmToggle(null);
          if (u) toggle(u);
        }}
      />

      <Modal
        open={!!guardianTarget}
        title="Guardian email"
        onClose={() => setGuardianTarget(null)}
        footer={
          <>
            <button type="button" className="gf-btn-ghost" onClick={() => setGuardianTarget(null)}>Cancel</button>
            <button type="button" className="gf-btn-primary" onClick={submitGuardian}>Save</button>
          </>
        }
      >
        <p className="mb-3">
          Early-warning alerts for {guardianTarget?.name} are also addressed here. Leave empty to clear.
        </p>
        <label className="block text-xs font-semibold mb-1.5" htmlFor="gf-guardian-email" style={{ color: "var(--text)" }}>
          Guardian email
        </label>
        <input
          id="gf-guardian-email"
          type="email"
          className="gf-input w-full"
          style={{ padding: ".55rem .75rem" }}
          value={guardianValue}
          onChange={(e) => setGuardianValue(e.target.value)}
          placeholder="guardian@example.com"
          autoFocus
        />
        <p className="text-[11px] mt-2 flex items-center gap-1" style={{ color: "var(--muted)" }}>
          <Icon name="mail" size={12} /> Sent only when an alert fires for this student.
        </p>
      </Modal>
      {toast.node}
    </div>
  );
}
