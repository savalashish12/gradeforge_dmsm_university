import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useStore } from "../store";
import { OtpInput, PasswordMeter, Switch } from "../components/ui";
import ThemeToggle from "../components/ThemeToggle";
import LanguageSwitcher from "../components/LanguageSwitcher";

const inputCls =
  "w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition";

const TABS = ["Profile", "Security", "Notifications", "Danger"] as const;

export default function ProfilePage({ token }: { token: string }) {
  const logout = useStore((s) => s.logout);
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<(typeof TABS)[number]>("Profile");

  const me = useQuery({
    queryKey: ["me", token],
    queryFn: () => api("/auth/me", token ?? ""),
    enabled: !!token,
  });
  const prefs = useQuery({
    queryKey: ["prefs", token],
    queryFn: () => api("/account/preferences", token ?? ""),
    enabled: !!token && tab === "Notifications",
  });

  // ---- Profile tab state
  const [name, setName] = useState<string | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarData, setAvatarData] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  // ---- Security tab state
  const [cur, setCur] = useState("");
  const [nw, setNw] = useState("");
  const [nw2, setNw2] = useState("");
  const [secMsg, setSecMsg] = useState("");
  const [secErr, setSecErr] = useState("");
  const [twofaSecret, setTwofaSecret] = useState<string | null>(null);
  const [twofaUri, setTwofaUri] = useState<string | null>(null);
  const [twofaCode, setTwofaCode] = useState("");
  const [disPw, setDisPw] = useState("");

  // ---- Notifications tab state
  const [draft, setDraft] = useState<Record<string, boolean> | null>(null);

  // ---- Danger tab state
  const [confirmText, setConfirmText] = useState("");

  const displayName = name ?? me.data?.name ?? "";
  const avatar = avatarPreview ?? me.data?.avatar_url ?? null;

  function pickAvatar(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setErr("Avatar must be an image file (PNG/JPEG).");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setErr("Avatar must be under 2MB.");
      return;
    }
    setErr("");
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      setAvatarPreview(url);
      setAvatarData(url);
    };
    reader.readAsDataURL(file);
  }

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErr("");
    setMsg("");
    try {
      await api("/auth/me", token, {
        method: "PATCH",
        body: JSON.stringify({ name: displayName, ...(avatarData ? { avatar_url: avatarData } : {}) }),
      });
      setAvatarData(null);
      queryClient.invalidateQueries({ queryKey: ["me", token] });
      setMsg("Profile saved ✓");
    } catch {
      setErr("Couldn't save. Check the API and try again.");
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setSecErr("");
    setSecMsg("");
    if (nw.length < 8 || !/[A-Za-z]/.test(nw) || !/\d/.test(nw)) return setSecErr("New password must be at least 8 characters and include letters and numbers.");
    if (nw !== nw2) return setSecErr("New passwords do not match.");
    try {
      await api("/auth/change-password", token, {
        method: "POST",
        body: JSON.stringify({ current_password: cur, new_password: nw }),
      });
      setCur("");
      setNw("");
      setNw2("");
      setSecMsg("Password changed ✓");
    } catch (e2) {
      setSecErr(e2 instanceof Error && e2.message.startsWith("401") ? "Current password is incorrect." : "Password change failed.");
    }
  }

  async function setup2fa() {
    setSecErr("");
    try {
      const res = await api("/auth/2fa/setup", token, { method: "POST" });
      setTwofaSecret(res.secret);
      setTwofaUri(res.otpauth_uri);
    } catch {
      setSecErr("2FA setup failed.");
    }
  }

  async function verify2fa() {
    setSecErr("");
    try {
      await api("/auth/2fa/verify", token, { method: "POST", body: JSON.stringify({ code: twofaCode }) });
      setTwofaSecret(null);
      setTwofaUri(null);
      setTwofaCode("");
      queryClient.invalidateQueries({ queryKey: ["me", token] });
      setSecMsg("Two-factor authentication enabled ✓");
    } catch {
      setSecErr("Invalid code — check your authenticator app time sync.");
    }
  }

  async function disable2fa() {
    setSecErr("");
    try {
      await api("/auth/2fa/disable", token, { method: "POST", body: JSON.stringify({ password: disPw }) });
      setDisPw("");
      queryClient.invalidateQueries({ queryKey: ["me", token] });
      setSecMsg("Two-factor authentication disabled.");
    } catch {
      setSecErr("Password is incorrect.");
    }
  }

  async function savePrefs() {
    if (!draft) return;
    try {
      await api("/account/preferences", token, { method: "PUT", body: JSON.stringify(draft) });
      queryClient.invalidateQueries({ queryKey: ["prefs", token] });
      setMsg("Notification preferences saved ✓");
    } catch {
      setErr("Couldn't save preferences.");
    }
  }

  async function deleteAccount() {
    if (confirmText !== "DELETE") return;
    try {
      await api("/auth/me", token, { method: "DELETE" });
      logout();
    } catch {
      setErr("Account deletion failed.");
    }
  }

  const current = { ...(prefs.data ?? {}), ...(draft ?? {}) } as Record<string, boolean>;
  const PREF_ROWS = [
    { k: "inapp_enabled", t: "In-app notifications", s: "Bell + notification tab inside your dashboard." },
    { k: "email_enabled", t: "Email notifications", s: "Mirror alerts to your inbox (requires verified email)." },
    { k: "eval_published", t: "Evaluation published", s: "When your score + feedback go live." },
    { k: "marks_entered", t: "Marks entered", s: "When a teacher records marks for you." },
    { k: "assignment_created", t: "New assignments", s: "When an assignment is posted for your courses." },
  ];

  return (
    <div>
      <h1 className="text-xl font-bold text-gray-900">Profile & Settings</h1>
      <div className="gf-row mt-3" style={{ gap: "0.4rem", background: "var(--brand-50)", borderRadius: "0.8rem", padding: 4 }}>
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => { setTab(t); setMsg(""); setErr(""); setSecMsg(""); setSecErr(""); }}
            className="text-sm"
            style={{
              flex: 1,
              padding: "0.5rem",
              borderRadius: "0.6rem",
              background: tab === t ? "#fff" : "transparent",
              color: t === "Danger" ? "#dc2626" : tab === t ? "#0f172a" : "#64748b",
              fontWeight: tab === t ? 600 : 400,
              boxShadow: tab === t ? "0 1px 4px rgba(15,23,42,0.12)" : "none",
            }}
          >
            {t === "Notifications" ? "Preferences" : t}
          </button>
        ))}
      </div>

      {tab === "Profile" && (
        <form onSubmit={saveProfile} className="bg-white border rounded-2xl p-5 mt-4" style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
          <div className="gf-row" style={{ gap: "1rem", alignItems: "center" }}>
            <div style={{ width: 72, height: 72, borderRadius: "50%", background: "#e3e7ff", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.5rem", fontWeight: 800, color: "#1d4ed8", flexShrink: 0 }}>
              {avatar ? <img src={avatar} alt="Avatar" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : (displayName || "G")[0]?.toUpperCase()}
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-700 block mb-1">Avatar (PNG/JPEG, ≤2MB)</label>
              <input type="file" accept="image/*" onChange={(e) => pickAvatar(e.target.files?.[0])} className="text-xs text-gray-500" />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-700 block mb-1">Display name</label>
            <input className={inputCls} value={displayName} onChange={(e) => setName(e.target.value)} maxLength={200} />
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-700 block mb-1">Email (read-only)</label>
            <input className={inputCls} value={me.data?.email ?? ""} disabled style={{ opacity: 0.6 }} />
          </div>
          <div className="text-xs text-gray-500">
            Role: <strong>{me.data?.role}</strong> · Email: <strong>{me.data?.email_verified ? "verified ✓" : "unverified"}</strong> · Onboarded: <strong>{me.data?.onboarded_at ? "yes" : "not yet"}</strong>
          </div>
          {err && <p className="text-xs text-red-600" style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "0.8rem", padding: "0.65rem 0.85rem" }}>{err}</p>}
          {msg && <p className="text-xs font-semibold" style={{ color: "#15803d" }}>{msg}</p>}
          <button type="submit" disabled={saving} className="gf-btn-primary" style={{ opacity: saving ? 0.6 : 1 }}>
            {saving ? "Saving…" : "Save profile"}
          </button>
        </form>
      )}

      {tab === "Security" && (
        <div className="mt-4" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <form onSubmit={changePassword} className="bg-white border rounded-2xl p-5" style={{ display: "flex", flexDirection: "column", gap: "0.7rem" }}>
            <h2 className="text-sm font-bold">Change password</h2>
            <input className={inputCls} type="password" placeholder="Current password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} />
            <input className={inputCls} type="password" placeholder="New password (8+ chars, letters + numbers)" autoComplete="new-password" value={nw} onChange={(e) => setNw(e.target.value)} />
            <PasswordMeter password={nw} />
            <input className={inputCls} type="password" placeholder="Confirm new password" autoComplete="new-password" value={nw2} onChange={(e) => setNw2(e.target.value)} />
            <button type="submit" className="gf-btn-primary">Update password</button>
          </form>

          <div className="bg-white border rounded-2xl p-5" style={{ display: "flex", flexDirection: "column", gap: "0.7rem" }}>
            <h2 className="text-sm font-bold">Two-factor authentication (TOTP)</h2>
            <p className="text-xs text-gray-500">
              Status: <strong style={{ color: me.data?.totp_enabled ? "#15803d" : "#6b7280" }}>
                {me.data?.totp_enabled ? "Enabled ✓" : "Disabled"}
              </strong>
              {" "}— after enabling, login asks for a 6-digit code from your authenticator app.
            </p>
            {!me.data?.totp_enabled && !twofaSecret && (
              <button onClick={setup2fa} className="gf-btn-ghost" style={{ alignSelf: "flex-start" }}>Set up 2FA →</button>
            )}
            {twofaSecret && (
              <div className="text-xs" style={{ background: "var(--bg)", borderRadius: "0.8rem", padding: "0.9rem 1rem", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                <p className="text-gray-600">1. Add this secret to your authenticator app (Google/Microsoft Authenticator, 1Password…):</p>
                <code style={{ fontFamily: "monospace", background: "var(--surface)", border: "1px solid #e5e7eb", borderRadius: "0.5rem", padding: "0.5rem 0.7rem", wordBreak: "break-all" }}>{twofaSecret}</code>
                <p className="text-gray-400" style={{ wordBreak: "break-all" }}>URI: {twofaUri}</p>
                <p className="text-gray-600">2. Enter the current 6-digit code:</p>
                <div className="gf-row" style={{ gap: "0.5rem", alignItems: "flex-start" }}>
                  <OtpInput value={twofaCode} onChange={setTwofaCode} label="Two-factor code" />
                  <button onClick={verify2fa} className="gf-btn-primary">Verify & enable</button>
                </div>
              </div>
            )}
            {me.data?.totp_enabled && (
              <div className="gf-row" style={{ gap: "0.5rem" }}>
                <input className={inputCls} type="password" placeholder="Confirm with password" autoComplete="current-password" value={disPw} onChange={(e) => setDisPw(e.target.value)} style={{ maxWidth: 240 }} />
                <button onClick={disable2fa} className="gf-btn-ghost">Disable 2FA</button>
              </div>
            )}
          </div>

          {secErr && <p className="text-xs text-red-600" style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "0.8rem", padding: "0.65rem 0.85rem" }}>{secErr}</p>}
          {secMsg && <p className="text-xs font-semibold" style={{ color: "#15803d" }}>{secMsg}</p>}
        </div>
      )}

      {tab === "Notifications" && (
        <div className="bg-white border rounded-2xl p-5 mt-4" style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
          <div className="flex flex-wrap items-center gap-4 pb-3 border-b" style={{ borderColor: "#e5e7eb" }}>
            <span className="text-xs font-semibold text-gray-500">Language</span>
            <LanguageSwitcher />
            <span className="text-xs font-semibold text-gray-500 ml-2">Theme</span>
            <ThemeToggle />
          </div>
          <h2 className="text-sm font-bold mt-2">Notification preferences</h2>
          {prefs.isLoading && <p className="text-sm text-gray-400">Loading preferences…</p>}
          {PREF_ROWS.map((r) => (
            <div key={r.k} className="gf-row" style={{ gap: "0.75rem", background: "var(--bg)", borderRadius: "0.8rem", padding: "0.8rem 1rem", justifyContent: "space-between" }}>
              <span>
                <span className="text-xs text-gray-500">{r.s}</span>
              </span>
              <Switch label={r.t} checked={current[r.k] ?? true} onChange={(v) => setDraft({ ...current, [r.k]: v })} />
            </div>
          ))}
          {err && <p className="text-xs text-red-600" style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "0.8rem", padding: "0.65rem 0.85rem" }}>{err}</p>}
          {msg && <p className="text-xs font-semibold" style={{ color: "#15803d" }}>{msg}</p>}
          <button onClick={savePrefs} disabled={!draft} className="gf-btn-primary" style={{ opacity: draft ? 1 : 0.6 }}>
            Save preferences
          </button>
        </div>
      )}

      {tab === "Danger" && (
        <div className="bg-white border rounded-2xl p-5 mt-4" style={{ borderColor: "#fecaca", display: "flex", flexDirection: "column", gap: "0.7rem" }}>
          <h2 className="text-sm font-bold" style={{ color: "#dc2626" }}>Delete account</h2>
          <p className="text-xs text-gray-500" style={{ lineHeight: 1.6 }}>
            This deactivates your account immediately: login stops working and sessions are invalidated.
            Your academic records stay in your institution's audit trail (soft delete).
          </p>
          <label className="block text-xs text-gray-700 font-medium" htmlFor="gf-delete-confirm">
            Type <strong>DELETE</strong> to confirm
            <input
              id="gf-delete-confirm"
              className={inputCls}
              style={{ marginTop: "0.4rem", maxWidth: 260 }}
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="DELETE"
              autoComplete="off"
              aria-invalid={Boolean(confirmText && confirmText !== "DELETE")}
            />
          </label>
          {err && <p className="text-xs text-red-600" style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "0.8rem", padding: "0.65rem 0.85rem" }}>{err}</p>}
          <button
            onClick={deleteAccount}
            disabled={confirmText !== "DELETE"}
            className="text-sm font-semibold disabled:opacity-50"
            style={{ background: confirmText === "DELETE" ? "#dc2626" : "#f3f4f6", color: confirmText === "DELETE" ? "#fff" : "#9ca3af", borderRadius: "0.8rem", padding: "0.7rem 1rem" }}
          >
            Delete my account
          </button>
        </div>
      )}
    </div>
  );
}
