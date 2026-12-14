import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";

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
      qc.invalidateQueries({ queryKey: ["/attendance/today"] });
      qc.invalidateQueries({ queryKey: ["/attendance/my-own"] });
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Marking failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="flex gap-2">
        <input
          value={key}
          onChange={(e) => setKey(e.target.value.toUpperCase())}
          placeholder="6-char key"
          maxLength={6}
          className="flex-1 border rounded-lg px-3 py-1.5 text-xs font-mono uppercase tracking-widest focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button
          onClick={mark}
          disabled={busy}
          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50"
        >
          {busy ? "…" : "Mark present"}
        </button>
        {scanning ? (
          <button onClick={stopScan} className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-semibold border">Stop scan</button>
        ) : (
          <button onClick={startScan} className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold">Scan QR</button>
        )}
      </div>
      {scanning && <div id={readerId} className="mt-2 rounded-xl overflow-hidden" />}
      <p className="text-[11px] text-gray-400 mt-1">Scan the QR on screen, or type the 6-char key above.</p>
      {msg && <p className="text-[11px] text-red-600 mt-1">{msg}</p>}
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

  return (
    <div className="space-y-6">
      {perSubject.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold mb-3 text-gray-900">Subject-wise attendance</h2>
          <div className="grid grid-cols-2 gap-3">
            {perSubject.map((s) => (
              <div key={s.subject_id} className="bg-white border rounded-2xl p-4 shadow-xs text-center">
                <div className="text-xl font-bold text-gray-900">{s.pct === null ? "—" : `${s.pct}%`}</div>
                <div className="text-[11px] font-semibold text-gray-700 mt-0.5 truncate">{s.subject_name}</div>
                <div className="text-[11px] text-gray-400">{s.present}/{s.total} sessions</div>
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
                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                      s.my_status === "PRESENT"
                        ? "bg-green-100 text-green-700 border-green-200"
                        : "bg-red-100 text-red-700 border-red-200"
                    }`}>
                      {s.my_status}
                    </span>
                  ) : s.is_active ? (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 border border-blue-200 animate-pulse">
                      OPEN
                    </span>
                  ) : (
                    <span className="text-[11px] text-gray-400">not started</span>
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
          <p className="text-gray-500 text-xs">Nothing marked yet.</p>
        ) : (
          <div className="bg-white border rounded-xl overflow-hidden shadow-xs">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-gray-400 border-b bg-gray-50/50">
                  <th className="p-3">Date</th>
                  <th className="p-3">Subject</th>
                  <th className="p-3">Division</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {hist.map((h) => (
                  <tr key={h.id} className="border-b last:border-0 hover:bg-gray-50/50">
                    <td className="p-3 text-gray-600">{h.session_date ?? "—"}</td>
                    <td className="p-3 font-medium text-gray-900">{h.subject_name ?? "—"}</td>
                    <td className="p-3 text-gray-600">{h.division_name ?? "—"}</td>
                    <td className="p-3 text-gray-500">{h.session_type ?? "—"}</td>
                    <td className="p-3">
                      <span className={`font-semibold ${h.status === "PRESENT" ? "text-green-700" : "text-red-600"}`}>
                        {h.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
