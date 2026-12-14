import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { API_BASE, api } from "../lib/api";

const inputCls = "border rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white w-full";
const btnCls = "px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50";
const STATUSES = ["open", "assigned", "in_progress", "waiting", "resolved", "closed", "reopened"];
const PRIORITIES = ["low", "normal", "high", "urgent"];
const STAFF = ["admin", "hod", "instructor", "tp_officer"];

function statusCls(s: string) {
  if (s === "resolved" || s === "closed") return "bg-green-100 text-green-800 border-green-200";
  if (s === "reopened") return "bg-red-100 text-red-700 border-red-200";
  if (s === "waiting") return "bg-amber-100 text-amber-800 border-amber-200";
  return "bg-blue-100 text-blue-700 border-blue-200";
}

function priorityCls(p: string) {
  if (p === "urgent") return "bg-red-100 text-red-700 border-red-200";
  if (p === "high") return "bg-amber-100 text-amber-800 border-amber-200";
  return "bg-gray-100 text-gray-600 border-gray-200";
}

function slaChip(t: any) {
  if (!t.sla_due_at) return <span className="text-gray-300">—</span>;
  if (t.sla_breached) return <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200">SLA breached</span>;
  const ms = new Date(t.sla_due_at).getTime() - Date.now();
  if (ms <= 24 * 3600 * 1000 && !["resolved", "closed"].includes(t.status)) {
    return <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">Due soon</span>;
  }
  return <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-800 border border-green-200">On track</span>;
}

