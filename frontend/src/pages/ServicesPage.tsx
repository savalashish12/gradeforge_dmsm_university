import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { API_BASE, api } from "../lib/api";
import { ConfirmDialog, Drawer, EmptyState, FileDropzone, Tabs } from "../components/ui";
import { Icon } from "../lib/icons";
import emptyRequests from "../assets/maroon/empty-requests.webp";

const inputCls = "border rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white w-full";
const btnCls = "px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50";

function slaChip(r: any) {
  if (!r.sla_due_at) return <span className="text-gray-300">—</span>;
  const due = new Date(r.sla_due_at).getTime();
  const ms = due - Date.now();
  if (r.overdue || ms < 0) return <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200">Overdue</span>;
  if (ms <= 24 * 3600 * 1000) return <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">Due soon</span>;
  return <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-800 border border-green-200">On track</span>;
}

function Stepper({ r }: { r: any }) {
  const steps = ["Submitted", "HOD review", "Admin review", "Issued"];
  let idx = 0;
  if (r.status === "in_review") idx = 2;
  else if (r.status === "issued" || r.status === "approved") idx = 3;
  else if (r.current_stage === "admin") idx = 2;
  const bad = r.status === "rejected" || r.status === "cancelled";
  return (
    <span className="flex items-center gap-1 flex-wrap">
      {steps.map((s, i) => (
        <span key={s} className="flex items-center gap-1">
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
            bad ? "bg-red-100 text-red-700 border-red-200"
            : i <= idx ? "bg-green-100 text-green-800 border-green-200" : "bg-gray-100 text-gray-500 border-gray-200"
          }`}>{s}</span>
          {i < steps.length - 1 && <span className="text-gray-300">→</span>}
        </span>
      ))}
      {bad && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200 capitalize">{r.status}</span>}
    </span>
  );
}

async function downloadPdf(token: string, requestId: string) {
  const res = await fetch(`${API_BASE}/services/requests/${requestId}/download`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url; a.download = `service-request-${requestId}.pdf`;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

function Timeline({ events }: { events: any[] }) {
  if (!events?.length) return <p className="text-[11px] text-gray-400">No activity yet.</p>;
  return (
    <ol className="space-y-1.5 text-xs">
      {events.map((e: any) => (
        <li key={e.id} className="flex gap-2">
          <span className="font-semibold text-gray-800 capitalize">{String(e.action).replace(/_/g, " ")}</span>
          <span className="text-gray-500">{e.actor_name ?? ""} · {String(e.created_at ?? "").slice(0, 16).replace("T", " ")}</span>
          {e.remark && <span className="text-gray-600">— {e.remark}</span>}
        </li>
      ))}
    </ol>
  );
}

function StudentServices({ token }: { token: string }) {
  const qc = useQueryClient();
  const [typeId, setTypeId] = useState("");
  const [purpose, setPurpose] = useState("");
  const [docType, setDocType] = useState("id_proof");
  const [msg, setMsg] = useState("");
  const [selected, setSelected] = useState<any>(null);
  const [tab, setTab] = useState("new");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<any | null>(null);

  const typesQ = useQuery({ queryKey: ["/services/types", token], queryFn: () => api("/services/types", token ?? ""), enabled: !!token });
  const reqsQ = useQuery({ queryKey: ["/services/requests", token], queryFn: () => api("/services/requests", token ?? ""), enabled: !!token });
  const docsQ = useQuery({ queryKey: ["/services/documents/mine", token], queryFn: () => api("/services/documents/mine", token ?? ""), enabled: !!token });
  const types: any[] = typesQ.data ?? [];
  const requests: any[] = reqsQ.data ?? [];
  const documents: any[] = docsQ.data ?? [];

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!typeId || !purpose.trim()) { setMsg("Pick a service and describe the purpose."); return; }
    try {
      await api("/services/requests", token, { method: "POST", body: JSON.stringify({ type_id: typeId, purpose: purpose.trim() }) });
      setPurpose("");
      setMsg("Request submitted ✓");
      qc.invalidateQueries({ queryKey: ["/services/requests"] });
    } catch (err) { setMsg(err instanceof Error ? err.message : "Submit failed"); }
  }

  async function cancel(id: string) {
    try {
      await api(`/services/requests/${id}/cancel`, token, { method: "POST" });
      qc.invalidateQueries({ queryKey: ["/services/requests"] });
    } catch (err) { setMsg(err instanceof Error ? err.message : "Cancel failed"); }
  }

  async function uploadDoc(file: File | null) {
    if (!file) return;
    const form = new FormData();
    form.append("doc_type", docType);
    form.append("file", file);
    try {
      const res = await fetch(`${API_BASE}/services/documents`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
      });
      if (!res.ok) throw new Error(`Upload failed (${res.status})`);
      setMsg("Document uploaded ✓");
      qc.invalidateQueries({ queryKey: ["/services/documents/mine"] });
    } catch (err) { setMsg(err instanceof Error ? err.message : "Upload failed"); }
  }

  async function openDetail(id: string) {
    try {
      const d = await api(`/services/requests/${id}`, token ?? "");
      setSelected(d);
      setDrawerOpen(true);
    } catch (err) { setMsg(err instanceof Error ? err.message : "Load failed"); }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Services</h1>
        <p className="text-xs text-gray-500 mt-1">Bonafide, NOC and certificates — tracked with HOD → admin approval.</p>
      </div>
      {msg && <p className="text-xs text-gray-700 bg-gray-100 border rounded-xl px-3 py-2" role="status">{msg}</p>}

      <Tabs
        tabs={[
          { key: "new", label: "New request" },
          { key: "requests", label: "My requests" },
          { key: "docs", label: "My documents" },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === "new" && (
      <>
      <section className="grid md:grid-cols-3 gap-3">
        {types.length === 0 ? <p className="text-xs text-gray-400">No services available right now.</p> : types.map((t: any) => (
          <button key={t.id} onClick={() => setTypeId(t.id)} className={`gf-card is-interactive text-left p-4 ${typeId === t.id ? "" : ""}`} style={typeId === t.id ? { borderColor: "var(--brand)", boxShadow: "var(--ring)" } : undefined}>
            <div className="font-semibold flex items-center gap-2" style={{ color: "var(--text)" }}><Icon name="services" size={16} /> {t.name}</div>
            <div className="text-[11px] mt-1" style={{ color: "var(--muted)" }}>{t.requires_hod ? "HOD → Admin approval" : "Admin approval"} · SLA {t.sla_days} day(s)</div>
          </button>
        ))}
      </section>

      <form onSubmit={submit} className="bg-white border rounded-2xl p-4 shadow-xs space-y-3">
        <h2 className="text-sm font-semibold text-gray-800">New request</h2>
        <textarea value={purpose} onChange={(e) => setPurpose(e.target.value)} rows={3} placeholder="Purpose (e.g. Bonafide certificate for internship application)" className={inputCls} />
        <button disabled={!typeId} className={`${btnCls} disabled:opacity-40`}>Submit request</button>
      </form>
      </>
      )}

      {tab === "requests" && (
      <section className="bg-white border rounded-2xl p-4 shadow-xs">
        <h2 className="text-sm font-semibold text-gray-800 mb-3">My requests</h2>
        {requests.length === 0 ? <EmptyState title="No requests yet" hint="Your submitted requests will appear here with their status." illustration={<img src={emptyRequests} alt="" width={600} height={450} loading="lazy" style={{ height: 110, width: "auto", maxWidth: "100%", objectFit: "contain" }} />} /> : (
          <div className="space-y-3">
            {requests.map((r: any) => (
              <div key={r.id} className="border rounded-xl p-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <button onClick={() => openDetail(r.id)} className="font-semibold text-sm text-gray-900 hover:text-blue-700 text-left">{r.type_name}</button>
                  <span className="flex items-center gap-2">{slaChip(r)}</span>
                </div>
                <div className="mt-2"><Stepper r={r} /></div>
                <p className="text-[11px] text-gray-500 mt-1">{r.purpose}</p>
                <div className="flex gap-2 mt-2">
                  {r.issued_document_id && (
                    <button onClick={() => downloadPdf(token, r.id).catch((e) => setMsg(e.message))} className="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-xs font-semibold">Download PDF</button>
                  )}
                  {r.status === "submitted" && (
                    <button onClick={() => setCancelTarget(r)} className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg text-xs font-medium border border-red-200">Cancel</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      )}

      <Drawer open={drawerOpen && !!selected} title={selected?.type_name ?? "Request detail"} onClose={() => setDrawerOpen(false)}>
        {selected && (
          <div className="space-y-4">
            <Stepper r={selected} />
            {selected.purpose && <p className="text-sm" style={{ color: "var(--muted)" }}>{selected.purpose}</p>}
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: "var(--muted)" }}>Timeline</h3>
              <Timeline events={selected.events ?? []} />
            </div>
            {selected.issued_document_id && (
              <button
                type="button"
                className="gf-btn-primary text-xs"
                onClick={() => downloadPdf(token, selected.id).catch((e) => setMsg(e.message))}
              >
                Download PDF
              </button>
            )}
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={!!cancelTarget}
        title="Cancel this request?"
        message={cancelTarget ? `“${cancelTarget.type_name}” will be cancelled and cannot be reopened.` : ""}
        confirmLabel="Cancel request"
        danger
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => {
          const id = cancelTarget?.id;
          setCancelTarget(null);
          if (id) cancel(id);
        }}
      />

      {tab === "docs" && (
      <section className="bg-white border rounded-2xl p-4 shadow-xs space-y-3">
        <h2 className="text-sm font-semibold text-gray-800">My documents</h2>
        <div className="flex gap-2 items-end flex-wrap">
          <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1 w-44"><span>Type</span>
            <select value={docType} onChange={(e) => setDocType(e.target.value)} className={inputCls}>
              <option value="id_proof">ID proof</option><option value="marksheet">Marksheet</option><option value="caste">Caste certificate</option><option value="other">Other</option>
            </select>
          </label>
          <FileDropzone onFile={(f) => uploadDoc(f)} accept=".pdf,.jpg,.jpeg,.png" maxMB={5} label="Upload PDF/JPG/PNG document" />
        </div>
        {documents.length === 0 ? <p className="text-xs text-gray-400">No documents uploaded yet.</p> : (
          <ul className="space-y-1.5 text-xs">
            {documents.map((d: any) => (
              <li key={d.id} className="flex items-center justify-between border-b last:border-0 py-1.5">
                <span className="font-medium text-gray-800">{String(d.doc_type).replace(/_/g, " ")}</span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  d.status === "verified" ? "bg-green-100 text-green-800 border-green-200"
                  : d.status === "rejected" ? "bg-red-100 text-red-700 border-red-200"
                  : "bg-amber-100 text-amber-800 border-amber-200"
                }`}>{d.status === "verified" ? "✓ verified" : d.status}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      )}
    </div>
  );
}

