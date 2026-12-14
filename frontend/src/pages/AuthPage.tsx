import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useStore } from "../store";
import RegisterDonePage from "./RegisterDonePage";
import { LogoLockup } from "../components/Logo";
import signinBranding from "../assets/signin-branding.png";
import registerPipeline from "../assets/register-pipeline.png";

// P0: one login form for every role; backend returns role and the app redirects.
const LOGIN_META = {
  idLabel: "Institutional Email",
  idHint: "e.g. student.ug1@dmsm.edu",
  idPlaceholder: "you@dmsm.edu",
};

const HIGHLIGHTS = [
  ["✓", "Rubric-based scoring with reasons on every mark"],
  ["✓", "Short-lived attendance keys with visible countdowns"],
  ["✓", "Role dashboards scoped to your institution"],
];

const inputCls =
  "w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition";

export default function AuthPage({
  mode,
  onMode,
  onHome,
  onForgot,
}: {
  mode: "login" | "register";
  onMode: (m: "login" | "register") => void;
  onHome: () => void;
  onForgot: () => void;
}) {
  const login = useStore((s) => s.login);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [need2fa, setNeed2fa] = useState(false);
  const [totp, setTotp] = useState("");

  const health = useQuery({ queryKey: ["health"], queryFn: () => api("/health") });
  const meta = LOGIN_META;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!email.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    if (!password) {
      setError("Enter your password.");
      return;
    }
    if (need2fa && totp.trim().length !== 6) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const data = await api("/auth/login", undefined, {
        method: "POST",
        body: JSON.stringify({ email, password, ...(need2fa ? { totp_code: totp.trim() } : {}) }),
      });
      if (data.requires_2fa) {
        setNeed2fa(true);
        setError("");
        return;
      }
      login(data.access_token, email);
    } catch (err) {
      const msg = err instanceof Error ? err.message.replace(/^\d+\s*/, "") : "";
      const hint = msg || "Login failed - check email/password and that the API runs on :8000.";
      setError(need2fa ? "Invalid code - check your authenticator app and try again." : hint);
    } finally {
      setBusy(false);
    }
  }

  // Registration view lands in the next step; keep the tab working.
  if (mode === "register") {
    return <RegisterView onMode={onMode} onHome={onHome} />;
  }

  return (
    <div className="min-h-screen" style={{ display: "flex", flexDirection: "column", background: "#faf8ff", paddingBlock: "2rem" }}>
      <div style={{ width: "100%", maxWidth: 1180, marginInline: "auto", paddingInline: "clamp(1rem, 4vw, 2rem)", display: "flex", flexDirection: "column", alignItems: "center" }}>
        <button onClick={onHome} aria-label="Back to home" style={{ marginBottom: "1.5rem" }}>
          <LogoLockup size={34} />
        </button>

        <main className="gf-card" style={{ width: "100%", padding: "1.5rem", boxShadow: "0 20px 50px rgba(15,23,42,0.08)" }}>
          <div className="gf-split" style={{ gap: "1.5rem", alignItems: "stretch" }}>
            {/* Left: branding panel */}
            <div
              style={{
                flex: "5",
                borderRadius: "1rem",
                background: "linear-gradient(160deg, #0058bd 0%, #1470e8 55%, #4259ab 100%)",
                color: "#fff",
                padding: "1.75rem",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: "1.5rem",
                position: "relative",
                overflow: "hidden",
              }}
            >
              <div>
                <div className="gf-row" style={{ justifyContent: "space-between" }}>
                  <span
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ background: "rgba(255,255,255,0.15)", borderRadius: 999, padding: "0.3rem 0.8rem", display: "inline-flex", alignItems: "center", gap: "0.4rem" }}
                  >
                    <span style={{ color: "#6ffbbe" }}>✓</span> Institutional Gateway
                  </span>
                  <span className="text-[11px]" style={{ color: "rgba(255,255,255,0.7)" }}>v0.1.0</span>
                </div>
                <p className="text-[11px] font-semibold uppercase tracking-wider mt-5" style={{ color: "#adc6ff" }}>
                  Academic Credentialing Engine
                </p>
                <h2 className="font-bold tracking-tight mt-1" style={{ fontSize: "1.5rem", lineHeight: 1.2 }}>
                  GradeForge Sign In
                </h2>
                <p className="text-sm mt-1" style={{ color: "rgba(255,255,255,0.8)", lineHeight: 1.6 }}>
                  Dual-pass AI grading, tamper-evident marks, and daily attendance — one login for every role.
                </p>
                <div className="gf-row mt-4" style={{ gap: "0.6rem", alignItems: "stretch" }}>
                  <div style={{ flex: 1, background: "rgba(255,255,255,0.12)", borderRadius: "0.7rem", padding: "0.7rem 0.9rem" }}>
                    <div className="text-xl font-bold">2×</div>
                    <div className="text-[11px]" style={{ color: "rgba(255,255,255,0.75)" }}>AI runs per document</div>
                  </div>
                  <div style={{ flex: 1, background: "rgba(255,255,255,0.12)", borderRadius: "0.7rem", padding: "0.7rem 0.9rem" }}>
                    <div className="text-xl font-bold">Δ&gt;8</div>
                    <div className="text-[11px]" style={{ color: "rgba(255,255,255,0.75)" }}>Auto-routed to review</div>
                  </div>
                </div>
                <ul className="mt-4" style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                  {HIGHLIGHTS.map(([mark, text]) => (
                    <li key={text} className="text-sm gf-row" style={{ gap: "0.6rem", background: "rgba(0,0,0,0.12)", borderRadius: "0.6rem", padding: "0.55rem 0.75rem", color: "rgba(255,255,255,0.92)" }}>
                      <span className="text-xs font-bold" style={{ color: "#6ffbbe" }}>{mark}</span> {text}
                    </li>
                  ))}
                </ul>
                <img src={signinBranding} alt="Institutional security gateway illustration" width={480} height={360} loading="lazy" style={{ width: "100%", aspectRatio: "4/3", objectFit: "contain", background: "rgba(255,255,255,0.1)", borderRadius: "0.8rem", marginTop: "1rem", display: "block" }} />
              </div>
              <div style={{ background: "rgba(0,0,0,0.2)", borderRadius: "0.8rem", padding: "1rem" }}>
                <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "#adc6ff" }}>What happens next</p>
                <p className="text-sm mt-1" style={{ color: "rgba(255,255,255,0.9)", lineHeight: 1.6 }}>
                  You land on your role dashboard — student, instructor, HOD, or admin — scoped to your institution.
                </p>
              </div>
            </div>

            {/* Right: form */}
            <div style={{ flex: "7", display: "flex", flexDirection: "column", padding: "0.5rem" }}>
              <div className="gf-row" style={{ justifyContent: "space-between" }}>
                <span className="text-[11px] font-semibold uppercase tracking-widest text-blue-700">Sign-in Gateway</span>
                <span className="text-[11px] font-medium" style={{ color: health.data ? "#15803d" : "#6b7280" }}>
                  <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: "50%", background: health.data ? "#16a34a" : "#9ca3af", marginRight: 6 }} />
                  API {health.data ? "Operational" : "…"}
                </span>
              </div>
              <h1 className="text-xl font-bold tracking-tight mt-2">Sign In to GradeForge</h1>
              <p className="text-sm text-gray-500 mt-1">Enter your authorized academic credentials.</p>

              <form onSubmit={submit} className="mt-4" style={{ display: "flex", flexDirection: "column", gap: "0.8rem" }}>
                <div>
                  <div className="gf-row" style={{ justifyContent: "space-between", marginBottom: "0.3rem" }}>
                    <label htmlFor="identifier" className="text-xs font-semibold text-gray-700">{meta.idLabel}</label>
                    <span className="text-[11px] text-gray-400">{meta.idHint}</span>
                  </div>
                  <input
                    id="identifier"
                    className={inputCls}
                    placeholder={meta.idPlaceholder}
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div>
                  <div className="gf-row" style={{ justifyContent: "space-between", marginBottom: "0.3rem" }}>
                    <label htmlFor="password" className="text-xs font-semibold text-gray-700">Password</label>
                    <button type="button" onClick={() => setShowPw(!showPw)} className="text-[11px] font-medium text-blue-600 hover:underline">
                      {showPw ? "Hide" : "Show"}
                    </button>
                  </div>
                  <input
                    id="password"
                    className={inputCls}
                    placeholder="••••••••••••"
                    type={showPw ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
                {need2fa && (
                  <div>
                    <label htmlFor="totp" className="text-xs font-semibold text-gray-700 block mb-1">
                      Two-factor code <span className="font-normal text-gray-400">(authenticator app)</span>
                    </label>
                    <input
                      id="totp"
                      className={inputCls}
                      placeholder="123456"
                      inputMode="numeric"
                      maxLength={6}
                      autoComplete="one-time-code"
                      value={totp}
                      onChange={(e) => setTotp(e.target.value.replace(/\D/g, ""))}
                    />
                  </div>
                )}

                <div className="gf-row" style={{ justifyContent: "space-between" }}>
                  <label className="gf-row" style={{ gap: "0.6rem", cursor: "pointer" }}>
                    <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="w-4 h-4 accent-blue-600" />
                    <span className="text-xs text-gray-700">Remember this device for 8 hrs <span className="text-gray-400">(this browser session)</span></span>
                  </label>
                  <button type="button" onClick={onForgot} className="text-xs font-medium text-blue-600 hover:underline">
                    Forgot password?
                  </button>
                </div>

                {error && (
                  <p className="text-xs text-red-600" style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "0.8rem", padding: "0.65rem 0.85rem" }}>
                    {error}
                  </p>
                )}
                <button type="submit" disabled={busy} className="gf-btn-primary" style={{ width: "100%", opacity: busy ? 0.6 : 1 }}>
                  {busy ? "Verifying…" : "→ Authenticate & Access Portal"}
                </button>
              </form>

              <p className="mt-4 text-center text-[11px] text-gray-400">Use your institutional email — students start immediately, staff accounts are activated after admin approval.</p>

              <div className="text-center mt-4">
                <p className="text-sm text-gray-500">
                  New student or faculty member?{" "}
                  <button className="text-sm font-semibold text-blue-600 hover:underline" onClick={() => onMode("register")}>
                    Register institutional credentials
                  </button>
                </p>
                <p className="text-[11px] text-gray-400 mt-2"> institution-isolated data · passwords hashed server-side</p>
              </div>
            </div>
          </div>
        </main>

        <p className="text-xs text-gray-400 mt-5 text-center">Authorized users only · Unauthorized access is logged.</p>
      </div>
    </div>
  );
}

