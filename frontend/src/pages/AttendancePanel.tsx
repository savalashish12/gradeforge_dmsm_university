import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { AlertBanner, DataTable, EmptyState, OtpInput, ProgressBar, StatusPill } from "../components/ui";
import { Icon } from "../lib/icons";
import emptyAttendance from "../assets/maroon/empty-attendance.webp";

type TodayRow = {
  id: string;
  subject_name: string | null;
  division_name: string | null;
  session_type: string;
  is_active: boolean;
  expires_at: string | null;
  marked_count: number;
  my_status: string | null;
};

type OwnRow = {
  id: string;
  session_date: string | null;
  session_type: string | null;
  subject_name: string | null;
  division_name: string | null;
  status: string;
  marked_at: string | null;
};

function friendlyErr(err: unknown): string {
  const raw = err instanceof Error ? err.message : "Marking failed";
  const i = raw.indexOf("{");
  if (i >= 0) {
    try {
      const d = JSON.parse(raw.slice(i))?.detail;
      if (d) return String(d);
    } catch { /* fall through */ }
  }
  return raw.replace(/^\d+\s*/, "");
}

function MarkBox({ token, sessionId }: { token: string; sessionId: string }) {
  const qc = useQueryClient();
  const [key, setKey] = useState("");
  const [msg, setMsg] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const scannerRef = useRef<any>(null);
  const readerId = `qr-reader-${sessionId.replace(/[^a-zA-Z0-9]/g, "")}`;

  function done() {
    qc.invalidateQueries({ queryKey: ["/attendance/today"] });
    qc.invalidateQueries({ queryKey: ["/attendance/my-own"] });
    qc.invalidateQueries({ queryKey: ["/attendance/summary"] });
  }

  async function stopScan() {
    try { await scannerRef.current?.stop(); } catch { /* already stopped */ }
    scannerRef.current = null;
    setScanning(false);
  }

  async function startScan() {
    setMsg("");
    setScanning(true);
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const scanner = new Html5Qrcode(readerId);
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: 220 },
        async (decoded: string) => {
          await stopScan();
          try {
            let deviceHash = localStorage.getItem("gf_device_hash");
            if (!deviceHash) {
              deviceHash = crypto.randomUUID();
              localStorage.setItem("gf_device_hash", deviceHash);
            }
            await api("/attendance/mark-qr", token, {
              method: "POST",
              body: JSON.stringify({ token: decoded.trim(), device_hash: deviceHash }),
            });
            setSuccess(true);
            setMsg("Marked present via QR.");
            done();
          } catch (err) {
            setMsg(friendlyErr(err));
          }
        },
        () => { /* per-frame decode errors are expected */ },
      );
    } catch {
      setMsg("Camera permission denied or unavailable — use the key below.");
      setScanning(false);
      scannerRef.current = null;
    }
  }

  async function mark() {
    if (!key.trim()) {
      setMsg("Enter the key shown on screen.");
      return;
    }
    setBusy(true);
    setMsg("");
    try {
      await api("/attendance/mark", token, {
        method: "POST",
        body: JSON.stringify({ session_id: sessionId, key: key.trim() }),
      });
      setKey("");
      setSuccess(true);
      setMsg("Marked present.");
      qc.invalidateQueries({ queryKey: ["/attendance/today"] });
      qc.invalidateQueries({ queryKey: ["/attendance/my-own"] });
    } catch (err) {
      setSuccess(false);
      setMsg(friendlyErr(err));
    } finally {
      setBusy(false);
    }
  }

  const errLower = msg.toLowerCase();
  const errTitle = success ? "Marked" : errLower.includes("expired") ? "Key expired" : errLower.includes("already") ? "Already marked" : errLower.includes("invalid") ? "Wrong key" : errLower.includes("camera") ? "Camera unavailable" : "Could not mark attendance";

  return (
    <div className="space-y-2.5">
      <OtpInput value={key} onChange={(v) => { setKey(v); setSuccess(false); }} length={6} numeric={false} label="Attendance key" />
      <div className="flex gap-2 flex-wrap">
        <button
          type="button"
          onClick={mark}
          disabled={busy || key.replace(/\s/g, "").length !== 6}
          className="gf-btn-primary nudge text-xs disabled:opacity-50"
        >
          <Icon name="keyRound" size={14} /> {busy ? "Marking…" : "Mark present"}
        </button>
        {scanning ? (
          <button type="button" onClick={stopScan} className="gf-btn-ghost text-xs">Stop scan</button>
        ) : (
          <button type="button" onClick={() => { setSuccess(false); startScan(); }} className="gf-btn-ghost text-xs inline-flex items-center gap-1.5">
            <Icon name="qrCode" size={15} /> Scan QR
          </button>
        )}
      </div>
      {scanning && <div id={readerId} className="rounded-xl overflow-hidden" />}
      <p className="text-[11px]" style={{ color: "var(--muted)" }}>Scan the QR on screen, or type the 6-character key above.</p>
      {msg && (
        <AlertBanner
          tone={success ? "success" : errLower.includes("camera") ? "warn" : "error"}
          title={errTitle}
          message={msg}
        />
      )}
    </div>
  );
}

