import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";

export default function TeacherSelfMark({ token }: { token: string }) {
  const qc = useQueryClient();
  const [key, setKey] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [sessionId, setSessionId] = useState("");
  const today = useQuery({
    queryKey: ["/attendance/today", token],
    queryFn: () => api("/attendance/today", token ?? ""),
    enabled: !!token,
    refetchInterval: 30000,
  });
  const open = ((today.data ?? []) as any[]).filter((s) => s.is_active && !s.my_status);

  async function mark() {
    if (!sessionId) return setMsg("Pick a session first.");
    if (!key.trim()) return setMsg("Enter the key displayed for the class.");
    setBusy(true);
    setMsg("");
    try {
      await api("/attendance/mark", token, {
        method: "POST",
        body: JSON.stringify({ session_id: sessionId, key: key.trim() }),
      });
      setKey("");
      setSessionId("");
      setMsg("Marked ✓");
      qc.invalidateQueries({ queryKey: ["/attendance/today"] });
      qc.invalidateQueries({ queryKey: ["/attendance/my-own"] });
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Marking failed");
    } finally {
      setBusy(false);
    }
  }

  if (open.length === 0) return null;
  return (
    <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 shadow-xs">
      <h2 className="text-sm font-bold text-blue-900 mb-1">Mark my own attendance</h2>
      <p className="text-[11px] text-blue-700 mb-3">Use the same key you displayed — teachers mark themselves per session.</p>
      <div className="flex gap-2 flex-wrap">
        <select value={sessionId} onChange={(e) => setSessionId(e.target.value)} className="border rounded-lg px-3 py-1.5 text-xs bg-white flex-1 min-w-44">
          <option value="">— Pick session —</option>
          {open.map((s: any) => (
            <option key={s.id} value={s.id}>
              {s.subject_name ?? "…"} · {s.division_name ?? "…"} · {s.session_type}
            </option>
          ))}
        </select>
        <input
          value={key}
          onChange={(e) => setKey(e.target.value.toUpperCase())}
          placeholder="6-char key"
          maxLength={6}
          className="border rounded-lg px-3 py-1.5 text-xs font-mono uppercase tracking-widest w-32"
        />
        <button onClick={mark} disabled={busy} className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50">
          {busy ? "…" : "Mark present"}
        </button>
      </div>
      {msg && <p className="text-[11px] text-blue-800 mt-2">{msg}</p>}
    </div>
  );
}