function Approvals({ token }: { token: string }) {
  const qc = useQueryClient();
  const [selected, setSelected] = useState<any>(null);
  const [remark, setRemark] = useState("");
  const [msg, setMsg] = useState("");

  const queueQ = useQuery({ queryKey: ["/services/queue", token], queryFn: () => api("/services/queue", token ?? ""), enabled: !!token });
  const docsQ = useQuery({ queryKey: ["/services/documents", token], queryFn: () => api("/services/documents", token ?? ""), enabled: !!token });
  const queue: any[] = queueQ.data ?? [];
  const documents: any[] = docsQ.data ?? [];

  async function openDetail(id: string) {
    try { setSelected(await api(`/services/requests/${id}`, token ?? "")); }
    catch (e) { setMsg(e instanceof Error ? e.message : "Load failed"); }
  }

  async function review(action: "approve" | "reject") {
    if (!selected) return;
    if (action === "reject" && !remark.trim()) { setMsg("A remark is required to reject."); return; }
    try {
      await api(`/services/requests/${selected.id}/review`, token, {
        method: "PATCH",
        body: JSON.stringify({ action, remark: remark.trim() || null }),
      });
      setSelected(null); setRemark(""); setMsg(`Request ${action === "approve" ? "approved" : "rejected"} ✓`);
      qc.invalidateQueries({ queryKey: ["/services/queue"] });
      qc.invalidateQueries({ queryKey: ["/services/requests"] });
    } catch (e) { setMsg(e instanceof Error ? e.message : "Review failed"); }
  }

  async function verifyDoc(id: string, action: "verify" | "reject") {
    let rmk: string | null = null;
    if (action === "reject") {
      rmk = window.prompt("Remark for rejection:");
      if (!rmk?.trim()) return;
    }
    try {
      await api(`/documents/${id}/verify`, token, { method: "PATCH", body: JSON.stringify({ action, remark: rmk }) });
      qc.invalidateQueries({ queryKey: ["/services/documents"] });
    } catch (e) { setMsg(e instanceof Error ? e.message : "Failed"); }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Approvals inbox</h1>
        <p className="text-xs text-gray-500 mt-1">Requests waiting at your stage. Green on track · amber due within a day · red overdue.</p>
      </div>
      {msg && <p className="text-xs text-gray-700 bg-gray-100 border rounded-xl px-3 py-2">{msg}</p>}

      <section className="bg-white border rounded-2xl overflow-hidden shadow-xs">
        {queueQ.isLoading ? <p className="text-xs text-gray-400 p-5">Loading queue…</p> : queue.length === 0 ? (
          <p className="text-xs text-gray-400 p-5">Nothing waiting for your review.</p>
        ) : (
          <table className="w-full text-xs">
            <thead><tr className="text-left text-gray-400 border-b bg-gray-50/50"><th className="p-3">Student</th><th className="p-3">Service</th><th className="p-3">Stage</th><th className="p-3">SLA</th><th className="p-3 text-right">Action</th></tr></thead>
            <tbody>
              {queue.map((r: any) => (
                <tr key={r.id} className="border-b last:border-0 hover:bg-gray-50/50">
                  <td className="p-3 font-medium">{r.student_name}<span className="block text-[10px] font-normal text-gray-400">{r.roll_number ?? r.student_email}</span></td>
                  <td className="p-3">{r.type_name}</td>
                  <td className="p-3 capitalize">{r.current_stage}</td>
                  <td className="p-3">{slaChip(r)}</td>
                  <td className="p-3 text-right"><button onClick={() => openDetail(r.id)} className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-[11px] font-semibold border border-blue-200">Review</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {selected && (
        <section className="bg-white border rounded-2xl p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-800">{selected.type_name} — {selected.student_name}</h2>
            {slaChip(selected)}
          </div>
          <p className="text-xs text-gray-600">{selected.purpose}</p>
          <Stepper r={selected} />
          <Timeline events={selected.events ?? []} />
          <div className="flex gap-2 items-end flex-wrap">
            <input value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="Remark (required to reject)" className={`${inputCls} flex-1`} />
            <button onClick={() => review("approve")} className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-xs font-semibold">Approve</button>
            <button onClick={() => review("reject")} className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-semibold">Reject</button>
            <button onClick={() => setSelected(null)} className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-medium border">Close</button>
          </div>
        </section>
      )}

      <section className="bg-white border rounded-2xl p-4 shadow-xs">
        <h2 className="text-sm font-semibold text-gray-800 mb-3">Document verification queue</h2>
        {documents.length === 0 ? <p className="text-xs text-gray-400">No student documents.</p> : (
          <ul className="space-y-1.5 text-xs">
            {documents.map((d: any) => (
              <li key={d.id} className="flex items-center justify-between border-b last:border-0 py-1.5 gap-2 flex-wrap">
                <span><span className="font-medium text-gray-800">{d.student_name}</span> · {String(d.doc_type).replace(/_/g, " ")} · <span className="capitalize">{d.status}</span></span>
                {d.status === "uploaded" && (
                  <span className="flex gap-1">
                    <button onClick={() => verifyDoc(d.id, "verify")} className="px-2 py-1 bg-green-50 hover:bg-green-100 text-green-700 rounded-lg text-[11px] font-semibold border border-green-200">Verify</button>
                    <button onClick={() => verifyDoc(d.id, "reject")} className="px-2 py-1 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg text-[11px] font-semibold border border-red-200">Reject</button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function AdminTypes({ token }: { token: string }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [sla, setSla] = useState("3");
  const [requiresHod, setRequiresHod] = useState(true);
  const [msg, setMsg] = useState("");
  const typesQ = useQuery({ queryKey: ["/services/types?admin", token], queryFn: () => api("/services/types", token ?? ""), enabled: !!token });
  const types: any[] = typesQ.data ?? [];

  async function create(e: FormEvent) {
    e.preventDefault();
    try {
      await api("/services/types", token, {
        method: "POST",
        body: JSON.stringify({ name: name.trim(), code: code.trim(), requires_hod: requiresHod, sla_days: parseInt(sla, 10) || 3 }),
      });
      setName(""); setCode("");
      qc.invalidateQueries({ queryKey: ["/services/types?admin"] });
    } catch (err) { setMsg(err instanceof Error ? err.message : "Create failed"); }
  }

  async function patch(t: any, body: any) {
    try {
      await api(`/services/types/${t.id}`, token, { method: "PATCH", body: JSON.stringify(body) });
      qc.invalidateQueries({ queryKey: ["/services/types?admin"] });
      qc.invalidateQueries({ queryKey: ["/services/types"] });
    } catch (err) { setMsg(err instanceof Error ? err.message : "Update failed"); }
  }

  return (
    <section className="bg-white border rounded-2xl p-4 shadow-xs space-y-3">
      <h2 className="text-sm font-semibold text-gray-800">Manage service types</h2>
      {msg && <p className="text-[11px] text-red-600">{msg}</p>}
      <form onSubmit={create} className="flex gap-2 items-end flex-wrap">
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1 w-44"><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1 w-36"><span>Code</span><input value={code} onChange={(e) => setCode(e.target.value)} className={inputCls} placeholder="bonafide" /></label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1 w-24"><span>SLA days</span><input value={sla} onChange={(e) => setSla(e.target.value)} type="number" min={1} className={inputCls} /></label>
        <label className="text-xs text-gray-600 flex items-center gap-2 pb-2 cursor-pointer"><input type="checkbox" checked={requiresHod} onChange={(e) => setRequiresHod(e.target.checked)} className="w-4 h-4 accent-blue-600" /> Requires HOD</label>
        <button className={btnCls}>Add type</button>
      </form>
      <table className="w-full text-xs">
        <thead><tr className="text-left text-gray-400 border-b"><th className="pb-1">Name</th><th className="pb-1">Code</th><th className="pb-1">SLA days</th><th className="pb-1">Requires HOD</th><th className="pb-1">Active</th></tr></thead>
        <tbody>
          {types.map((t: any) => (
            <AdminTypeRow key={t.id} t={t} onSave={(body: any) => patch(t, body)} />
          ))}
        </tbody>
      </table>
    </section>
  );
}

function AdminTypeRow({ t, onSave }: { t: any; onSave: (b: any) => void }) {
  const [sla, setSla] = useState(String(t.sla_days));
  return (
    <tr className="border-b last:border-0">
      <td className="py-1.5 font-medium">{t.name}</td>
      <td className="py-1.5 text-gray-500 font-mono">{t.code}</td>
      <td className="py-1.5">
        <span className="flex items-center gap-1">
          <input value={sla} onChange={(e) => setSla(e.target.value)} type="number" min={1} className="border rounded-lg px-2 py-1 w-16 text-xs" />
          <button onClick={() => onSave({ sla_days: parseInt(sla, 10) || t.sla_days })} className="px-2 py-1 bg-blue-50 text-blue-700 rounded-lg text-[11px] font-semibold border border-blue-200">Save</button>
        </span>
      </td>
      <td className="py-1.5"><input type="checkbox" checked={t.requires_hod} onChange={(e) => onSave({ requires_hod: e.target.checked })} className="w-4 h-4 accent-blue-600" /></td>
      <td className="py-1.5"><input type="checkbox" checked={t.active} onChange={(e) => onSave({ active: e.target.checked })} className="w-4 h-4 accent-blue-600" /></td>
    </tr>
  );
}

export default function ServicesPage({ token }: { token: string }) {
  const me = useQuery({ queryKey: ["me", token], queryFn: () => api("/auth/me", token ?? ""), enabled: !!token });
  const role: string = me.data?.role ?? "";
  if (!role) return <p className="text-xs text-gray-400 py-6 text-center">Loading services…</p>;
  if (role === "student") return <StudentServices token={token} />;
  if (role === "hod" || role === "admin") {
    return (
      <div className="space-y-5">
        <Approvals token={token} />
        {role === "admin" && <AdminTypes token={token} />}
      </div>
    );
  }
  return <p className="text-xs text-gray-400 py-6 text-center">Services are available to students, HODs and admins.</p>;
}
