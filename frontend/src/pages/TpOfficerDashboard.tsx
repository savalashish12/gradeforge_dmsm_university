import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient, useQueries } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useStore } from "../store";
import { API_BASE, api } from "../lib/api";
import DashShell from "../components/DashShell";
import HelpdeskPage from "./HelpdeskPage";
import { useUrlTab } from "../lib/useUrlTab";
import { DataTable } from "../components/ui";

const inputCls = "border rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white w-full";
const btnCls = "px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50";

async function downloadBlob(token: string, path: string, filename: string) {
  const res = await fetch(`${API_BASE}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

function Companies({ token }: { token: string }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [sector, setSector] = useState("");
  const [website, setWebsite] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [msg, setMsg] = useState("");
  const q = useQuery({ queryKey: ["/placement/companies", token], queryFn: () => api("/placement/companies", token ?? ""), enabled: !!token });
  const companies: any[] = q.data ?? [];

  async function create(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await api("/placement/companies", token, {
        method: "POST",
        body: JSON.stringify({ name: name.trim(), sector: sector || null, website: website || null, contact_email: contactEmail || null }),
      });
      setName(""); setSector(""); setWebsite(""); setContactEmail("");
      qc.invalidateQueries({ queryKey: ["/placement/companies"] });
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Create failed");
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-gray-900">Companies</h1>
      <form onSubmit={create} className="bg-white border rounded-2xl p-4 shadow-xs flex gap-3 items-end flex-wrap">
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1 w-44"><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} placeholder="TCS" /></label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1 w-36"><span>Sector</span><input value={sector} onChange={(e) => setSector(e.target.value)} className={inputCls} /></label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1 w-44"><span>Website</span><input value={website} onChange={(e) => setWebsite(e.target.value)} className={inputCls} /></label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1 w-44"><span>Contact email</span><input value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} className={inputCls} /></label>
        <button className={btnCls}>Add company</button>
        {msg && <p className="text-[11px] text-red-600 w-full">{msg}</p>}
      </form>
      <div className="bg-white border border-indigo-100 rounded-2xl p-3 shadow-xs">
        <DataTable
          columns={[
            { key: "name", label: "Name", render: (c: any) => <span className="font-medium text-gray-900">{c.name}</span> },
            { key: "sector", label: "Sector", render: (c: any) => <span className="text-gray-500 capitalize">{c.sector ?? "—"}</span> },
            { key: "website", label: "Website", render: (c: any) => <span className="text-gray-500">{c.website ?? "—"}</span> },
            { key: "contact_email", label: "Contact", render: (c: any) => <span className="text-gray-500">{c.contact_email ?? "—"}</span> },
          ]}
          rows={companies as any}
          searchKey="name"
          emptyTitle="No companies yet."
        />
      </div>
    </div>
  );
}

function DriveDetail({ token, drive }: { token: string; drive: any }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<"eligible" | "applied" | "shortlisted">("eligible");
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [bulkStatus, setBulkStatus] = useState("shortlisted");
  const [msg, setMsg] = useState("");

  const eligibleQ = useQuery({ queryKey: [`/placement/drives/${drive.id}/eligible`, token], queryFn: () => api(`/placement/drives/${drive.id}/eligible`, token ?? ""), enabled: !!token });
  const appsQ = useQuery({ queryKey: [`/placement/drives/${drive.id}/applications`, token], queryFn: () => api(`/placement/drives/${drive.id}/applications`, token ?? ""), enabled: !!token });
  const apps: any[] = appsQ.data ?? [];

  function toggle(id: string) {
    setChecked((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  }

  async function bulk() {
    if (checked.size === 0) return;
    try {
      await api(`/placement/drives/${drive.id}/applications/bulk`, token, {
        method: "POST",
        body: JSON.stringify({ application_ids: [...checked], status: bulkStatus }),
      });
      setChecked(new Set());
      setMsg(`Updated ${checked.size} application(s) ✓`);
      qc.invalidateQueries({ queryKey: [`/placement/drives/${drive.id}/applications`] });
    } catch (e) { setMsg(e instanceof Error ? e.message : "Bulk update failed"); }
  }

  async function recordPlacement(appId: string) {
    const pkg = window.prompt("Package (LPA):");
    if (!pkg) return;
    try {
      await api(`/placement/applications/${appId}/placement`, token, {
        method: "POST",
        body: JSON.stringify({ package_lpa: parseFloat(pkg), joined: true }),
      });
      setMsg("Placement recorded ✓");
      qc.invalidateQueries({ queryKey: [`/placement/drives/${drive.id}/applications`] });
      qc.invalidateQueries({ queryKey: ["/placement/stats"] });
    } catch (e) { setMsg(e instanceof Error ? e.message : "Failed"); }
  }

  const rows = tab === "eligible" ? null : apps.filter((a: any) => tab === "applied" ? true : a.status === "shortlisted");

  return (
    <div className="bg-white border rounded-2xl p-4 shadow-xs space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h3 className="font-semibold text-gray-900">{drive.title} <span className="text-gray-400 font-normal text-xs">· {drive.company_name} · {drive.status}</span></h3>
        <div className="flex gap-1">
          {(["eligible", "applied", "shortlisted"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${tab === t ? "bg-blue-600 text-white border-blue-600" : "bg-white text-gray-600"}`}>{t}</button>
          ))}
        </div>
      </div>
      {msg && <p className="text-[11px] text-gray-600 bg-gray-100 border rounded-xl px-3 py-2">{msg}</p>}

      {tab === "eligible" ? (
        <div className="grid md:grid-cols-2 gap-3 text-xs">
          <div>
            <h4 className="font-semibold text-green-700 mb-1">Eligible ({(eligibleQ.data?.eligible ?? []).length})</h4>
            {(eligibleQ.data?.eligible ?? []).map((s: any) => (
              <div key={s.student_id} className="flex justify-between border-b py-1"><span>{s.student_name}</span><span className="text-gray-400">CGPA {s.cgpa ?? "—"}</span></div>
            ))}
          </div>
          <div>
            <h4 className="font-semibold text-red-600 mb-1">Not eligible ({(eligibleQ.data?.ineligible ?? []).length})</h4>
            {(eligibleQ.data?.ineligible ?? []).map((s: any) => (
              <div key={s.student_id} className="border-b py-1"><span className="font-medium">{s.student_name}</span> <span className="text-red-500">— {(s.reasons ?? []).join("; ")}</span></div>
            ))}
          </div>
        </div>
      ) : (
        <>
          <table className="w-full text-xs">
            <thead><tr className="text-left text-gray-400 border-b"><th className="pb-1"></th><th className="pb-1">Student</th><th className="pb-1">Status</th><th className="pb-1 text-right">Action</th></tr></thead>
            <tbody>
              {(rows ?? []).map((a: any) => (
                <tr key={a.id} className="border-b last:border-0">
                  <td className="py-1.5"><input type="checkbox" checked={checked.has(a.id)} onChange={() => toggle(a.id)} /></td>
                  <td className="py-1.5 font-medium">{a.student_name} <span className="text-gray-400 font-normal">{a.roll_number ?? ""}</span></td>
                  <td className="py-1.5">{String(a.status).replace(/_/g, " ")}</td>
                  <td className="py-1.5 text-right">
                    <button onClick={() => recordPlacement(a.id)} className="px-2 py-1 bg-green-50 hover:bg-green-100 text-green-700 rounded-lg text-[11px] font-semibold border border-green-200">Record placement</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {(rows ?? []).length === 0 && <p className="text-[11px] text-gray-400">No applications in this view.</p>}
          <div className="flex items-center gap-2 flex-wrap">
            <select value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)} className="border rounded-lg px-2 py-1.5 text-xs bg-white">
              {["shortlisted", "rejected", "interviewed", "selected", "offer_accepted"].map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
            </select>
            <button onClick={bulk} disabled={checked.size === 0} className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold disabled:opacity-40">
              Update selected ({checked.size})
            </button>
            <button onClick={() => downloadBlob(token, `/placement/drives/${drive.id}/applications/export?status=shortlisted&format=csv`, "shortlist.csv")} className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-medium border">Export CSV</button>
            <button onClick={() => downloadBlob(token, `/placement/drives/${drive.id}/applications/export?status=shortlisted&format=xlsx`, "shortlist.xlsx")} className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-medium border">Export XLSX</button>
          </div>
        </>
      )}
    </div>
  );
}