export default function HelpdeskPage({ token }: { token: string }) {
  const qc = useQueryClient();
  const [view, setView] = useState<"mine" | "queue">("mine");
  const [fStatus, setFStatus] = useState("");
  const [fCategory, setFCategory] = useState("");
  const [fPriority, setFPriority] = useState("");
  const [fAssignee, setFAssignee] = useState("");
  const [fBreach, setFBreach] = useState(false);
  const [catId, setCatId] = useState("");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("normal");
  const [selectedId, setSelectedId] = useState("");
  const [reply, setReply] = useState("");
  const [internal, setInternal] = useState(false);
  const [newStatus, setNewStatus] = useState("in_progress");
  const [newAssignee, setNewAssignee] = useState("");
  const [msg, setMsg] = useState("");

  const me = useQuery({ queryKey: ["me", token], queryFn: () => api("/auth/me", token ?? ""), enabled: !!token });
  const role: string = me.data?.role ?? "";
  const isStaff = STAFF.includes(role);
  const myId: string = me.data?.id ?? "";

  const catsQ = useQuery({ queryKey: ["/helpdesk/categories", token], queryFn: () => api("/helpdesk/categories", token ?? ""), enabled: !!token });
  const categories: any[] = catsQ.data ?? [];

  const staffQ = useQuery({
    queryKey: ["/helpdesk/staff-users", token],
    queryFn: () => api("/helpdesk/staff-users", token ?? ""),
    enabled: !!token && isStaff,
  });
  const staffUsers: any[] = staffQ.data ?? [];

  const statsQ = useQuery({
    queryKey: ["/helpdesk/stats", token],
    queryFn: () => api("/helpdesk/stats", token ?? ""),
    enabled: !!token && isStaff,
  });
  const stats: any = statsQ.data;

  const params = new URLSearchParams();
  if (view === "mine") params.set("mine", "true");
  if (fStatus) params.set("status", fStatus);
  if (fCategory) params.set("category_id", fCategory);
  if (fPriority) params.set("priority", fPriority);
  if (fAssignee) params.set("assignee_id", fAssignee);
  if (fBreach) params.set("breach", "true");
  params.set("limit", "200");

  const listQ = useQuery({
    queryKey: [`/helpdesk/tickets?${params.toString()}`, token],
    queryFn: () => api(`/helpdesk/tickets?${params.toString()}`, token ?? ""),
    enabled: !!token,
  });
  const tickets: any[] = listQ.data ?? [];

  const detailQ = useQuery({
    queryKey: [`/helpdesk/tickets/${selectedId}`, token],
    queryFn: () => api(`/helpdesk/tickets/${selectedId}`, token ?? ""),
    enabled: !!token && !!selectedId,
  });
  const ticket: any = detailQ.data;

  function refresh() {
    qc.invalidateQueries({ queryKey: ["/helpdesk/tickets"] });
    qc.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("/helpdesk/") });
  }

  async function raise(e: FormEvent) {
    e.preventDefault();
    if (!catId || !subject.trim() || !description.trim()) { setMsg("Pick a category and describe your issue."); return; }
    try {
      const res = await api("/helpdesk/tickets", token, {
        method: "POST",
        body: JSON.stringify({ category_id: catId, subject: subject.trim(), description: description.trim(), priority }),
      });
      setSubject(""); setDescription("");
      setMsg(`Ticket raised ✓ (status: ${res.status})`);
      setSelectedId(res.id);
      refresh();
    } catch (err) { setMsg(err instanceof Error ? err.message : "Could not raise ticket"); }
  }

  async function comment() {
    if (!selectedId || !reply.trim()) return;
    try {
      await api(`/helpdesk/tickets/${selectedId}/comments`, token, {
        method: "POST",
        body: JSON.stringify({ body: reply.trim(), is_internal: internal }),
      });
      setReply(""); setInternal(false);
      refresh();
    } catch (err) { setMsg(err instanceof Error ? err.message : "Reply failed"); }
  }

  async function staffUpdate() {
    if (!selectedId) return;
    try {
      const body: any = { status: newStatus };
      if (newAssignee) body.assignee_id = newAssignee;
      await api(`/helpdesk/tickets/${selectedId}`, token, { method: "PATCH", body: JSON.stringify(body) });
      setMsg("Ticket updated ✓");
      refresh();
    } catch (err) { setMsg(err instanceof Error ? err.message : "Update failed"); }
  }

  async function reopen() {
    if (!selectedId) return;
    try {
      await api(`/helpdesk/tickets/${selectedId}/reopen`, token, { method: "POST" });
      refresh();
    } catch (err) { setMsg(err instanceof Error ? err.message : "Reopen failed"); }
  }

  async function rate(n: number) {
    if (!selectedId) return;
    try {
      await api(`/helpdesk/tickets/${selectedId}/rate`, token, { method: "POST", body: JSON.stringify({ rating: n }) });
      refresh();
    } catch (err) { setMsg(err instanceof Error ? err.message : "Rating failed"); }
  }

  async function attach(file: File | null) {
    if (!file || !selectedId) return;
    const form = new FormData();
    form.append("file", file);
    try {
      const res = await fetch(`${API_BASE}/helpdesk/tickets/${selectedId}/attachment`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
      });
      if (!res.ok) throw new Error(`Upload failed (${res.status})`);
      setMsg("Attachment added ✓");
      refresh();
    } catch (err) { setMsg(err instanceof Error ? err.message : "Upload failed"); }
  }

  const selCls = "border rounded-lg px-3 py-2 text-xs bg-white";

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Helpdesk</h1>
        <p className="text-xs text-gray-500 mt-1">
          Need help? Raise a ticket below — or write to <span className="font-semibold">helpdesk@dmsm.edu</span>. Tickets are routed by category to HOD / admin / T&P.
        </p>
      </div>
      {msg && <p className="text-xs text-gray-700 bg-gray-100 border rounded-xl px-3 py-2">{msg}</p>}

      {isStaff && stats && (
        <section className="space-y-3">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {([
              ["Open tickets", stats.open_total],
              ["SLA breaches", stats.sla_breaches],
              ["Avg first response (h)", stats.avg_first_response_hours],
              ["Avg resolution (h)", stats.avg_resolution_hours],
            ] as const).map(([l, v]) => (
              <div key={l} className="bg-white border rounded-2xl p-4 shadow-xs">
                <div className="text-[11px] text-gray-400">{l}</div>
                <div className="text-xl font-bold text-gray-900">{v}</div>
              </div>
            ))}
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {([
              ["Open by category", stats.open_by_category ?? {}],
              ["Tickets by status", stats.by_status ?? {}],
            ] as const).map(([title, obj]) => (
              <div key={title} className="bg-white border rounded-2xl p-4 shadow-xs">
                <h3 className="text-sm font-semibold text-gray-800 mb-2">{title}</h3>
                {Object.keys(obj).length === 0 ? <p className="text-xs text-gray-400">No data yet.</p> : (
                  <div className="h-44">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={Object.entries(obj).map(([name, count]) => ({ name, count }))}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" fontSize={10} interval={0} angle={-18} textAnchor="end" height={44} />
                        <YAxis fontSize={11} allowDecimals={false} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#2563eb" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <form onSubmit={raise} className="bg-white border rounded-2xl p-4 shadow-xs space-y-3">
        <h2 className="text-sm font-semibold text-gray-800">Raise a ticket</h2>
        <div className="grid md:grid-cols-3 gap-3">
          <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1"><span>Category</span>
            <select value={catId} onChange={(e) => setCatId(e.target.value)} className={inputCls}>
              <option value="">— pick —</option>
              {categories.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1"><span>Priority</span>
            <select value={priority} onChange={(e) => setPriority(e.target.value)} className={inputCls}>
              {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
          <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1"><span>Subject</span>
            <input value={subject} onChange={(e) => setSubject(e.target.value)} className={inputCls} placeholder="e.g. Marks doubt in Physics" />
          </label>
        </div>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="Describe the issue…" className={inputCls} />
        <button className={btnCls}>Raise ticket</button>
      </form>

      <div className="flex items-center gap-2 flex-wrap">
        <button onClick={() => setView("mine")} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${view === "mine" ? "bg-blue-600 text-white border-blue-600" : "bg-white text-gray-600"}`}>My tickets</button>
        {isStaff && (
          <button onClick={() => setView("queue")} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${view === "queue" ? "bg-blue-600 text-white border-blue-600" : "bg-white text-gray-600"}`}>Staff queue</button>
        )}
        {view === "queue" && (
          <>
            <select value={fStatus} onChange={(e) => setFStatus(e.target.value)} className={selCls}><option value="">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
            <select value={fCategory} onChange={(e) => setFCategory(e.target.value)} className={selCls}><option value="">All categories</option>{categories.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <select value={fPriority} onChange={(e) => setFPriority(e.target.value)} className={selCls}><option value="">All priorities</option>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select>
            <select value={fAssignee} onChange={(e) => setFAssignee(e.target.value)} className={selCls}><option value="">All assignees</option>{staffUsers.map((u: any) => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}</select>
            <label className="text-xs text-gray-600 flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={fBreach} onChange={(e) => setFBreach(e.target.checked)} className="w-4 h-4 accent-red-600" /> SLA breached only</label>
          </>
        )}
      </div>

      <div className="grid lg:grid-cols-5 gap-4 items-start">
        <section className="lg:col-span-2 bg-white border rounded-2xl overflow-hidden shadow-xs">
          {listQ.isLoading ? <p className="text-xs text-gray-400 p-5">Loading tickets…</p> : tickets.length === 0 ? (
            <p className="text-xs text-gray-400 p-5">No tickets here yet.</p>
          ) : (
            <ul className="divide-y">
              {tickets.map((t: any) => (
                <li key={t.id}>
                  <button onClick={() => setSelectedId(t.id)} className={`w-full text-left p-3 hover:bg-gray-50 ${t.id === selectedId ? "bg-blue-50" : ""}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-xs text-gray-900 truncate">{t.subject}</span>
                      {slaChip(t)}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${priorityCls(t.priority)}`}>{t.priority}</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusCls(t.status)}`}>{String(t.status).replace(/_/g, " ")}</span>
                      <span className="text-[10px] text-gray-400">{t.category_name} · {t.assignee_name ?? "unassigned"}</span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="lg:col-span-3 bg-white border rounded-2xl p-4 shadow-xs space-y-3">
          {!ticket ? (
            <p className="text-xs text-gray-400 py-6 text-center">Pick a ticket to see the thread.</p>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div>
                  <h2 className="font-semibold text-gray-900">{ticket.subject}</h2>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    {ticket.category_name} · {ticket.requester_name} · assignee: {ticket.assignee_name ?? "unassigned"} · SLA due {ticket.sla_due_at ? String(ticket.sla_due_at).slice(0, 16).replace("T", " ") : "—"}
                  </p>
                </div>
                <span className="flex items-center gap-1.5">{slaChip(ticket)}<span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusCls(ticket.status)}`}>{String(ticket.status).replace(/_/g, " ")}</span></span>
              </div>
              <p className="text-xs text-gray-700 bg-gray-50 rounded-xl p-3">{ticket.description}</p>
              {ticket.has_attachment && <p className="text-[11px] text-gray-500">Attachment on file ✓</p>}

              <div className="space-y-2">
                {(ticket.comments ?? []).map((c: any) => (
                  <div key={c.id} className={`rounded-xl p-3 text-xs ${c.is_internal ? "bg-amber-50 border border-amber-200" : "bg-gray-50"}`}>
                    <div className="flex justify-between text-[11px] text-gray-500 mb-0.5">
                      <span className="font-semibold text-gray-800">{c.author_name ?? ""}
                        {c.is_internal && <span className="ml-1 text-amber-700 font-bold">· internal note</span>}
                      </span>
                      <span>{String(c.created_at ?? "").slice(0, 16).replace("T", " ")}</span>
                    </div>
                    <p className="text-gray-700">{c.body}</p>
                  </div>
                ))}
              </div>

              <div className="flex gap-2 items-end">
                <input value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply…" className={inputCls} onKeyDown={(e) => { if (e.key === "Enter") comment(); }} />
                {isStaff && (
                  <label className="text-xs text-gray-600 flex items-center gap-1.5 shrink-0 cursor-pointer pb-2">
                    <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} className="w-4 h-4 accent-amber-600" /> Internal
                  </label>
                )}
                <button onClick={comment} className={btnCls}>Reply</button>
              </div>

              <div className="flex items-center gap-2 flex-wrap border-t pt-3">
                <label className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-medium border cursor-pointer">
                  Attach file
                  <input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/png,image/jpeg" className="hidden" onChange={(e) => attach(e.target.files?.[0] ?? null)} />
                </label>
                {ticket.requester_id === myId && ["resolved", "closed"].includes(ticket.status) && (
                  <>
                    <span className="text-xs text-gray-500">Rate:</span>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} onClick={() => rate(n)} className={`w-7 h-7 rounded-full text-xs font-bold border ${ticket.rating === n ? "bg-amber-400 text-white border-amber-400" : "bg-white text-gray-600"}`}>{n}</button>
                    ))}
                    <button onClick={reopen} className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg text-xs font-medium border border-red-200 ml-auto">Reopen</button>
                  </>
                )}
              </div>

              {isStaff && (
                <div className="flex items-end gap-2 flex-wrap border-t pt-3">
                  <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1 w-40"><span>Status</span>
                    <select value={newStatus} onChange={(e) => setNewStatus(e.target.value)} className={inputCls}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
                  </label>
                  <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1 w-52"><span>Assign to</span>
                    <select value={newAssignee} onChange={(e) => setNewAssignee(e.target.value)} className={inputCls}>
                      <option value="">— keep current —</option>
                      {staffUsers.map((u: any) => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
                    </select>
                  </label>
                  <button onClick={staffUpdate} className={btnCls}>Update ticket</button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