type RegRole = "student" | "instructor" | "hod";

const REG_ROLES: { key: RegRole; title: string; sub: string }[] = [
  { key: "student", title: "Student", sub: "Roll ID, Semester, Cohort" },
  { key: "instructor", title: "Faculty", sub: "Staff email & subjects" },
  { key: "hod", title: "Dept Admin", sub: "Department governance" },
];

const REG_ID_META: Record<RegRole, { label: string; placeholder: string }> = {
  student: { label: "Roll / Matriculation ID (optional)", placeholder: "MCA25-042" },
  instructor: { label: "Staff ID (optional)", placeholder: "FAC-0482" },
  hod: { label: "Department (optional)", placeholder: "Computer Applications" },
};

function passwordScore(pw: string): { score: number; label: string; color: string } {
  if (!pw) return { score: 0, label: "Minimum 8 chars", color: "#9ca3af" };
  let s = 0;
  if (pw.length >= 8) s++;
  if (/[A-Z]/.test(pw) && /[0-9]/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw) && pw.length >= 10) s++;
  if (s === 1) return { score: 1, label: "Weak", color: "#dc2626" };
  if (s === 2) return { score: 2, label: "Moderate", color: "#7c3aed" };
  return { score: 3, label: "Strong", color: "#15803d" };
}

