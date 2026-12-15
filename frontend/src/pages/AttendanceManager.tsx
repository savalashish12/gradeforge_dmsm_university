import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { API_BASE, api } from "../lib/api";
import { ConfirmDialog, CountdownRing, Modal, ProgressBar } from "../components/ui";
import { Icon } from "../lib/icons";

const inputCls = "border rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500";
const selectCls = `${inputCls} bg-white`;
const btnCls = "px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50";

type SessionRow = {
  id: string;
  subject_id: string;
  subject_name: string | null;
  division_id: string;
  division_name: string | null;
  session_type: string;
  session_date: string;
  is_active: boolean;
  mode?: string;
  expires_at: string | null;
  marked_count: number;
  present_count: number;
  absent_count: number;
};

type RecRow = { user_id: string; user_name: string | null; status: string; method?: string; marked_at: string | null };

function SessionCard({ token, s }: { token: string; s: SessionRow }) {
  const qc = useQueryClient();
  const [key, setKey] = useState<string | null>(null);
  const [expiry, setExpiry] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [absentId, setAbsentId] = useState("");
  const [manualId, setManualId] = useState("");
  const [projector, setProjector] = useState(false);
  const [projectorKey, setProjectorKey] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualReason, setManualReason] = useState("");
  const [confirmClose, setConfirmClose] = useState(false);
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState("");

  const status = useQuery({
    queryKey: [`/attendance/sessions/${s.id}/status`, token],
    queryFn: () => api(`/attendance/sessions/${s.id}/status`, token ?? ""),
    enabled: !!token && open,
  });
  const roster = useQuery({
    queryKey: [`/institute/student-enrollments?division_id=${s.division_id}`, token],
    queryFn: () => api(`/institute/student-enrollments?division_id=${s.division_id}`, token ?? ""),
    enabled: !!token && open,
  });
  const qrQ = useQuery({
    queryKey: [`/attendance/sessions/${s.id}/qr`, token],
    queryFn: () => api(`/attendance/sessions/${s.id}/qr`, token ?? ""),
    enabled: !!token && !!key,
    refetchInterval: 15000,
  });
  const qrToken: string | null = qrQ.data?.token ?? null;

  const records: RecRow[] = status.data?.records ?? [];
  const enrolled: any[] = roster.data ?? [];
  const markedIds = new Set(records.map((r) => r.user_id));
  const unmarked = enrolled.filter((e: any) => !markedIds.has(e.user_id));

  async function start() {
    setMsg("");
    try {
      const res = await api(`/attendance/sessions/${s.id}/start`, token, { method: "POST" });
      setKey(res.key);
      setExpiry(res.expires_at ?? null);
      qc.invalidateQueries({ queryKey: ["/attendance/today"] });
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Start failed");
    }
  }

  async function close() {
    await api(`/attendance/sessions/${s.id}/close`, token, { method: "POST" });
    setKey(null);
    setExpiry(null);
    qc.invalidateQueries({ queryKey: ["/attendance/today"] });
  }

  async function markAbsent(e: FormEvent) {
    e.preventDefault();
    if (!absentId) return;
    setMsg("");
    try {
      await api("/attendance/mark", token, {
        method: "POST",
        body: JSON.stringify({ session_id: s.id, user_id: absentId, status: "ABSENT" }),
      });
      setAbsentId("");
      status.refetch();
      qc.invalidateQueries({ queryKey: ["/attendance/today"] });
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Failed");
    }
  }

  async function markManual(e: FormEvent) {
    e.preventDefault();
    if (!manualId) return;
    if (!manualReason.trim()) {
      setMsg("A reason is required for manual attendance.");
      return;
    }
    setMsg("");
    try {
      await api(`/attendance/sessions/${s.id}/manual`, token, {
        method: "POST",
        body: JSON.stringify({ user_id: manualId, reason: manualReason.trim() }),
      });
      setManualId("");
      setManualReason("");
      setManualOpen(false);
      status.refetch();
      qc.invalidateQueries({ queryKey: ["/attendance/today"] });
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Failed");
    }
  }

  async function copyKey() {
    if (!key) return;
    try {
      await navigator.clipboard.writeText(key);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable */
    }
  }

  return (
    <div className="bg-white border rounded-2xl p-4 shadow-xs">
      <div className="flex items-center justify-between">
        <div>
          <span className="font-semibold text-gray-900">{s.subject_name ?? "…"}</span>
          <span className="text-gray-400 text-xs"> · {s.division_name ?? "…"} · {s.session_type}</span>
          <div className="text-[11px] text-gray-500 mt-0.5">
            {s.present_count} present · {s.absent_count} absent · {s.marked_count} marked
            {s.is_active && s.expires_at && (
              <> · open till {s.expires_at.slice(11, 16)}</>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          {s.is_active ? (
            <button onClick={() => setConfirmClose(true)} className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-medium border">End early</button>
          ) : (
            <button onClick={start} className="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-xs font-semibold">Start / show key</button>
          )}
          <button onClick={() => setOpen(!open)} className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-xs font-medium border border-blue-200">
            {open ? "Hide roster" : "Roster →"}
          </button>
        </div>
      </div>

      {key && (
        <div className="mt-3 bg-gray-900 text-white rounded-xl p-4">
          <div className="flex items-center justify-center gap-6 flex-wrap">
            <div className="text-center">
              <div className="text-[11px] text-gray-400 uppercase tracking-widest mb-1">display this key</div>
              <div className="text-4xl font-mono font-bold tracking-[0.3em]">{key}</div>
              <div className="flex items-center justify-center gap-3 mt-3">
                {expiry && <CountdownRing to={expiry} totalMs={120000} size={76} />}
                <span className="flex flex-col gap-1.5">
                  <button type="button" onClick={copyKey} className="text-[11px] px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 inline-flex items-center gap-1.5">
                    <Icon name="copy" size={13} /> {copied ? "Copied" : "Copy key"}
                  </button>
                  <button type="button" onClick={() => setProjectorKey(true)} className="text-[11px] px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 inline-flex items-center gap-1.5">
                    <Icon name="eye" size={13} /> Project key
                  </button>
                </span>
              </div>
            </div>
            {qrToken && (
              <div className="text-center">
                <div className="bg-white rounded-lg p-2 inline-block"><QRCodeSVG value={qrToken} size={132} /></div>
                <div className="mt-1">
                  <button onClick={() => setProjector(true)} className="text-[11px] px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20">Project QR</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {projector && qrToken && (
        <div className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center gap-4" onClick={() => setProjector(false)} role="dialog" aria-label="QR projector view">
          <div className="bg-white rounded-2xl p-4"><QRCodeSVG value={qrToken} size={320} /></div>
          <p className="text-gray-300 text-xs">Tap anywhere to close</p>
        </div>
      )}
      {projectorKey && key && (
        <div className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center gap-5" onClick={() => setProjectorKey(false)} role="dialog" aria-label="Key projector view">
          <p className="text-gray-300 text-xs uppercase tracking-widest">Attendance key — {s.subject_name ?? ""}</p>
          <div className="font-mono font-bold text-white" style={{ fontSize: "clamp(3rem, 10vw, 6rem)", letterSpacing: "0.18em" }}>{key}</div>
          {expiry && <CountdownRing to={expiry} totalMs={120000} size={96} />}
          <p className="text-gray-300 text-xs">Tap anywhere to close</p>
        </div>
      )}
      {msg && <p className="text-[11px] text-red-600 mt-2">{msg}</p>}

      {open && (
        <div className="mt-3 border-t pt-3 space-y-3">
          {(records.length + unmarked.length) > 0 && (
            <div>
              <div className="flex justify-between text-[11px] mb-1" style={{ color: "var(--muted)" }}>
                <span>Marked {records.length} / {records.length + unmarked.length}</span>
                <span className="font-bold">{Math.round((records.length / Math.max(1, records.length + unmarked.length)) * 100)}%</span>
              </div>
              <ProgressBar value={(records.length / Math.max(1, records.length + unmarked.length)) * 100} />
            </div>
          )}
          {records.length === 0 ? (
            <p className="text-[11px] text-gray-400">Nobody marked yet.</p>
          ) : (
            <table className="w-full text-xs">
              <thead><tr className="text-left text-gray-400 border-b"><th className="pb-1">Student</th><th className="pb-1">Status</th><th className="pb-1">Method</th><th className="pb-1">Marked at</th></tr></thead>
              <tbody>
                {records.map((r) => (
                  <tr key={r.user_id} className="border-b last:border-0">
                    <td className="py-1.5 font-medium text-gray-900">{r.user_name ?? r.user_id}</td>
                    <td className={`py-1.5 font-semibold ${r.status === "PRESENT" ? "text-green-700" : "text-red-600"}`}>{r.status}</td>
                    <td className="py-1.5 text-gray-500">
                      <span className="inline-flex items-center gap-1">
                        <Icon name={r.method === "qr" ? "qrCode" : r.method === "manual" ? "edit" : "keyRound"} size={13} />
                        {r.method === "qr" ? "QR" : r.method === "manual" ? "manual" : "key"}
                      </span>
                    </td>
                    <td className="py-1.5 text-gray-400">{r.marked_at?.slice(11, 16) ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {unmarked.length > 0 && (
            <form onSubmit={markAbsent} className="flex gap-2 items-center">
              <select value={absentId} onChange={(e) => setAbsentId(e.target.value)} className={`${selectCls} flex-1`}>
                <option value="">— mark a student absent —</option>
                {unmarked.map((u: any) => <option key={u.user_id} value={u.user_id}>{u.student_name}</option>)}
              </select>
              <button className="px-3 py-2 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg text-xs font-medium border border-red-200">Mark absent</button>
            </form>
          )}
          {unmarked.length > 0 && (
            <button type="button" onClick={() => setManualOpen(true)} className="px-3 py-2 bg-green-50 hover:bg-green-100 text-green-700 rounded-lg text-xs font-medium border border-green-200 inline-flex items-center gap-1.5">
              <Icon name="edit" size={14} /> Manual present
            </button>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmClose}
        title="End this session early?"
        message="Students who have not marked yet will no longer be able to join this session."
        confirmLabel="End session"
        danger
        onCancel={() => setConfirmClose(false)}
        onConfirm={() => { setConfirmClose(false); close(); }}
      />

      <Modal
        open={manualOpen}
        title="Manual attendance"
        onClose={() => setManualOpen(false)}
        footer={
          <>
            <button type="button" className="gf-btn-ghost" onClick={() => setManualOpen(false)}>Cancel</button>
            <button type="submit" form="gf-manual-form" className="gf-btn-primary" disabled={!manualId || !manualReason.trim()}>Mark present</button>
          </>
        }
      >
        <form id="gf-manual-form" onSubmit={markManual} className="space-y-3">
          <label className="block text-xs font-medium" style={{ color: "var(--muted)" }}>
            Student
            <select value={manualId} onChange={(e) => setManualId(e.target.value)} className={`${selectCls} w-full mt-1`} aria-label="Student">
              <option value="">— select a student —</option>
              {unmarked.map((u: any) => <option key={u.user_id} value={u.user_id}>{u.student_name}</option>)}
            </select>
          </label>
          <label className="block text-xs font-medium" style={{ color: "var(--muted)" }}>
            Reason (required, written to the audit log)
            <textarea
              value={manualReason}
              onChange={(e) => setManualReason(e.target.value)}
              rows={3}
              className="gf-input w-full mt-1"
              style={{ padding: ".55rem .75rem" }}
              placeholder="e.g. Student arrived late with prior permission"
              aria-invalid={Boolean(msg && !manualReason.trim())}
            />
          </label>
          {msg && <p className="text-[11px] font-medium" style={{ color: "var(--danger)" }} role="alert">{msg}</p>}
        </form>
      </Modal>
    </div>
  );
}

export default function AttendanceManager({ token }: { token: string }) {
  const qc = useQueryClient();
  const [subjectId, setSubjectId] = useState("");
  const [divisionId, setDivisionId] = useState("");
  const [stype, setStype] = useState("ENTRY");
  const [mode, setMode] = useState("both");
  const [msg, setMsg] = useState("");

  const today = useQuery({
    queryKey: ["/attendance/today", token],
    queryFn: () => api("/attendance/today", token ?? ""),
    enabled: !!token,
    refetchInterval: 30000,
  });
  const mine = useQuery({
    queryKey: ["/institute/teacher-subjects", token],
    queryFn: () => api("/institute/teacher-subjects", token ?? ""),
    enabled: !!token,
  });

  const sessions: SessionRow[] = today.data ?? [];
  const assignments: any[] = mine.data ?? [];
  const subjects = [...new Map(assignments.map((a: any) => [a.subject_id, a.subject_name])).entries()]
    .map(([id, name]) => ({ id, name }));
  const divisions = [...new Map(assignments.map((a: any) => [a.division_id, a.division_name])).entries()]
    .map(([id, name]) => ({ id, name }));

  async function create(e: FormEvent) {
    e.preventDefault();
    if (!subjectId || !divisionId) {
      setMsg("Pick a subject and division.");
      return;
    }
    setMsg("");
    try {
      await api("/attendance/sessions", token, {
        method: "POST",
        body: JSON.stringify({ subject_id: subjectId, division_id: divisionId, session_type: stype, mode }),
      });
      qc.invalidateQueries({ queryKey: ["/attendance/today"] });
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Create failed");
    }
  }

  return (
    <div className="space-y-5">
      <form onSubmit={create} className="bg-white border rounded-2xl p-4 shadow-xs flex gap-3 items-end flex-wrap">
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1">
          <span>Subject (your assignments)</span>
          <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className={selectCls}>
            <option value="">— pick —</option>
            {subjects.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1">
          <span>Division</span>
          <select value={divisionId} onChange={(e) => setDivisionId(e.target.value)} className={selectCls}>
            <option value="">— pick —</option>
            {divisions.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1">
          <span>Type</span>
          <select value={stype} onChange={(e) => setStype(e.target.value)} className={selectCls}>
            <option value="ENTRY">ENTRY</option>
            <option value="EXIT">EXIT</option>
          </select>
        </label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1">
          <span>Mode</span>
          <select value={mode} onChange={(e) => setMode(e.target.value)} className={selectCls}>
            <option value="both">Key + QR</option>
            <option value="key">Key only</option>
            <option value="qr">QR only</option>
          </select>
        </label>
        <button className={btnCls}>Create session</button>
        <button
          type="button"
          disabled={!subjectId}
          onClick={async () => {
            try {
              const res = await fetch(`${API_BASE}/attendance/subject/${subjectId}/export.csv`, {
                headers: token ? { Authorization: `Bearer ${token}` } : {},
              });
              if (!res.ok) throw new Error(`Export failed (${res.status})`);
              const url = URL.createObjectURL(await res.blob());
              const a = document.createElement("a");
              a.href = url; a.download = `attendance-${subjectId}.csv`;
              document.body.appendChild(a); a.click(); a.remove();
              URL.revokeObjectURL(url);
            } catch (err) {
              setMsg(err instanceof Error ? err.message : "Export failed");
            }
          }}
          className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-medium border disabled:opacity-40"
        >
          Export CSV
        </button>
        {msg && <p className="text-[11px] text-red-600 w-full">{msg}</p>}
      </form>

      {sessions.length === 0 ? (
        <p className="text-xs text-gray-400 py-6 text-center">No sessions for your classes today — create one above.</p>
      ) : (
        sessions.map((s) => <SessionCard key={s.id} token={token} s={s} />)
      )}
    </div>
  );
}
