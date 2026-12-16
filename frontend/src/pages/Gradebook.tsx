import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { ConfirmModal, WingBadge } from "../components/ui";

const inputCls = "border rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500";
const selectCls = `${inputCls} bg-white`;
const btnCls = "px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50";

const CTYPES = ["MST", "ESE", "PRACTICAL", "ASSIGNMENT", "QUIZ", "OTHER"];

type Comp = { id: string; subject_id: string; name: string; max_marks: number; weight_pct: number; component_type: string };
type StudentRow = { user_id: string; student_name: string; pct: number; grade: string; wing?: string | null; marks: Record<string, number | null> };

export default function Gradebook({ token }: { token: string }) {
  const qc = useQueryClient();
  const [subjectId, setSubjectId] = useState("");
  const [divisionId, setDivisionId] = useState("");
  const [compId, setCompId] = useState("");
  const [msg, setMsg] = useState("");

  // component-setup form
  const [cname, setCname] = useState("");
  const [cmax, setCmax] = useState("30");
  const [cweight, setCweight] = useState("30");
  const [ctype, setCtype] = useState("MST");

  // entry grid state: user_id -> text input
  const [cells, setCells] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const mine = useQuery({
    queryKey: ["/institute/teacher-subjects", token],
    queryFn: () => api("/institute/teacher-subjects", token ?? ""),
    enabled: !!token,
  });
  const assignments: any[] = mine.data ?? [];
  const subjects = [...new Map(assignments.map((a: any) => [a.subject_id, a.subject_name])).entries()]
    .map(([id, name]) => ({ id, name }));
  const divisions = [...new Map(
    assignments.filter((a: any) => !subjectId || a.subject_id === subjectId)
      .map((a: any) => [a.division_id, a.division_name])
  ).entries()].map(([id, name]) => ({ id, name }));

  const compsQ = useQuery({
    queryKey: [`/marks/components?subject_id=${subjectId}`, token],
    queryFn: () => api(`/marks/components?subject_id=${subjectId}`, token ?? ""),
    enabled: !!token && !!subjectId,
  });
  const comps: Comp[] = compsQ.data ?? [];
  const comp = comps.find((c) => c.id === compId) ?? comps[0] ?? null;

  const rosterQ = useQuery({
    queryKey: [`/institute/student-enrollments?division_id=${divisionId}`, token],
    queryFn: () => api(`/institute/student-enrollments?division_id=${divisionId}`, token ?? ""),
    enabled: !!token && !!divisionId,
  });
  const roster: any[] = rosterQ.data ?? [];

  const summaryQ = useQuery({
    queryKey: [`/marks/subject/${subjectId}/summary`, token],
    queryFn: () => api(`/marks/subject/${subjectId}/summary`, token ?? ""),
    enabled: !!token && !!subjectId,
  });
  const summaryStudents: StudentRow[] = summaryQ.data?.students ?? [];
  const weightTotal = comps.reduce((s, c) => s + (c.weight_pct || 0), 0);
  const publishedDivs: string[] = summaryQ.data?.published_divisions ?? [];
  const isPublished = !!divisionId && publishedDivs.includes(divisionId);
  const schemeLabel = summaryQ.data?.wing === "junior"
    ? "Junior class"
    : summaryQ.data?.wing ? `${String(summaryQ.data.wing).toUpperCase()} grade points` : null;
  const existingByUser: Record<string, number | null> = {};
  if (comp) {
    for (const s of summaryStudents) existingByUser[s.user_id] = s.marks[comp.id] ?? null;
  }

  function cellVal(uid: string): string {
    if (uid in cells) return cells[uid];
    const v = existingByUser[uid];
    return v === null || v === undefined ? "" : String(v);
  }

  async function addComponent(e: FormEvent) {
    e.preventDefault();
    if (!subjectId || !cname.trim()) return;
    setMsg("");
    try {
      await api("/marks/components", token, {
        method: "POST",
        body: JSON.stringify({
          subject_id: subjectId, name: cname.trim(),
          max_marks: parseFloat(cmax), weight_pct: parseFloat(cweight), component_type: ctype,
        }),
      });
      setCname("");
      qc.invalidateQueries({ queryKey: [`/marks/components?subject_id=${subjectId}`] });
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Failed");
    }
  }

  async function removeComponent(id: string) {
    setMsg("");
    try {
      await api(`/marks/components/${id}`, token, { method: "DELETE" });
      if (compId === id) setCompId("");
      qc.invalidateQueries({ queryKey: [`/marks/components?subject_id=${subjectId}`] });
      qc.invalidateQueries({ queryKey: [`/marks/subject/${subjectId}/summary`] });
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Failed");
    }
  }

  const changelogQ = useQuery({
    queryKey: [`/marks/changelog?subject_id=${subjectId}`, token],
    queryFn: () => api(`/marks/changelog?subject_id=${subjectId}&limit=20`, token ?? ""),
    enabled: !!token && !!subjectId,
  });
  const changelog: any[] = changelogQ.data?.entries ?? [];

  async function publishResults() {
    if (!subjectId || !divisionId) return;
    setConfirmOpen(true);
  }

  async function doPublish() {
    setConfirmOpen(false);
    setMsg("");
    try {
      await api("/marks/publish", token, {
        method: "POST",
        body: JSON.stringify({ subject_id: subjectId, division_id: divisionId }),
      });
      setMsg("Results published ✓");
      qc.invalidateQueries({ queryKey: [`/marks/subject/${subjectId}/summary`] });
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Publish failed");
    }
  }

  async function save() {
    if (!comp || !divisionId) return;
    const rows = roster
      .map((r: any) => ({ user_id: r.user_id, raw: cellVal(r.user_id).trim() }))
      .filter((x) => x.raw !== "")
      .map((x) => ({ user_id: x.user_id, marks_obtained: parseFloat(x.raw) }));
    if (rows.some((r) => Number.isNaN(r.marks_obtained))) {
      setMsg("Some cells are not valid numbers.");
      return;
    }
    if (rows.length === 0) {
      setMsg("Nothing to save — fill at least one cell.");
      return;
    }
    let reason: string | undefined;
    if (isPublished) {
      const r = window.prompt("This subject is published. Reason for editing marks:");
      if (!r?.trim()) {
        setMsg("A reason is required to edit published marks.");
        return;
      }
      reason = r.trim();
    }
    setSaving(true);
    setMsg("");
    try {
      const res = await api("/marks/entry", token, {
        method: "POST",
        body: JSON.stringify({ component_id: comp.id, rows, ...(reason ? { reason } : {}) }),
      });
      setCells({});
      setMsg(`Saved — ${res.created} created, ${res.updated} updated.`);
      qc.invalidateQueries({ queryKey: [`/marks/subject/${subjectId}/summary`] });
      qc.invalidateQueries({ queryKey: [`/marks/changelog?subject_id=${subjectId}`] });
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <ConfirmModal
        open={confirmOpen}
        title="Publish results?"
        message="Students in this division will be able to see these marks. Editing published marks afterwards requires a reason."
        confirmLabel="Publish results"
        onConfirm={doPublish}
        onCancel={() => setConfirmOpen(false)}
      />
      {/* Subject + division pickers */}
      <div className="bg-white border rounded-2xl p-4 shadow-xs flex gap-3 items-end flex-wrap">
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1">
          <span>Subject (your assignments)</span>
          <select value={subjectId} onChange={(e) => { setSubjectId(e.target.value); setCompId(""); setCells({}); }} className={selectCls}>
            <option value="">— pick —</option>
            {subjects.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1">
          <span>Division</span>
          <select value={divisionId} onChange={(e) => { setDivisionId(e.target.value); setCells({}); }} className={selectCls}>
            <option value="">— pick —</option>
            {divisions.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
      </div>

      {subjectId && (
        <>
          {/* Components setup */}
          <div className="bg-white border rounded-2xl p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="text-sm font-semibold text-gray-800">Mark components</h2>
              <div className="flex items-center gap-2 text-xs">
                <span
                  className="font-bold px-2.5 py-1 rounded-full border"
                  style={Math.abs(weightTotal - 100) > 0.01
                    ? { color: "var(--danger)", background: "color-mix(in srgb, var(--danger) 10%, transparent)", borderColor: "var(--border)" }
                    : { color: "var(--ok)", background: "color-mix(in srgb, var(--ok) 12%, transparent)", borderColor: "var(--border)" }}
                  aria-label={Math.abs(weightTotal - 100) > 0.01 ? "Weight total must be 100 percent" : "Weight total is 100 percent"}
                >
                  Total weight: {Math.round(weightTotal * 100) / 100}%
                </span>
                {summaryQ.data?.wing && <WingBadge wing={summaryQ.data.wing} />}
                {schemeLabel && <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold">{schemeLabel}</span>}
                {isPublished ? (
                  <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-800 border border-green-200 font-semibold">Published</span>
                ) : (
                  <button onClick={publishResults} disabled={!divisionId || Math.abs(weightTotal - 100) > 0.01} className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold disabled:opacity-40 disabled:cursor-not-allowed">
                    Publish results
                  </button>
                )}
              </div>
            </div>
            {!divisionId && <p className="text-[11px] text-gray-400">Pick a division to publish results for it.</p>}
            {comps.length > 0 && (
              <table className="w-full text-xs">
                <thead><tr className="text-left text-gray-400 border-b"><th className="pb-1">Name</th><th className="pb-1">Type</th><th className="pb-1">Max</th><th className="pb-1">Weight %</th><th className="pb-1 text-right">Actions</th></tr></thead>
                <tbody>
                  {comps.map((c) => (
                    <tr key={c.id} className="border-b last:border-0">
                      <td className="py-1.5 font-medium text-gray-900">{c.name}</td>
                      <td className="py-1.5 text-gray-500">{c.component_type}</td>
                      <td className="py-1.5">{c.max_marks}</td>
                      <td className="py-1.5">{c.weight_pct}</td>
                      <td className="py-1.5 text-right">
                        <button onClick={() => removeComponent(c.id)} className="px-2 py-1 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg text-xs font-medium border border-red-200">delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <form onSubmit={addComponent} className="flex gap-2 items-end flex-wrap">
              <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1"><span>Name</span><input value={cname} onChange={(e) => setCname(e.target.value)} placeholder="MST-1" className={inputCls} /></label>
              <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1"><span>Max</span><input value={cmax} onChange={(e) => setCmax(e.target.value)} type="number" min={1} step="any" className={`${inputCls} w-20`} /></label>
              <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1"><span>Weight %</span><input value={cweight} onChange={(e) => setCweight(e.target.value)} type="number" min={0} max={100} step="any" className={`${inputCls} w-20`} /></label>
              <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1"><span>Type</span>
                <select value={ctype} onChange={(e) => setCtype(e.target.value)} className={selectCls}>
                  {CTYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              <button className={btnCls}>Add</button>
            </form>
          </div>

          {/* Entry grid */}
          {comps.length > 0 && divisionId && comp && (
            <div className="bg-white border rounded-2xl p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h2 className="text-sm font-semibold text-gray-800">
                  Enter marks — {comp.name} <span className="font-normal text-gray-400">(max {comp.max_marks})</span>
                </h2>
                <select value={comp.id} onChange={(e) => { setCompId(e.target.value); setCells({}); }} className={selectCls}>
                  {comps.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              {roster.length === 0 ? (
                <p className="text-xs text-gray-400 py-4 text-center">No students enrolled in this division.</p>
              ) : (
                <>
                  <table className="w-full text-xs">
                    <thead><tr className="text-left text-gray-400 border-b"><th className="pb-1">Student</th><th className="pb-1">Marks ( / {comp.max_marks})</th><th className="pb-1 text-right">Subject %</th></tr></thead>
                    <tbody>
                      {roster.map((r: any) => {
                        const summ = summaryStudents.find((s) => s.user_id === r.user_id);
                        return (
                          <tr key={r.user_id} className="border-b last:border-0 hover:bg-gray-50/80">
                            <td className="py-1.5 font-medium text-gray-900">{r.student_name}
                              <span className="block text-[10px] font-normal text-gray-400">{r.roll_number ?? r.student_email}</span>
                            </td>
                            <td className="py-1.5">
                              <input
                                value={cellVal(r.user_id)}
                                onChange={(e) => setCells({ ...cells, [r.user_id]: e.target.value })}
                                placeholder="—"
                                inputMode="decimal"
                                className={`${inputCls} w-24 font-mono`}
                              />
                            </td>
                            <td className="py-1.5 text-right text-gray-500">{summ ? `${summ.pct}% (${summ.grade})` : "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <button onClick={save} disabled={saving} className={btnCls}>
                    {saving ? "Saving…" : "Save marks"}
                  </button>
                </>
              )}
            </div>
          )}

          {/* Audit trail */}
          <div className="bg-white border rounded-2xl p-4 shadow-xs space-y-2">
            <h2 className="text-sm font-semibold text-gray-800">Change history (audit trail)</h2>
            {changelog.length === 0 ? (
              <p className="text-xs text-gray-400">No mark changes recorded for this subject yet.</p>
            ) : (
              <div className="space-y-1.5">
                {changelog.map((c: any) => (
                  <div key={c.id} className="text-xs text-gray-600 gf-row" style={{ justifyContent: "space-between", background: "var(--bg)", borderRadius: "0.7rem", padding: "0.55rem 0.8rem" }}>
                    <span>
                      <span className="font-semibold text-gray-900">{c.student_name}</span>
                      {" · "}{c.component_name}
                      {" · "}
                      <span className={`font-bold px-1.5 py-0.5 rounded text-[10px] ${
                        c.action === "CREATE" ? "bg-green-100 text-green-700" :
                        c.action === "DELETE" ? "bg-red-100 text-red-700" :
                        "bg-blue-100 text-blue-700"
                      }`}>{c.action}</span>
                      {" "}{c.old_value ?? "—"} → <strong>{c.new_value ?? "—"}</strong>
                    </span>
                    <span className="text-gray-400" style={{ whiteSpace: "nowrap" }}>
                      {c.changed_by} · {c.at?.slice(0, 16).replace("T", " ") ?? ""}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
      {msg && <p className="text-xs text-gray-700 bg-gray-100 border rounded-xl px-3 py-2">{msg}</p>}
    </div>
  );
}
