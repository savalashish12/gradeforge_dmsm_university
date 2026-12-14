import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { API_BASE, api } from "../lib/api";

const inputCls = "border rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 w-full";

export default function StudentPlacement({ token }: { token: string }) {
  const qc = useQueryClient();
  const [skills, setSkills] = useState<string | null>(null);
  const [linkedin, setLinkedin] = useState<string | null>(null);
  const [preferred, setPreferred] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const profileQ = useQuery({
    queryKey: ["/placement/profile", token],
    queryFn: () => api("/placement/profile", token ?? ""),
    enabled: !!token,
  });
  const drivesQ = useQuery({
    queryKey: ["/placement/drives/open", token],
    queryFn: () => api("/placement/drives/open", token ?? ""),
    enabled: !!token,
  });
  const appsQ = useQuery({
    queryKey: ["/placement/my-applications", token],
    queryFn: () => api("/placement/my-applications", token ?? ""),
    enabled: !!token,
  });

  const profile = profileQ.data;
  const drives: any[] = drivesQ.data ?? [];
  const apps: any[] = appsQ.data ?? [];

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg("");
    try {
      await api("/placement/profile", token, {
        method: "PUT",
        body: JSON.stringify({
          skills: skills ?? profile?.skills ?? null,
          linkedin_url: linkedin ?? profile?.linkedin_url ?? null,
          preferred_roles: preferred ?? profile?.preferred_roles ?? null,
          status: status ?? (profile?.status === "placed" ? undefined : profile?.status) ?? "registered",
        }),
      });
      setMsg("Profile saved ✓");
      qc.invalidateQueries({ queryKey: ["/placement/profile"] });
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function uploadResume(file: File | null) {
    if (!file) return;
    setMsg("");
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`${API_BASE}/placement/profile/resume`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
      });
      if (!res.ok) throw new Error(`Upload failed (${res.status})`);
      setMsg("Resume uploaded ✓");
      qc.invalidateQueries({ queryKey: ["/placement/profile"] });
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Upload failed");
    }
  }

  async function apply(driveId: string) {
    setMsg("");
    try {
      await api(`/placement/drives/${driveId}/apply`, token, { method: "POST" });
      setMsg("Application submitted ✓");
      qc.invalidateQueries({ queryKey: ["/placement/my-applications"] });
      qc.invalidateQueries({ queryKey: ["/placement/profile"] });
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Apply failed");
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Placement</h1>
        <p className="text-xs text-gray-500 mt-1">Training & Placement cell — complete your profile, apply to open drives.</p>
      </div>
      {msg && <p className="text-xs text-gray-700 bg-gray-100 border rounded-xl px-3 py-2">{msg}</p>}

      <section className="bg-white border rounded-2xl p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-800">Placement profile</h2>
          {profile && (
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
              profile.status === "placed" ? "bg-green-100 text-green-800 border-green-200" : "bg-blue-100 text-blue-700 border-blue-200"
            }`}>
              {String(profile.status).replace(/_/g, " ")}
            </span>
          )}
        </div>
        <form onSubmit={saveProfile} className="grid md:grid-cols-2 gap-3">
          <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1">
            <span>Skills</span>
            <input defaultValue={profile?.skills ?? ""} onChange={(e) => setSkills(e.target.value)} placeholder="Python, SQL, React" className={inputCls} />
          </label>
          <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1">
            <span>LinkedIn URL</span>
            <input defaultValue={profile?.linkedin_url ?? ""} onChange={(e) => setLinkedin(e.target.value)} placeholder="https://linkedin.com/in/…" className={inputCls} />
          </label>
          <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1">
            <span>Preferred roles</span>
            <input defaultValue={profile?.preferred_roles ?? ""} onChange={(e) => setPreferred(e.target.value)} placeholder="Backend developer" className={inputCls} />
          </label>
          <label className="text-[11px] text-gray-500 font-medium flex flex-col gap-1">
            <span>Status</span>
            <select defaultValue={profile?.status ?? "registered"} onChange={(e) => setStatus(e.target.value)} className={`${inputCls} bg-white`}>
              <option value="registered">Registered</option>
              <option value="opted_out">Opted out</option>
              <option value="not_registered">Not registered</option>
            </select>
          </label>
          <div className="flex items-end gap-2">
            <button disabled={busy} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50">
              {busy ? "Saving…" : "Save profile"}
            </button>
            <label className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-medium border cursor-pointer">
              Upload resume (PDF)
              <input type="file" accept="application/pdf" className="hidden" onChange={(e) => uploadResume(e.target.files?.[0] ?? null)} />
            </label>
          </div>
        </form>
        {profile?.resume_path && <p className="text-[11px] text-gray-400">Resume on file ✓</p>}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-gray-900">Open drives</h2>
        {drives.length === 0 ? (
          <p className="text-xs text-gray-400 py-4 text-center bg-white border rounded-2xl">No open drives right now — check back soon.</p>
        ) : (
          drives.map((d: any) => (
            <div key={d.id} className="bg-white border rounded-2xl p-4 shadow-xs">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <div className="font-semibold text-gray-900">{d.title} <span className="text-gray-400 font-normal text-xs">· {d.company_name}</span></div>
                  <div className="text-[11px] text-gray-500 mt-0.5">
                    {d.job_role ?? "Role"} · {d.location ?? "—"}
                    {d.package_min_lpa != null && <> · {d.package_min_lpa}–{d.package_max_lpa} LPA</>}
                    {d.apply_deadline && <> · apply by {d.apply_deadline}</>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {d.eligible ? (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-800 border border-green-200">Eligible</span>
                  ) : (
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200">Not eligible</span>
                  )}
                  <button
                    disabled={!d.eligible}
                    onClick={() => apply(d.id)}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold disabled:opacity-40"
                  >
                    Apply
                  </button>
                </div>
              </div>
              {!d.eligible && (d.reasons ?? []).length > 0 && (
                <ul className="mt-2 text-[11px] text-red-600 list-disc pl-4 space-y-0.5">
                  {(d.reasons ?? []).map((r: string) => <li key={r}>{r}</li>)}
                </ul>
              )}
            </div>
          ))
        )}
      </section>

      <section className="bg-white border rounded-2xl p-4 shadow-xs">
        <h2 className="text-sm font-semibold text-gray-800 mb-3">My applications</h2>
        {apps.length === 0 ? (
          <p className="text-xs text-gray-400">No applications yet.</p>
        ) : (
          <ol className="space-y-2">
            {apps.map((a: any) => (
              <li key={a.id} className="flex items-center justify-between border-b last:border-0 pb-2 text-xs">
                <span className="font-medium text-gray-900">{a.drive_title}</span>
                <span className="flex items-center gap-2">
                  <span className="text-gray-400">{String(a.updated_at ?? a.created_at ?? "").slice(0, 10)}</span>
                  <span className="font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 border border-blue-200">{String(a.status).replace(/_/g, " ")}</span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