function RegisterView({ onMode, onHome }: { onMode: (m: "login" | "register") => void; onHome: () => void }) {
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [email, setEmail] = useState("");
  const [rollId, setRollId] = useState("");
  const [role, setRole] = useState<RegRole>("student");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [honor, setHonor] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(1);
  const [done, setDone] = useState(false);
  const [donePending, setDonePending] = useState(false);

  const inst = useQuery({ queryKey: ["institutions"], queryFn: () => api("/institutions") });
  const institutionId = (inst.data ?? [])[0]?.id ?? "";
  const institutionName = (inst.data ?? [])[0]?.name ?? "DMSM University";
  const pw = passwordScore(password);
  const idMeta = REG_ID_META[role];

  const steps = [first.trim() !== "" && last.trim() !== "", email.includes("@"), password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password) && password === confirm && honor];
  const doneCount = steps.filter(Boolean).length;
  const progress = Math.round(((doneCount + 1) / 4) * 100);

  function nextFrom2() {
    if (first.trim().length < 1 || last.trim().length < 1) return setError("Enter your first and last name.");
    if (!email.includes("@")) return setError("Enter a valid email address.");
    if (password.length < 8) return setError("Password needs at least 8 characters.");
    if (password !== confirm) return setError("Passwords do not match.");
    setError("");
    setStep(3);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (first.trim().length < 1 || last.trim().length < 1) return setError("Enter your first and last name.");
    if (!email.includes("@")) return setError("Enter a valid email address.");
    if (password.length < 8) return setError("Password needs at least 8 characters.");
    if (password !== confirm) return setError("Passwords do not match.");
    if (!honor) return setError("Please accept the academic honor code to continue.");
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      const res = await api("/auth/register", undefined, {
        method: "POST",
        body: JSON.stringify({ institution_id: institutionId || undefined, name: `${first.trim()} ${last.trim()}`, email, password, role, roll_number: rollId || undefined }),
      });
      setDonePending(!!res?.pending_approval);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message.replace(/^\d+\s*/, "") : "Registration failed.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <RegisterDonePage
        pending={donePending}
        name={`${first.trim()} ${last.trim()}`.trim() || "there"}
        onLogin={() => onMode("login")}
        onHome={onHome}
      />
    );
  }

  const milestones = [
    { n: 1, t: "Identity & Role Verification", d: "Validated via your institutional email.", active: true },
    { n: 2, t: "Institution & Cohort Allocation", d: "Mapped to your institution's registry.", active: doneCount >= 1 },
    { n: 3, t: "Secure Credentials", d: "Strong password, hashed server-side.", active: doneCount >= 2 },
    { n: 4, t: "Access Your Dashboard", d: "Land on your role-scoped home.", active: doneCount >= 3 },
  ];

  return (
    <div className="min-h-screen" style={{ display: "flex", flexDirection: "column", background: "#faf8ff", paddingBlock: "2rem" }}>
      <div style={{ width: "100%", maxWidth: 1180, marginInline: "auto", paddingInline: "clamp(1rem, 4vw, 2rem)", display: "flex", flexDirection: "column", alignItems: "center" }}>
        <button onClick={onHome} aria-label="Back to home" style={{ marginBottom: "1.5rem" }}>
          <LogoLockup size={34} />
        </button>

        <main className="gf-card" style={{ width: "100%", padding: "1.5rem", boxShadow: "0 20px 50px rgba(15,23,42,0.08)" }}>
          <div className="gf-split" style={{ gap: "1.5rem", alignItems: "stretch" }}>
            {/* Left: onboarding pipeline */}
            <div style={{ flex: "4", display: "flex", flexDirection: "column", gap: "0.9rem" }}>
              <div style={{ background: "#eef2ff", borderRadius: "0.9rem", padding: "1.1rem 1.2rem" }}>
                <div className="gf-row" style={{ justifyContent: "space-between" }}>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">Onboarding Ledger</span>
                  <span className="text-[11px] font-semibold" style={{ background: "#dbeafe", color: "#1e40af", borderRadius: 999, padding: "0.2rem 0.7rem" }}>
                    Phase {Math.min(doneCount + 1, 4)} / 4
                  </span>
                </div>
                <h2 className="font-semibold mt-1">Institutional Credentials Pipeline</h2>
                <p className="text-xs text-gray-500 mt-0.5">Your progress fills in as you complete each step.</p>
                <div style={{ height: 6, background: "#e0e7ff", borderRadius: 999, marginTop: "0.8rem", overflow: "hidden" }}>
                  <div style={{ width: `${progress}%`, height: "100%", background: "#2563eb", borderRadius: 999, transition: "width 0.4s ease" }} />
                </div>
              </div>

              <div style={{ background: "#f8fafc", borderRadius: "0.9rem", padding: "1.1rem 1.2rem", display: "flex", flexDirection: "column", gap: "0.9rem" }}>
                {milestones.map((m) => (
                  <div key={m.n} className="gf-row" style={{ gap: "0.7rem", alignItems: "flex-start", opacity: m.active ? 1 : 0.55 }}>
                    <span
                      className="text-xs font-bold flex items-center justify-center"
                      style={{
                        width: 26, height: 26, borderRadius: "50%", flexShrink: 0,
                        background: m.active ? "#2563eb" : "#e2e8f0", color: m.active ? "#fff" : "#94a3b8",
                      }}
                    >
                      {m.n}
                    </span>
                    <div>
                      <div className="text-sm font-semibold">{m.t}</div>
                      <div className="text-xs text-gray-500">{m.d}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ background: "#eff6ff", borderRadius: "0.9rem", padding: "1.1rem 1.2rem" }}>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">Institutional Registry</p>
                <img src={registerPipeline} alt="Onboarding pipeline illustration" width={480} height={360} loading="lazy" style={{ width: "100%", aspectRatio: "4/3", objectFit: "contain", background: "#eef2ff", borderRadius: "0.7rem", marginTop: "0.7rem", display: "block" }} />
                <p className="text-sm text-gray-600 mt-2" style={{ lineHeight: 1.6 }}>
                  Your account is created inside your <strong className="text-gray-900">institution's isolated registry</strong>.
                  Grades, attendance, and submissions stay within it.
                </p>
                <p className="text-xs font-semibold mt-2" style={{ color: "#15803d" }}>● Registry reachable — pick your institution to begin</p>
              </div>
            </div>

            {/* Right: form */}
            <div style={{ flex: "8", display: "flex", flexDirection: "column" }}>
              <div className="gf-row" style={{ justifyContent: "space-between" }}>
                <h1 className="text-xl font-bold tracking-tight">Create Institutional Account</h1>
                <span className="text-[11px] text-gray-400" style={{ background: "#f1f5f9", borderRadius: 999, padding: "0.25rem 0.7rem" }}>Step {step} of 3</span>
              </div>
              <p className="text-sm text-gray-500 mt-1">Join the GradeForge academic and evaluation network.</p>

              {step === 1 && (<div>
              <p className="text-xs font-semibold text-gray-700 mt-4 mb-1.5">1 · Choose your role</p>
              <div className="gf-row" style={{ gap: "0.6rem", background: "#f1f5f9", borderRadius: "0.9rem", padding: 4, alignItems: "stretch" }}>
                {REG_ROLES.map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => setRole(r.key)}
                    style={{
                      flex: 1, textAlign: "left", borderRadius: "0.65rem", padding: "0.6rem 0.75rem",
                      background: role === r.key ? "#fff" : "transparent",
                      boxShadow: role === r.key ? "0 1px 4px rgba(15,23,42,0.12)" : "none",
                    }}
                  >
                    <div className="gf-row" style={{ justifyContent: "space-between" }}>
                      <span className="text-sm font-semibold" style={{ color: role === r.key ? "#1d4ed8" : "#0f172a" }}>{r.title}</span>
                      <span style={{ width: 14, height: 14, borderRadius: "50%", background: role === r.key ? "#2563eb" : "#cbd5e1", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                        {role === r.key && <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#fff" }} />}
                      </span>
                    </div>
                    <div className="text-[11px] text-gray-400 mt-0.5">{r.sub}</div>
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => { setError(""); setStep(2); }} className="gf-btn-primary mt-4" style={{ width: "100%" }}>Continue →</button>
              </div>)}

              <form onSubmit={submit} className="mt-4" style={{ display: "flex", flexDirection: "column", gap: "0.8rem" }}>
                {step === 2 && (<>
                <div className="gf-row" style={{ gap: "0.6rem", alignItems: "stretch" }}>
                  <div style={{ flex: 1 }}>
                    <label className="text-xs font-semibold text-gray-700 block mb-1" htmlFor="firstName">First Name</label>
                    <input id="firstName" className={inputCls} placeholder="e.g. Rohan" autoComplete="given-name" value={first} onChange={(e) => setFirst(e.target.value)} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label className="text-xs font-semibold text-gray-700 block mb-1" htmlFor="lastName">Last Name</label>
                    <input id="lastName" className={inputCls} placeholder="e.g. Verma" autoComplete="family-name" value={last} onChange={(e) => setLast(e.target.value)} />
                  </div>
                </div>

                <div className="gf-row" style={{ gap: "0.6rem", alignItems: "stretch" }}>
                  <div style={{ flex: 7 }}>
                    <label className="text-xs font-semibold text-gray-700 block mb-1" htmlFor="regEmail">Institutional Email Address</label>
                    <input id="regEmail" className={inputCls} placeholder="you@institute.edu" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                  </div>
                  <div style={{ flex: 5 }}>
                    <label className="text-xs font-semibold text-gray-700 block mb-1" htmlFor="rollId">{idMeta.label}</label>
                    <input id="rollId" className={inputCls} placeholder={idMeta.placeholder} value={rollId} onChange={(e) => setRollId(e.target.value)} />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-gray-700 block mb-1">Institution</label>
                  <div className={inputCls} style={{ background: "#f8fafc", color: "#334155" }}>{institutionName}</div>
                  <p className="text-[11px] text-gray-400 mt-1">Single-university deployment (DMSM University).</p>
                </div>

                <div className="gf-row" style={{ gap: "0.6rem", alignItems: "stretch" }}>
                  <div style={{ flex: 1 }}>
                    <label className="text-xs font-semibold text-gray-700 block mb-1" htmlFor="regPw">Password</label>
                    <input id="regPw" className={inputCls} placeholder="••••••••••••" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label className="text-xs font-semibold text-gray-700 block mb-1" htmlFor="regPw2">Confirm Password</label>
                    <input id="regPw2" className={inputCls} placeholder="••••••••••••" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
                  </div>
                </div>

                {/* Strength meter */}
                <div style={{ background: "#f8fafc", borderRadius: "0.8rem", padding: "0.8rem 1rem" }}>
                  <div className="gf-row" style={{ justifyContent: "space-between", marginBottom: "0.4rem" }}>
                    <span className="text-[11px] text-gray-500">Password strength</span>
                    <span className="text-[11px] font-bold" style={{ color: pw.color }}>{pw.label}</span>
                  </div>
                  <div className="gf-row" style={{ gap: 4 }}>
                    {[1, 2, 3].map((b) => (
                      <div key={b} style={{ flex: 1, height: 4, borderRadius: 999, background: b <= pw.score ? pw.color : "#e5e7eb", transition: "background 0.2s" }} />
                    ))}
                  </div>
                  <div className="gf-row text-[11px] text-gray-400 mt-2" style={{ gap: "1rem", flexWrap: "wrap" }}>
                    <span style={{ color: password.length >= 8 ? "#15803d" : undefined }}>{password.length >= 8 ? "✓" : "○"} 8+ characters</span>
                    <span style={{ color: /[A-Z]/.test(password) ? "#15803d" : undefined }}>{/[A-Z]/.test(password) ? "✓" : "○"} Uppercase</span>
                    <span style={{ color: /[0-9]/.test(password) ? "#15803d" : undefined }}>{/[0-9]/.test(password) ? "✓" : "○"} Number</span>
                    <span style={{ color: /[^A-Za-z0-9]/.test(password) ? "#15803d" : undefined }}>{/[^A-Za-z0-9]/.test(password) ? "✓" : "○"} Special char</span>
                  </div>
                </div>
                {error && (
                  <p className="text-xs text-red-600" style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "0.8rem", padding: "0.65rem 0.85rem" }}>{error}</p>
                )}
                <div className="flex gap-2">
                  <button type="button" onClick={() => setStep(1)} className="gf-btn-ghost" style={{ flex: 1 }}>Back</button>
                  <button type="button" onClick={nextFrom2} className="gf-btn-primary" style={{ flex: 2 }}>Continue →</button>
                </div>
                </>)}

                {step === 3 && (<>
                <div style={{ background: "#f8fafc", borderRadius: "0.8rem", padding: "0.8rem 1rem" }}>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-1.5">3 · Review &amp; accept</p>
                  <div className="text-xs text-gray-700 space-y-1">
                    <div className="flex justify-between"><span className="text-gray-400">Role</span><span className="font-semibold">{REG_ROLES.find((r) => r.key === role)?.title ?? role}</span></div>
                    <div className="flex justify-between"><span className="text-gray-400">Name</span><span className="font-semibold">{first.trim()} {last.trim()}</span></div>
                    <div className="flex justify-between"><span className="text-gray-400">Email</span><span className="font-semibold">{email}</span></div>
                    <div className="flex justify-between"><span className="text-gray-400">Institution</span><span className="font-semibold">{institutionName}</span></div>
                  </div>
                </div>
                <button type="button" onClick={() => setStep(2)} className="text-xs font-semibold text-blue-600 hover:underline self-start">← Back to details</button>

                <label className="gf-row" style={{ gap: "0.6rem", alignItems: "flex-start", cursor: "pointer" }}>
                  <input type="checkbox" checked={honor} onChange={(e) => setHonor(e.target.checked)} className="w-4 h-4 accent-blue-600" style={{ marginTop: 2 }} />
                  <span className="text-xs text-gray-500" style={{ lineHeight: 1.6 }}>
                    I agree to the institutional academic honor code and accept that my grades and attendance are evaluated under GradeForge's dual-pass review standards.
                  </span>
                </label>
                                {role !== "student" && (
                  <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
                    Teacher/HOD accounts require admin approval before login. Admins are created by seed/admin only.
                  </p>
                )}

                {error && (
                  <p className="text-xs text-red-600" style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "0.8rem", padding: "0.65rem 0.85rem" }}>
                    {error}
                  </p>
                )}
                {success && (
                  <p className="text-xs text-green-700" style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "0.8rem", padding: "0.65rem 0.85rem" }}>
                    {success}
                  </p>
                )}
                <button type="submit" disabled={busy} className="gf-btn-primary" style={{ width: "100%", opacity: busy ? 0.6 : 1 }}>
                  {busy ? "Creating account…" : "Complete Institutional Registration →"}
                </button>
                </>)}
                <p className="text-sm text-gray-500 text-center">
                  Already have an account?{" "}
                  <button type="button" className="text-sm font-semibold text-blue-600 hover:underline" onClick={() => onMode("login")}>
                    Sign In here
                  </button>
                </p>
              </form>
            </div>
          </div>
        </main>

        <p className="text-xs text-gray-400 mt-5 text-center">Authorized users only · Unauthorized access is logged.</p>
      </div>
    </div>
  );


}
