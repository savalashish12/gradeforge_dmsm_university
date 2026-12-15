import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { DataTable, EmptyState, PageHeader, Spinner, StatusPill, Switch, useToast } from "../components/ui";
import { Icon } from "../lib/icons";

const TYPES = ["", "low_attendance", "low_marks", "low_composite", "missing_submissions"];
const STATUSES = ["", "sent", "skipped", "failed", "dry_run"];

export default function AlertsPage({ token }: { token: string }) {
  const qc = useQueryClient();
  const me = useQuery({ queryKey: ["me", token], queryFn: () => api("/auth/me", token ?? ""), enabled: !!token });
  const isAdmin = me.data?.role === "admin";
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [dryRun, setDryRun] = useState(true);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const params = new URLSearchParams();
  if (type) params.set("alert_type", type);
  if (status) params.set("status", status);
  if (dateFrom) params.set("date_from", dateFrom);
  if (dateTo) params.set("date_to", dateTo);
  params.set("limit", "200");

  const logQ = useQuery({
    queryKey: [`/alerts/log?${params.toString()}`, token],
    queryFn: () => api(`/alerts/log?${params.toString()}`, token ?? ""),
    enabled: !!token,
  });
  const rows: any[] = logQ.data ?? [];

  async function runNow() {
    setBusy(true);
    try {
      const res = await api(`/alerts/run-now?dry_run=${dryRun ? "true" : "false"}`, token, { method: "POST" });
      toast.show(
        `${res.dry_run ? "Dry run" : "Run"} complete (${res.period_key}): ${res.due} due, ${res.sent} sent/logged, ${res.skipped} skipped, ${res.failed} failed, ${res.emails_sent} emails.`,
        res.failed > 0 ? "error" : "success",
      );
      qc.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("/alerts/log") });
    } catch (e) {
      toast.show(e instanceof Error ? e.message : "Run failed", "error");
    } finally {
      setBusy(false);
    }
  }

  const selectCls = "border rounded-lg px-3 py-2 text-xs bg-white";
  return (
    <div className="space-y-4">
      <PageHeader
        title="Early-warning Alerts"
        subtitle="Attendance < 75% · any subject < 40% · composite < 50% · submissions < 50%. Same alert is not repeated within 7 days."
      />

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
          <span>From</span>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className={selectCls} aria-label="Alerts from date" />
        </label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1">
          <span>To</span>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className={selectCls} aria-label="Alerts to date" />
        </label>
        {isAdmin && (
          <>
            <span className="pb-2">
              <Switch label="Dry run (log only, send nothing)" checked={dryRun} onChange={setDryRun} />
            </span>
            <button
              type="button"
              onClick={runNow}
              disabled={busy}
              className="gf-btn-primary text-xs disabled:opacity-50 ml-auto"
              style={{ padding: ".55rem .9rem" }}
            >
              {busy ? <Spinner size={14} /> : <Icon name="alerts" size={14} />} {busy ? "Running…" : "Run now"}
            </button>
          </>
        )}
      </div>

      <div className="gf-card p-3">
        {logQ.isLoading ? (
          <p className="text-xs p-3" style={{ color: "var(--muted)" }} role="status">Loading alerts…</p>
        ) : rows.length === 0 ? (
          <EmptyState
            title="No alerts logged"
            hint={isAdmin ? "No alerts match these filters. Try Run now (dry run) to evaluate current students." : "No alerts match these filters."}
            icon={<Icon name="alerts" size={34} />}
          />
        ) : (
          <DataTable
            columns={[
              { key: "created_at", label: "Date", render: (r: any) => <span style={{ color: "var(--muted)" }}>{String(r.created_at ?? "").slice(0, 10)}</span> },
              { key: "student_name", label: "Student", render: (r: any) => <span className="font-medium" style={{ color: "var(--text)" }}>{r.student_name ?? "—"}</span> },
              { key: "alert_type", label: "Alert", render: (r: any) => <span className="capitalize">{String(r.alert_type).replace(/_/g, " ")}</span> },
              { key: "period_key", label: "Period", render: (r: any) => <span style={{ color: "var(--muted)" }}>{r.period_key}</span> },
              { key: "channel", label: "Channel" },
              {
                key: "status", label: "Status", render: (r: any) => (
                  <StatusPill
                    status={r.status === "sent" ? "published" : r.status === "failed" ? "failed" : "flagged"}
                    label={r.status}
                  />
                ),
              },
              {
                key: "detail", label: "Detail", render: (r: any) => (
                  <span className="block max-w-xs truncate" title={JSON.stringify(r.detail ?? {})} style={{ color: "var(--muted)" }}>
                    {r.alert_type === "low_attendance" ? `attendance ${r.detail?.attendance_pct}%`
                      : r.alert_type === "low_composite" ? `composite ${r.detail?.composite}%`
                      : r.alert_type === "missing_submissions" ? `submissions ${r.detail?.assignments_pct}%`
                      : r.alert_type === "low_marks" ? (r.detail?.subjects ?? []).map((s: any) => `${s.subject_name} ${s.pct}%`).join(", ")
                      : "—"}
                  </span>
                ),
              },
            ]}
            rows={rows as any}
            searchKey="student_name"
            emptyTitle="No alerts match your search."
          />
        )}
      </div>
      {toast.node}
    </div>
  );
}