function Drives({ token }: { token: string }) {
  const qc = useQueryClient();
  const [companyId, setCompanyId] = useState("");
  const [title, setTitle] = useState("");
  const [jobRole, setJobRole] = useState("");
  const [pkgMin, setPkgMin] = useState("");
  const [pkgMax, setPkgMax] = useState("");
  const [deadline, setDeadline] = useState("");
  const [minCgpa, setMinCgpa] = useState("");
  const [maxBacklogs, setMaxBacklogs] = useState("");
  const [minAtt, setMinAtt] = useState("");
  const [batchYear, setBatchYear] = useState("");
  const [wings, setWings] = useState<Set<string>>(new Set(["ug", "pg"]));
  const [status, setStatus] = useState("draft");
  const [selectedId, setSelectedId] = useState("");
  const [msg, setMsg] = useState("");

  const companiesQ = useQuery({ queryKey: ["/placement/companies", token], queryFn: () => api("/placement/companies", token ?? ""), enabled: !!token });
  const drivesQ = useQuery({ queryKey: ["/placement/drives", token], queryFn: () => api("/placement/drives", token ?? ""), enabled: !!token });
  const companies: any[] = companiesQ.data ?? [];
  const drives: any[] = drivesQ.data ?? [];
  const selected = drives.find((d: any) => d.id === selectedId) ?? null;

  const num = (v: string) => (v.trim() === "" ? null : parseFloat(v));

  async function create(e: FormEvent) {
    e.preventDefault();
    if (!companyId || !title.trim()) { setMsg("Pick a company and title."); return; }
    const criteria: any = {};
    if (wings.size) criteria.allowed_wings = [...wings];
    if (num(minCgpa) != null) criteria.min_cgpa = num(minCgpa);
    if (num(maxBacklogs) != null) criteria.max_backlogs = parseInt(maxBacklogs, 10);
    if (num(minAtt) != null) criteria.min_attendance_pct = num(minAtt);
    if (num(batchYear) != null) criteria.batch_year = parseInt(batchYear, 10);
    try {
      await api("/placement/drives", token, {
        method: "POST",
        body: JSON.stringify({
          company_id: companyId, title: title.trim(), job_role: jobRole || null,
          package_min_lpa: num(pkgMin), package_max_lpa: num(pkgMax),
          apply_deadline: deadline || null, status, criteria,
        }),
      });
      setTitle("");
      qc.invalidateQueries({ queryKey: ["/placement/drives"] });
    } catch (err) { setMsg(err instanceof Error ? err.message : "Create failed"); }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-gray-900">Drives</h1>
      <form onSubmit={create} className="bg-white border rounded-2xl p-4 shadow-xs grid md:grid-cols-3 gap-3">
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1"><span>Company</span>
          <select value={companyId} onChange={(e) => setCompanyId(e.target.value)} className={inputCls}><option value="">— pick —</option>{companies.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1"><span>Title</span><input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} placeholder="TCS SDE Drive" /></label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1"><span>Job role</span><input value={jobRole} onChange={(e) => setJobRole(e.target.value)} className={inputCls} /></label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1"><span>Package min (LPA)</span><input value={pkgMin} onChange={(e) => setPkgMin(e.target.value)} type="number" step="any" className={inputCls} /></label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1"><span>Package max (LPA)</span><input value={pkgMax} onChange={(e) => setPkgMax(e.target.value)} type="number" step="any" className={inputCls} /></label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1"><span>Apply deadline</span><input value={deadline} onChange={(e) => setDeadline(e.target.value)} type="date" className={inputCls} /></label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1"><span>Min CGPA</span><input value={minCgpa} onChange={(e) => setMinCgpa(e.target.value)} type="number" step="any" className={inputCls} /></label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1"><span>Max backlogs</span><input value={maxBacklogs} onChange={(e) => setMaxBacklogs(e.target.value)} type="number" className={inputCls} /></label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1"><span>Min attendance %</span><input value={minAtt} onChange={(e) => setMinAtt(e.target.value)} type="number" step="any" className={inputCls} /></label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1"><span>Batch year</span><input value={batchYear} onChange={(e) => setBatchYear(e.target.value)} type="number" className={inputCls} /></label>
        <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1"><span>Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>{["draft", "open", "closed", "completed"].map((s) => <option key={s}>{s}</option>)}</select></label>
        <div className="text-[11px] text-gray-500 font-medium flex flex-col gap-1"><span>Allowed wings</span>
          <span className="flex gap-3 py-1.5">
            {["ug", "pg", "junior"].map((w) => (
              <label key={w} className="flex items-center gap-1 cursor-pointer text-xs text-gray-700">
                <input type="checkbox" checked={wings.has(w)} onChange={(e) => { const n = new Set(wings); if (e.target.checked) n.add(w); else n.delete(w); setWings(n); }} />{w.toUpperCase()}
              </label>
            ))}
          </span>
        </div>
        <div className="md:col-span-3 flex items-center gap-2">
          <button className={btnCls}>Create drive</button>
          {msg && <p className="text-[11px] text-red-600">{msg}</p>}
        </div>
      </form>

      <div className="space-y-2">
        {drives.length === 0 ? <p className="text-xs text-gray-400 py-4 text-center bg-white border rounded-2xl">No drives yet.</p> : drives.map((d: any) => (
          <button key={d.id} onClick={() => setSelectedId(d.id === selectedId ? "" : d.id)} className={`w-full text-left bg-white border rounded-2xl p-4 shadow-xs ${d.id === selectedId ? "border-blue-400" : ""}`}>
            <span className="font-semibold text-gray-900">{d.title}</span>
            <span className="text-gray-400 text-xs"> · {d.company_name} · {d.status}</span>
            <span className="block text-[11px] text-gray-500 mt-0.5">{d.job_role ?? ""}{d.apply_deadline ? ` · apply by ${d.apply_deadline}` : ""}</span>
          </button>
        ))}
      </div>
      {selected && <DriveDetail token={token} drive={selected} />}
    </div>
  );
}

function Overview({ token, goDrives }: { token: string; goDrives: () => void }) {
  const statsQ = useQuery({ queryKey: ["/placement/stats", token], queryFn: () => api("/placement/stats", token ?? ""), enabled: !!token });
  const drivesQ = useQuery({ queryKey: ["/placement/drives", token], queryFn: () => api("/placement/drives", token ?? ""), enabled: !!token });
  const drives: any[] = drivesQ.data ?? [];
  const appQueries = useQueries({
    queries: drives.map((d: any) => ({
      queryKey: [`/placement/drives/${d.id}/applications`, token],
      queryFn: () => api(`/placement/drives/${d.id}/applications`, token ?? ""),
      enabled: !!token,
    })),
  });
  const toReview = appQueries.reduce((n: number, q: any) => n + ((q.data ?? []) as any[]).filter((a) => a.status === "applied").length, 0);
  const st: any = statsQ.data;
  const upcoming = drives.filter((d: any) => d.status === "open");

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-gray-900">Training & Placement Overview</h1>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          ["Placed %", st ? `${st.placed_percent}%` : "…"],
          ["Avg package (LPA)", st ? st.average_package_lpa : "…"],
          ["Highest package (LPA)", st ? st.highest_package_lpa : "…"],
          ["Applications to review", appQueries.length ? toReview : "…"],
        ].map(([l, v]) => (
          <div key={l} className="bg-white border rounded-2xl p-4 shadow-xs">
            <div className="text-[11px] text-gray-400">{l}</div>
            <div className="text-xl font-bold text-gray-900">{v}</div>
          </div>
        ))}
      </div>
      <section className="bg-white border rounded-2xl p-4 shadow-xs">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold text-gray-800">Upcoming open drives</h2>
          <button onClick={goDrives} className="text-[11px] text-blue-600 font-semibold hover:underline">Open drives →</button>
        </div>
        {upcoming.length === 0 ? <p className="text-xs text-gray-400">No open drives.</p> : upcoming.map((d: any) => (
          <div key={d.id} className="flex justify-between border-b last:border-0 py-1.5 text-xs">
            <span className="font-medium">{d.title} <span className="text-gray-400 font-normal">· {d.company_name}</span></span>
            <span className="text-gray-500">{d.apply_deadline ? `apply by ${d.apply_deadline}` : ""}</span>
          </div>
        ))}
      </section>
    </div>
  );
}

