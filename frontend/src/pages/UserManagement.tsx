import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";

type U = {
  id: string;
  name: string;
  email: string;
  role: string;
  is_active: boolean;
  approval_status?: string;
  guardian_email?: string | null;
  email_verified: boolean;
  created_at: string | null;
};

const ROLES = ["", "student", "instructor", "hod", "admin"];

export default function UserManagement({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [role, setRole] = useState("");
  const [q, setQ] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [showPending, setShowPending] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState("");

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
  const users: U[] = usersQ.data ?? [];

  async function setGuardian(u: U) {
    const val = window.prompt("Guardian email for early-warning alerts (empty to clear):", u.guardian_email ?? "");
    if (val === null) return;
    setMsg("");
    try {
      await api(`/users/${u.id}/guardian-email`, token, {
        method: "PATCH",
        body: JSON.stringify({ guardian_email: val.trim() || null }),
      });
      setMsg(`Guardian email updated for ${u.name} ✓`);
      queryClient.invalidateQueries({ predicate: (qq) => String(qq.queryKey[0]).startsWith("/users?") });
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Update failed");
    }
  }

  async function review(u: U, approvalStatus: "approved" | "rejected") {
    setBusyId(u.id);
    setMsg("");
    try {
      await api(`/users/${u.id}/approval`, token, {
        method: "PATCH",
        body: JSON.stringify({ approval_status: approvalStatus }),
      });
      setMsg(`${u.name} ${approvalStatus === "approved" ? "approved ✓" : "rejected"}`);
      queryClient.invalidateQueries({ predicate: (qq) => String(qq.queryKey[0]).startsWith("/users?") });
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  }

  async function toggle(u: U) {
    setBusyId(u.id);
    setMsg("");
    try {
      await api(`/users/${u.id}/status`, token, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !u.is_active }),
      });
      setMsg(`${u.name} ${u.is_active ? "deactivated" : "reactivated"} ✓`);
      queryClient.invalidateQueries({ queryKey: ["/users", token] });
      // Refetch every cached users query (filters vary the key prefix).
      queryClient.invalidateQueries({ predicate: (qq) => String(qq.queryKey[0]).startsWith("/users?") });
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <h1 className="text-xl font-bold text-gray-900">User Management</h1>
      <p className="text-xs text-gray-500 mt-1">Institution-scoped directory. Approve pending Teacher/HOD accounts (activate) or deactivate users. Deactivated accounts cannot log in.</p>

      <div className="bg-white border rounded-2xl p-4 shadow-xs mt-4 flex gap-2 flex-wrap items-end">
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1">
          <span>Role</span>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="border rounded-lg px-3 py-2 text-xs bg-white"
          >
            <option value="">All roles</option>
            {ROLES.filter(Boolean).map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1">
          <span>Search name / email</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && setAppliedQ(q)}
            placeholder="e.g. priya"
            className="border rounded-lg px-3 py-2 text-xs w-48"
          />
        </label>
        <button onClick={() => setAppliedQ(q)} className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold">
          Search
        </button>
        <label className="text-xs text-gray-600 flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={showPending} onChange={(e) => setShowPending(e.target.checked)} className="w-4 h-4 accent-blue-600" />
          Pending approvals
        </label>
        <label className="text-xs text-gray-600 flex items-center gap-2 ml-auto cursor-pointer">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} className="w-4 h-4 accent-blue-600" />
          Show deactivated
        </label>
      </div>

      {msg && <p className="text-xs text-gray-700 bg-gray-100 border rounded-xl px-3 py-2 mt-3">{msg}</p>}

      <div className="bg-white border rounded-2xl overflow-hidden shadow-xs mt-3">
        {usersQ.isLoading ? (
          <p className="text-xs text-gray-400 p-5">Loading users…</p>
        ) : users.length === 0 ? (
          <p className="text-xs text-gray-400 p-5">No users match these filters.</p>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-gray-400 border-b bg-gray-50/50">
                <th className="p-3">Name</th>
                <th className="p-3">Email</th>
                <th className="p-3">Role</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b last:border-0 hover:bg-gray-50/50">
                  <td className="p-3 font-medium text-gray-900">
                    {u.name}
                    {!u.email_verified && (
                      <span className="ml-1 font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px]">unverified</span>
                    )}
                  </td>
                  <td className="p-3 text-gray-500">{u.email}</td>
                  <td className="p-3">
                    <span className="font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 text-[11px]">{u.role}</span>
                  </td>
                  <td className="p-3">
                    <span className={`font-semibold text-[11px] ${u.is_active ? "text-green-700" : "text-red-600"}`}>
                      {u.is_active ? "Active" : "Deactivated"}
                    </span>
                    {u.approval_status && u.approval_status !== "approved" && (
                      <span className="ml-1 font-semibold text-[11px] text-amber-700">· {u.approval_status}</span>
                    )}
                    {u.role === "student" && (
                      <div className="mt-1 text-[11px] text-gray-500">
                        Guardian: {u.guardian_email ?? "—"}{" "}
                        <button onClick={() => setGuardian(u)} className="text-blue-600 font-semibold hover:underline">edit</button>
                      </div>
                    )}
                  </td>
                  <td className="p-3 text-right">
                    {u.approval_status === "pending" ? (
                      <span className="flex gap-1 justify-end">
                        <button onClick={() => review(u, "approved")} disabled={busyId === u.id} className="px-2 py-1.5 rounded-lg text-xs font-semibold bg-green-50 hover:bg-green-100 text-green-700 border border-green-200 disabled:opacity-50">Approve</button>
                        <button onClick={() => review(u, "rejected")} disabled={busyId === u.id} className="px-2 py-1.5 rounded-lg text-xs font-semibold bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 disabled:opacity-50">Reject</button>
                      </span>
                    ) : (
                      <button
                        onClick={() => toggle(u)}
                        disabled={busyId === u.id}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border disabled:opacity-50 ${
                          u.is_active
                            ? "bg-red-50 hover:bg-red-100 text-red-700 border-red-200"
                            : "bg-green-50 hover:bg-green-100 text-green-700 border-green-200"
                        }`}
                      >
                        {busyId === u.id ? "…" : u.is_active ? "Deactivate" : "Reactivate"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="text-[11px] text-gray-400 mt-2">{users.length} user{users.length === 1 ? "" : "s"} shown · admins cannot change their own status.</p>
    </div>
  );
}
