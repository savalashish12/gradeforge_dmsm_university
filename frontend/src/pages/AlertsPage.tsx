import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";

const TYPES = ["", "low_attendance", "low_marks", "low_composite", "missing_submissions"];
const STATUSES = ["", "sent", "skipped", "failed", "dry_run"];

export default function AlertsPage({ token }: { token: string }) {
  const qc = useQueryClient();
  const me = useQuery({ queryKey: ["me", token], queryFn: () => api("/auth/me", token ?? ""), enabled: !!token });
  const isAdmin = me.data?.role === "admin";
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [date, setDate] = useState("");
  const [dryRun, setDryRun] = useState(true);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const params = new URLSearchParams();
  if (type) params.set("alert_type", type);
  if (status) params.set("status", status);
  if (date) { params.set("date_from", date); params.set("date_to", date); }
  params.set("limit", "200");

  const logQ = useQuery({
    queryKey: [`/alerts/log?${params.toString()}`, token],
    queryFn: () => api(`/alerts/log?${params.toString()}`, token ?? ""),
    enabled: !!token,
  });
  const rows: any[] = logQ.data ?? [];

  async function runNow() {
    setBusy(true);
    setMsg("");
    try {
      const res = await api(`/alerts/run-now?dry_run=${dryRun ? "true" : "false"}`, token, { method: "POST" });
      setMsg(
        `${res.dry_run ? "Dry run" : "Run"} complete (${res.period_key}): ${res.due} due, ` +
        `${res.sent} sent/logged, ${res.skipped} skipped, ${res.failed} failed, ${res.emails_sent} emails.`,
      );
      qc.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("/alerts/log") });
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Run failed");
    } finally {
      setBusy(false);
    }
  }

  const selectCls = "border rounded-lg px-3 py-2 text-xs bg-white";
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Early-warning Alerts</h1>
        <p className="text-xs text-gray-500 mt-1">
          Attendance &lt; 75% · any subject &lt; 40% · composite &lt; 50% · submissions &lt; 50%.
          Same alert is not repeated within 7 days.
        </p>
      </div>

      <div className="bg-white border rounded-2xl p-4 shadow-xs flex gap-3 flex-wrap items-end">
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1">
          <span>Type</span>
          <select value={type} onChange={(e) => setType(e.target.value)} className={selectCls}>
            {TYPES.map((t) => <option key={t} value={t}>{t ? t.replace(/_/g, " ") : "All types"}</option>)}
          </select>
        </label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1">
          <span>Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectCls}>
            {STATUSES.map((s) => <option key={s} value={s}>{s || "All statuses"}</option>)}
          </select>
        </label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1">
          <span>Date</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={selectCls} />
        </label>
        {isAdmin && (
          <>
            <label className="text-xs text-gray-600 flex items-center gap-2 cursor-pointer pb-2">
              <input type="checkbox" checked={dryRun} onChange={(e) => setDryRun(e.target.checked)} className="w-4 h-4 accent-blue-600" />
              Dry run (log only, send nothing)
            </label>
            <button
              onClick={runNow}
              disabled={busy}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50 ml-auto"
            >
              {busy ? "Running…" : "Run now"}
            </button>
          </>
        )}
        {msg && <p className="text-xs text-gray-700 bg-gray-100 border rounded-xl px-3 py-2 w-full">{msg}</p>}
      </div>

      <div className="bg-white border rounded-2xl overflow-hidden shadow-xs">
        {logQ.isLoading ? (
          <p className="text-xs text-gray-400 p-5">Loading alerts…</p>
        ) : rows.length === 0 ? (
          <p className="text-xs text-gray-400 p-5">No alerts logged for these filters. Try Run now (dry run) to evaluate current students.</p>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-gray-400 border-b bg-gray-50/50">
                <th className="p-3">Date</th><th className="p-3">Student</th><th className="p-3">Alert</th>
                <th className="p-3">Period</th><th className="p-3">Channel</th><th className="p-3">Status</th><th className="p-3">Detail</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r: any) => (
                <tr key={r.id} className="border-b last:border-0 hover:bg-gray-50/50">
                  <td className="p-3 text-gray-500">{String(r.created_at ?? "").slice(0, 10)}</td>
                  <td className="p-3 font-medium text-gray-900">{r.student_name ?? "—"}</td>
                  <td className="p-3">{String(r.alert_type).replace(/_/g, " ")}</td>
                  <td className="p-3 text-gray-500">{r.period_key}</td>
                  <td className="p-3">{r.channel}</td>
                  <td className="p-3">
                    <span className={`font-semibold text-[11px] ${r.status === "sent" ? "text-green-700" : r.status === "failed" ? "text-red-600" : "text-amber-700"}`}>{r.status}</span>
                  </td>
                  <td className="p-3 text-gray-500 max-w-xs truncate" title={JSON.stringify(r.detail ?? {})}>
                    {r.alert_type === "low_attendance" ? `attendance ${r.detail?.attendance_pct}%`
                      : r.alert_type === "low_composite" ? `composite ${r.detail?.composite}%`
                      : r.alert_type === "missing_submissions" ? `submissions ${r.detail?.assignments_pct}%`
                      : r.alert_type === "low_marks" ? (r.detail?.subjects ?? []).map((s: any) => `${s.subject_name} ${s.pct}%`).join(", ")
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