function Placements({ token }: { token: string }) {
  const statsQ = useQuery({ queryKey: ["/placement/stats", token], queryFn: () => api("/placement/stats", token ?? ""), enabled: !!token });
  const st: any = statsQ.data;
  const companyData = Object.entries(st?.company_wise ?? {}).map(([name, count]) => ({ name, count }));
  const programmeData = Object.entries(st?.programme_wise ?? {}).map(([name, count]) => ({ name, count }));
  const chart = (title: string, data: any[]) => (
    <div className="bg-white border rounded-2xl p-4 shadow-xs">
      <h3 className="text-sm font-semibold text-gray-800 mb-2">{title}</h3>
      {data.length === 0 ? <p className="text-xs text-gray-400">No placements yet.</p> : (
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" fontSize={11} />
              <YAxis fontSize={11} allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="count" fill="#2563eb" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-gray-900">Placements & Stats</h1>
      <div className="grid md:grid-cols-2 gap-4">
        {chart("Placements by company", companyData)}
        {chart("Placements by programme", programmeData)}
      </div>
      <p className="text-xs text-gray-500">
        Total placements: {st?.total_placements ?? "…"} · Average package: {st?.average_package_lpa ?? "…"} LPA · Highest: {st?.highest_package_lpa ?? "…"} LPA
      </p>
    </div>
  );
}

export default function TpOfficerDashboard() {
  const { token } = useStore();
  const [tab, setTab] = useUrlTab<string>("/tp-officer", "overview", ["overview", "companies", "drives", "placements", "helpdesk"]);
  const t = token ?? "";
  return (
    <DashShell
      roleLabel="Training & Placement"
      nav={[
        { key: "overview", label: "Dashboard", group: "Main" },
        { key: "companies", label: "Companies", group: "Main" },
        { key: "drives", label: "Drives", group: "Main" },
        { key: "placements", label: "Placements & Stats", group: "Main" },
        { key: "helpdesk", label: "Helpdesk", group: "Support" },
      ]}
      active={tab}
      onNav={setTab}
      footer="GradeForge v0.1.0 · Training & Placement"
    >
      {tab === "overview" && <Overview token={t} goDrives={() => setTab("drives")} />}
      {tab === "companies" && <Companies token={t} />}
      {tab === "drives" && <Drives token={t} />}
      {tab === "placements" && <Placements token={t} />}
      {tab === "helpdesk" && <HelpdeskPage token={t} />}
    </DashShell>
  );
}
