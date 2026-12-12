import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";

type Criterion = { name: string; weight: string; max_score: string; description: string };
const EMPTY: Criterion = { name: "", weight: "", max_score: "", description: "" };
const TYPES = ["essay", "code", "report", "case_study"] as const;

export default function RubricBuilder({ token, onSaved }: { token: string; onSaved: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [atype, setAtype] = useState<string>("essay");
  const [criteria, setCriteria] = useState<Criterion[]>([{ ...EMPTY }, { ...EMPTY }]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const total = criteria.reduce((s, c) => s + (parseFloat(c.weight) || 0), 0);
  const remaining = 100 - total;
  const complete =
    name.trim().length > 0 &&
    criteria.length > 0 &&
    Math.abs(total - 100) < 0.01 &&
    criteria.every((c) => c.name.trim() && c.description.trim() && (parseFloat(c.max_score) || 0) > 0);

  function set(i: number, patch: Partial<Criterion>) {
    setCriteria(criteria.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  }

  async function save() {
    if (!complete || busy) return;
    setBusy(true);
    setMsg("");
    try {
      await api("/rubrics", token, {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          assignment_type: atype,
          criteria: criteria.map((c) => ({
            name: c.name.trim(),
            weight: parseFloat(c.weight),
            max_score: parseFloat(c.max_score),
            description: c.description.trim(),
          })),
        }),
      });
      setMsg("Rubric saved and criteria embedded for RAG.");
      setName("");
      setCriteria([{ ...EMPTY }, { ...EMPTY }]);
      queryClient.invalidateQueries({ queryKey: ["rubrics"] });
      onSaved();
    } catch (err) {
      setMsg(`Save failed: ${err instanceof Error ? err.message : err}`);
    } finally {
      setBusy(false);
    }
  }

  const field = "border rounded-lg px-2 py-1.5 text-sm w-full focus:outline-none focus:ring-2 focus:ring-blue-500";

  return (
    <div className="bg-white border rounded-xl p-5 space-y-4">
      <h3 className="font-semibold">New rubric</h3>
      <div className="flex gap-2">
        <input className={field} placeholder="Rubric name (e.g. Python Project)" value={name} onChange={(e) => setName(e.target.value)} />
        <select className={`${field} max-w-40`} value={atype} onChange={(e) => setAtype(e.target.value)}>
          {TYPES.map((t) => (<option key={t} value={t}>{t}</option>))}
        </select>
      </div>

      {criteria.map((c, i) => (
        <div key={i} className="border rounded-lg p-3 space-y-2 bg-gray-50">
          <div className="flex gap-2">
            <input className={field} placeholder={`Criterion ${i + 1} name`} value={c.name} onChange={(e) => set(i, { name: e.target.value })} />
            <button onClick={() => setCriteria(criteria.filter((_, j) => j !== i))} className="text-xs text-red-500 px-2">remove</button>
          </div>
          <div className="flex gap-2">
            <input className={field} placeholder="weight %" type="number" min="0" value={c.weight} onChange={(e) => set(i, { weight: e.target.value })} />
            <input className={field} placeholder="max score" type="number" min="0" value={c.max_score} onChange={(e) => set(i, { max_score: e.target.value })} />
          </div>
          <input className={field} placeholder="Description — the AI grades from this text" value={c.description} onChange={(e) => set(i, { description: e.target.value })} />
        </div>
      ))}

      <div className="flex items-center justify-between">
        <button onClick={() => setCriteria([...criteria, { ...EMPTY }])} className="text-xs px-3 py-1.5 border rounded-lg">
          + Add criterion
        </button>
        <span className={`text-xs font-medium ${Math.abs(total - 100) < 0.01 ? "text-green-600" : "text-amber-600"}`}>
          Total {total.toFixed(1)}% {remaining !== 0 && `(need ${remaining.toFixed(1)} more)`} — must equal 100
        </span>
      </div>

      {msg && <p className="text-xs text-gray-600">{msg}</p>}
      <button onClick={save} disabled={!complete || busy} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm disabled:opacity-40">
        {busy ? "Saving + embedding…" : "Save rubric"}
      </button>
    </div>
  );
}
