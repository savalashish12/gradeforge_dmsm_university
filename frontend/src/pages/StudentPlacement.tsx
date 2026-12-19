import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { API_BASE, api } from "../lib/api";
import {
  ConfirmDialog, Countdown, EmptyState, FileDropzone, PageHeader, StatusPill, Stepper, Tabs, Tag,
} from "../components/ui";
import { Icon } from "../lib/icons";
import emptyDrives from "../assets/maroon/empty-drives.webp";
import emptyRequests from "../assets/maroon/empty-requests.webp";

const inputCls = "border rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 w-full";

export default function StudentPlacement({ token }: { token: string }) {
  const qc = useQueryClient();
  const [skills, setSkills] = useState<string | null>(null);
  const [linkedin, setLinkedin] = useState<string | null>(null);
  const [preferred, setPreferred] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("profile");
  const [skillDraft, setSkillDraft] = useState("");
  const [confirmDrive, setConfirmDrive] = useState<any | null>(null);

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

  const marksQ = useQuery({
    queryKey: ["/marks/mine", token],
    queryFn: () => api("/marks/mine", token ?? ""),
    enabled: !!token,
  });
  const isJunior = (marksQ.data as any)?.wing === "junior";

  const profile = profileQ.data;
  const drives: any[] = drivesQ.data ?? [];
  const apps: any[] = appsQ.data ?? [];
  const skillsValue: string = skills ?? profile?.skills ?? "";
  const skillTags: string[] = skillsValue.split(",").map((s: string) => s.trim()).filter(Boolean);
  function setSkillTags(tags: string[]) {
    setSkills(tags.join(", "));
  }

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
      <PageHeader title="Placement" subtitle="Training & Placement cell — complete your profile, apply to open drives." />
      {msg && <p className="text-xs text-gray-700 bg-gray-100 border rounded-xl px-3 py-2" role="status">{msg}</p>}
      <Tabs
        tabs={[
          { key: "profile", label: "Profile" },
          { key: "drives", label: "Open Drives" },
          { key: "applications", label: "My Applications" },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === "profile" && (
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
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] text-gray-500 font-medium">Skills</span>
            <div className="flex flex-wrap gap-1.5">
              {skillTags.map((t: string) => (
                <Tag key={t} onRemove={() => setSkillTags(skillTags.filter((x: string) => x !== t))}>{t}</Tag>
              ))}
            </div>
            <input
              aria-label="Add a skill (press Enter)"
              value={skillDraft}
              onChange={(e) => setSkillDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  const v = skillDraft.trim().replace(/,$/, "");
                  if (v && !skillTags.includes(v)) setSkillTags([...skillTags, v]);
                  setSkillDraft("");
                }
              }}
              placeholder="Type a skill + Enter"
              className={inputCls}
            />
          </div>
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
            <FileDropzone onFile={(f) => uploadResume(f)} accept=".pdf" maxMB={5} label="Upload resume (PDF)" />
          </div>
        </form>
        {profile?.resume_path && <p className="text-[11px] inline-flex items-center gap-1" style={{ color: "var(--ok)" }}><Icon name="ok" size={13} /> Resume on file</p>}
      </section>
      )}

      {tab === "drives" && (
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-gray-900">Open drives</h2>
        {isJunior ? (
          <EmptyState
            title="Placement drives are for UG/PG students"
            hint="Junior College students are not part of the placement cell yet. Explore Academics for your programme details."
            icon={<Icon name="placement" size={34} />}
          />
        ) : drives.length === 0 ? (
          <EmptyState title="No open drives right now" hint="Check back soon — new drives appear here as companies confirm." illustration={<img src={emptyDrives} alt="" width={600} height={450} loading="lazy" style={{ height: 110, width: "auto", maxWidth: "100%", objectFit: "contain" }} />} />
        ) : (
          drives.map((d: any) => (
            <div key={d.id} className="bg-white border rounded-2xl p-4 shadow-xs">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <div className="font-semibold text-gray-900">{d.title} <span className="text-gray-400 font-normal text-xs">· {d.company_name}</span></div>
                  <div className="text-[11px] text-gray-500 mt-0.5">
                    {d.job_role ?? "Role"} · {d.location ?? "—"}
                    {d.package_min_lpa != null && <> · {d.package_min_lpa}–{d.package_max_lpa} LPA</>}
                    {d.apply_deadline && (String(d.apply_deadline).includes("T")
                      ? <> · apply within <Countdown to={d.apply_deadline} /></>
                      : <> · apply by {d.apply_deadline}</>)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {d.eligible ? (
                    <StatusPill status="published" label="Eligible" />
                  ) : (
                    <StatusPill status="failed" label="Not eligible" />
                  )}
                  <button
                    type="button"
                    disabled={!d.eligible}
                    onClick={() => setConfirmDrive(d)}
                    className="gf-btn-primary text-xs disabled:opacity-40"
                    style={{ padding: ".45rem .8rem" }}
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
      )}

      {tab === "applications" && (
      <section className="bg-white border rounded-2xl p-4 shadow-xs">
        <h2 className="text-sm font-semibold text-gray-800 mb-3">My applications</h2>
        {apps.length === 0 ? (
          <EmptyState title="No applications yet" hint="When you apply to a drive it will appear here with its status timeline." illustration={<img src={emptyRequests} alt="" width={600} height={450} loading="lazy" style={{ height: 110, width: "auto", maxWidth: "100%", objectFit: "contain" }} />} />
        ) : (
          <ol className="space-y-4">
            {apps.map((a: any) => {
              const st = String(a.status ?? "");
              const stageIdx = ["applied", "shortlisted", "interviewed", "selected", "offer_accepted"].indexOf(st);
              return (
                <li key={a.id} className="border-b last:border-0 pb-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                    <span className="font-medium text-gray-900">{a.drive_title}</span>
                    <span className="flex items-center gap-2">
                      <span className="text-gray-400">{String(a.updated_at ?? a.created_at ?? "").slice(0, 10)}</span>
                      <StatusPill status={st === "rejected" ? "failed" : st === "selected" || st === "offer_accepted" ? "published" : "processing"} label={st.replace(/_/g, " ")} />
                    </span>
                  </div>
                  {st !== "rejected" && stageIdx >= 0 && (
                    <div className="mt-2.5">
                      <Stepper steps={["Applied", "Shortlisted", "Interviewed", "Selected"]} current={Math.min(stageIdx, 3)} />
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>
      )}

      <ConfirmDialog
        open={!!confirmDrive}
        title="Apply to this drive?"
        message={confirmDrive ? `${confirmDrive.title} · ${confirmDrive.company_name} — your profile and resume on file will be shared with the placement cell.` : ""}
        confirmLabel="Apply now"
        onCancel={() => setConfirmDrive(null)}
        onConfirm={() => {
          const id = confirmDrive?.id;
          setConfirmDrive(null);
          if (id) apply(id);
        }}
      />
    </div>
  );
}