export default function AttendancePanel({ token }: { token: string }) {
  const today = useQuery({
    queryKey: ["/attendance/today", token],
    queryFn: () => api("/attendance/today", token ?? ""),
    enabled: !!token,
    refetchInterval: 30000,
  });
  const own = useQuery({
    queryKey: ["/attendance/my-own", token],
    queryFn: () => api("/attendance/my-own", token ?? ""),
    enabled: !!token,
  });
  const summary = useQuery({
    queryKey: ["/attendance/summary", token],
    queryFn: () => api("/attendance/summary", token ?? ""),
    enabled: !!token,
  });

  const rows: TodayRow[] = today.data ?? [];
  const hist: OwnRow[] = own.data ?? [];
  const perSubject: { subject_id: string; subject_name: string; present: number; total: number; pct: number | null }[] =
    (summary.data as any)?.subjects ?? [];
  const [monthFilter, setMonthFilter] = useState("");
  const filteredHist = hist.filter((h) => !monthFilter || (h.session_date ?? "").startsWith(monthFilter));

  return (
    <div className="space-y-6">
      {perSubject.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold mb-3 text-gray-900">Subject-wise attendance</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {perSubject.map((s) => (
              <div key={s.subject_id} className="gf-card is-interactive p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold truncate" style={{ color: "var(--text)" }}>{s.subject_name}</span>
                  {s.pct !== null && s.pct < 75 && <StatusPill status="flagged" label="Below 75%" />}
                </div>
                <div className="relative mt-3">
                  <ProgressBar value={s.pct ?? 0} />
                  <span className="absolute -top-0.5" style={{ left: "75%", width: 2, height: 12, background: "var(--danger)" }} aria-hidden="true" />
                </div>
                <div className="flex justify-between text-[11px] mt-1.5" style={{ color: "var(--muted)" }}>
                  <span>{s.present}/{s.total} sessions</span>
                  <span className="font-bold" style={{ color: "var(--text)" }}>{s.pct === null ? "—" : `${s.pct}%`}</span>
                </div>
                <p className="text-[10px] mt-0.5" style={{ color: "var(--muted)" }}><span style={{ color: "var(--danger)", fontWeight: 700 }}>|</span> 75% required</p>
              </div>
            ))}
          </div>
        </section>
      )}
      <section>
        <h2 className="text-lg font-semibold mb-3 text-gray-900">Today&apos;s Attendance</h2>
        {rows.length === 0 ? (
          <p className="text-gray-500 text-xs">No sessions for your classes today.</p>
        ) : (
          <div className="space-y-3">
            {rows.map((s) => (
              <div key={s.id} className="bg-white border rounded-xl p-4 shadow-xs">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <span className="font-medium text-gray-900">{s.subject_name ?? "…"}</span>
                    <span className="text-gray-400 text-xs"> · {s.division_name ?? "…"} · {s.session_type}</span>
                  </div>
                  {s.my_status ? (
                    <StatusPill status={s.my_status} label={s.my_status} />
                  ) : s.is_active ? (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-0.5 rounded-full border" style={{ background: "color-mix(in srgb, var(--info) 14%, transparent)", color: "var(--info)", borderColor: "var(--border)" }}>
                      <span className="live-dot" aria-hidden="true" /> OPEN
                    </span>
                  ) : (
                    <span className="text-[11px]" style={{ color: "var(--muted)" }}>not started</span>
                  )}
                </div>
                {!s.my_status && s.is_active && <MarkBox token={token} sessionId={s.id} />}
                {!s.my_status && !s.is_active && (
                  <p className="text-[11px] text-gray-400">Wait for your teacher to display the key.</p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="text-lg font-semibold mb-3 text-gray-900">My Record</h2>
        {hist.length === 0 ? (
          <EmptyState title="Nothing marked yet" hint="Your marked sessions will appear here." illustration={<img src={emptyAttendance} alt="" width={600} height={450} loading="lazy" style={{ height: 110, width: "auto", maxWidth: "100%", objectFit: "contain" }} />} />
        ) : (
          <div className="space-y-3">
            <label className="inline-flex flex-col gap-1 text-[11px] font-medium" style={{ color: "var(--muted)" }}>
              Month
              <input
                type="month"
                aria-label="Filter by month"
                className="gf-input"
                style={{ padding: ".45rem .7rem", fontSize: 12 }}
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
              />
            </label>
            <div className="gf-card p-3">
              <DataTable
                columns={[
                  { key: "session_date", label: "Date", render: (h: any) => <span style={{ color: "var(--muted)" }}>{h.session_date ?? "—"}</span> },
                  { key: "subject_name", label: "Subject", render: (h: any) => <span className="font-medium" style={{ color: "var(--text)" }}>{h.subject_name ?? "—"}</span> },
                  { key: "division_name", label: "Division" },
                  { key: "session_type", label: "Type" },
                  { key: "status", label: "Status", render: (h: any) => <StatusPill status={h.status} label={h.status} /> },
                ]}
                rows={filteredHist as any}
                searchKey="subject_name"
                emptyTitle="No records in this month."
              />
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
