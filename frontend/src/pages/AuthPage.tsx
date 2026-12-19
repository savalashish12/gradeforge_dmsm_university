import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { useStore } from "../store";
import RegisterDonePage from "./RegisterDonePage";
import { LogoLockup } from "../components/Logo";
import { AlertBanner, Checkbox, OtpInput, PasswordMeter, ProgressBar, Select, Skeleton, Spinner, Stepper } from "../components/ui";
import { Icon } from "../lib/icons";
import ThemeToggle from "../components/ThemeToggle";
import LanguageSwitcher from "../components/LanguageSwitcher";
import signinBranding from "../assets/maroon/login-side.webp";
import registerPipeline from "../assets/maroon/login-side.webp";
import emblemWhite from "../assets/maroon/emblem-white.png";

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
  const [capsLock, setCapsLock] = useState(false);
  const [shaking, setShaking] = useState(false);
  const navigate = useNavigate();
  const DEMO = (import.meta.env.VITE_DEMO as string | undefined) === "true";

  function fail(msg: string) {
    setError(msg);
    setShaking(true);
    window.setTimeout(() => setShaking(false), 420);
  }

  const health = useQuery({ queryKey: ["health"], queryFn: () => api("/health") });
  const meta = LOGIN_META;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!email.includes("@")) {
      fail("Enter a valid email address.");
      return;
    }
    if (!password) {
      fail("Enter your password.");
      return;
    }
    if (need2fa && totp.trim().length !== 6) {
      fail("Enter the 6-digit code from your authenticator app.");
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
      fail(need2fa ? "Invalid code - check your authenticator app and try again." : hint);
    } finally {
      setBusy(false);
    }
  }

  // Registration view lands in the next step; keep the tab working.
  if (mode === "register") {
    return <RegisterView onMode={onMode} onHome={onHome} />;
  }

  return (
    <div className="min-h-screen" style={{ display: "flex", flexDirection: "column", background: "var(--bg)", paddingBlock: "2rem", position: "relative" }}>
      <div className="absolute top-4 right-4 flex items-center gap-2" style={{ zIndex: 5 }}>
        <LanguageSwitcher />
        <ThemeToggle />
      </div>
      <div style={{ width: "100%", maxWidth: 1180, marginInline: "auto", paddingInline: "clamp(1rem, 4vw, 2rem)", display: "flex", flexDirection: "column", alignItems: "center" }}>
        <button onClick={onHome} aria-label="Back to home" style={{ marginBottom: "1.5rem" }}>
          <LogoLockup size={34} />
        </button>

        <main className={`gf-card ${shaking ? "gf-shake" : ""}`} style={{ width: "100%", padding: "1.5rem", boxShadow: "0 20px 50px rgba(15,23,42,0.08)" }}>
          <div className="gf-split" style={{ gap: "1.5rem", alignItems: "stretch" }}>
            {/* Left: branding panel */}
            <div
              style={{
                flex: "5",
                borderRadius: "1rem",
                background: "linear-gradient(160deg, #6B0F2A 0%, #8E1A3C 55%, #650018 100%)",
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
                    <Icon name="ok" size={13} /> Institutional Gateway
                  </span>
                  <span className="text-[11px]" style={{ color: "rgba(255,255,255,0.7)" }}>v0.1.0</span>
                </div>
                <p className="text-[11px] font-semibold uppercase tracking-wider mt-5" style={{ color: "#adc6ff" }}>
                  Academic Credentialing Engine
                </p>
                <img src={emblemWhite} alt="DMSM emblem" width={88} height={88} style={{ width: 64, height: 64, objectFit: "contain", marginTop: "1.25rem" }} />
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
                  {HIGHLIGHTS.map(([, text]) => (
                    <li key={text} className="text-sm gf-row" style={{ gap: "0.6rem", background: "rgba(0,0,0,0.12)", borderRadius: "0.6rem", padding: "0.55rem 0.75rem", color: "rgba(255,255,255,0.92)" }}>
                      <span className="text-xs font-bold shrink-0" style={{ color: "#6ffbbe" }} aria-hidden="true"><Icon name="ok" size={13} /></span> {text}
                    </li>
                  ))}
                </ul>
                <img src={signinBranding} alt="Institutional security gateway illustration" width={480} height={360} loading="lazy" style={{ width: "100%", height: 240, objectFit: "cover", objectPosition: "top", borderRadius: "0.8rem", marginTop: "1rem", display: "block" }} />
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
              <h1 className="text-xl font-bold tracking-tight mt-2">Welcome back</h1>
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
                    <button
                      type="button"
                      onClick={() => setShowPw(!showPw)}
                      aria-pressed={showPw}
                      aria-label={showPw ? "Hide password" : "Show password"}
                      className="text-[11px] font-medium inline-flex items-center gap-1 hover:underline"
                      style={{ color: "var(--brand)" }}
                    >
                      <Icon name={showPw ? "eyeOff" : "eye"} size={14} /> {showPw ? "Hide" : "Show"}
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
                    onKeyDown={(e) => setCapsLock(e.getModifierState?.("CapsLock") ?? false)}
                    onKeyUp={(e) => setCapsLock(e.getModifierState?.("CapsLock") ?? false)}
                    onBlur={() => setCapsLock(false)}
                  />
                  {capsLock && (
                    <p className="text-[11px] font-medium mt-1.5 inline-flex items-center gap-1" style={{ color: "var(--warn)" }} role="status">
                      <Icon name="warn" size={13} /> Caps Lock is on
                    </p>
                  )}
                </div>
                {need2fa && (
                  <div>
                    <p className="text-xs font-semibold block mb-1.5" style={{ color: "var(--text)" }}>
                      Two-factor code <span className="font-normal" style={{ color: "var(--muted)" }}>(authenticator app)</span>
                    </p>
                    <OtpInput value={totp} onChange={setTotp} label="Two-factor code" />
                  </div>
                )}

                <div className="gf-row" style={{ justifyContent: "space-between" }}>
                  <Checkbox
                    label="Remember this device for 8 hrs (this browser session)"
                    checked={remember}
                    onChange={setRemember}
                  />
                  <button type="button" onClick={onForgot} className="text-xs font-medium hover:underline" style={{ color: "var(--brand)" }}>
                    Forgot password?
                  </button>
                </div>

                {error && (
                  <AlertBanner
                    tone={error.toLowerCase().includes("awaiting") ? "warn" : "error"}
                    title={
                      error.toLowerCase().includes("awaiting") ? "Account awaiting approval"
                      : error.toLowerCase().includes("rejected") ? "Registration rejected"
                      : error.toLowerCase().includes("deactivated") ? "Account deactivated"
                      : need2fa ? "Invalid verification code"
                      : "Sign-in failed"
                    }
                    message={error}
                  />
                )}

                {DEMO && (
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide mb-1.5" style={{ color: "var(--muted)" }}>Demo accounts (password: Demo@12345)</p>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        ["Student", "student.ug1@dmsm.edu"],
                        ["Teacher", "teacher.ug@dmsm.edu"],
                        ["HOD", "hod.cs@dmsm.edu"],
                        ["Admin", "admin@dmsm.edu"],
                        ["T&P", "tp@dmsm.edu"],
                      ].map(([label, demoEmail]) => (
                        <button
                          key={label}
                          type="button"
                          className="gf-btn-ghost"
                          style={{ padding: ".35rem .7rem", fontSize: 11 }}
                          onClick={() => { setEmail(demoEmail); setPassword("Demo@12345"); setError(""); }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <button type="submit" disabled={busy} className="gf-btn-primary nudge justify-center" style={{ width: "100%", opacity: busy ? 0.6 : 1 }}>
                  {busy ? <Spinner size={15} /> : null} {busy ? "Verifying…" : "Authenticate & Access Portal"} <span className="icon" aria-hidden="true">→</span>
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

        <p className="text-xs mt-5 text-center" style={{ color: "var(--muted)" }}>
          Authorized users only · Unauthorized access is logged.{" "}
          <button type="button" className="gf-footer-link font-semibold" onClick={() => navigate("/legal/terms")}>Terms</button>
          {" · "}
          <button type="button" className="gf-footer-link font-semibold" onClick={() => navigate("/legal/privacy")}>Privacy</button>
          {" · "}
          <button type="button" className="gf-footer-link font-semibold" onClick={() => navigate("/help")}>Help</button>
        </p>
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

  const [wingSel, setWingSel] = useState("ug");
  const [programmeId, setProgrammeId] = useState("");
  const [deptId, setDeptId] = useState("");
  const [shakingReg, setShakingReg] = useState(false);
  const catalogQ = useQuery({ queryKey: ["public-catalog"], queryFn: () => api("/public/catalog") });
  const inst = useQuery({ queryKey: ["institutions"], queryFn: () => api("/institutions") });
  const institutionId = (inst.data ?? [])[0]?.id ?? "";
  const institutionName = (inst.data ?? [])[0]?.name ?? "DMSM University";
  const programmesAll: any[] = catalogQ.data?.programmes ?? [];
  const departmentsAll: any[] = catalogQ.data?.departments ?? [];
  const selectedProgramme = programmesAll.find((p) => p.id === programmeId);
  const selectedDepartmentId = role === "student" ? (selectedProgramme?.department_id ?? "") : deptId;
  const idMeta = REG_ID_META[role];

  const steps = [first.trim() !== "" && last.trim() !== "", email.includes("@"), password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password) && password === confirm && honor];
  const doneCount = steps.filter(Boolean).length;
  const progress = Math.round(((doneCount + 1) / 4) * 100);

  function fail(msg: string, focusId?: string) {
    setError(msg);
    setShakingReg(true);
    window.setTimeout(() => setShakingReg(false), 420);
    if (focusId) document.getElementById(focusId)?.focus();
  }

  function nextFrom2() {
    if (first.trim().length < 1 || last.trim().length < 1) return fail("Enter your first and last name.", "firstName");
    if (!email.includes("@")) return fail("Enter a valid email address.", "regEmail");
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) return fail("Password must be at least 8 characters and include letters and numbers.", "regPw");
    if (password !== confirm) return fail("Passwords do not match.", "regPw2");
    setError("");
    setStep(3);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (first.trim().length < 1 || last.trim().length < 1) return fail("Enter your first and last name.", "firstName");
    if (!email.includes("@")) return fail("Enter a valid email address.", "regEmail");
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) return fail("Password must be at least 8 characters and include letters and numbers.", "regPw");
    if (password !== confirm) return fail("Passwords do not match.", "regPw2");
    if (!honor) return fail("Please accept the academic honor code to continue.");
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      const res = await api("/auth/register", undefined, {
        method: "POST",
        body: JSON.stringify({ institution_id: institutionId || undefined, name: `${first.trim()} ${last.trim()}`, email, password, role, roll_number: rollId || undefined, department_id: selectedDepartmentId || undefined }),
      });
      setDonePending(!!res?.pending_approval);
      setDone(true);
    } catch (err) {
      fail(err instanceof Error ? err.message.replace(/^\d+\s*/, "") : "Registration failed.");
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
    <div className="min-h-screen" style={{ display: "flex", flexDirection: "column", background: "var(--bg)", paddingBlock: "2rem" }}>
      <div style={{ width: "100%", maxWidth: 1180, marginInline: "auto", paddingInline: "clamp(1rem, 4vw, 2rem)", display: "flex", flexDirection: "column", alignItems: "center" }}>
        <button onClick={onHome} aria-label="Back to home" style={{ marginBottom: "1.5rem" }}>
          <LogoLockup size={34} />
        </button>

        <main className={`gf-card ${shakingReg ? "gf-shake" : ""}`} style={{ width: "100%", padding: "1.5rem", boxShadow: "0 20px 50px rgba(15,23,42,0.08)" }}>
          <div className="gf-split" style={{ gap: "1.5rem", alignItems: "stretch" }}>
            {/* Left: onboarding pipeline */}
            <div style={{ flex: "4", display: "flex", flexDirection: "column", gap: "0.9rem" }}>
              <div style={{ background: "var(--brand-50)", borderRadius: "0.9rem", padding: "1.1rem 1.2rem" }}>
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

              <div style={{ background: "var(--bg)", borderRadius: "0.9rem", padding: "1.1rem 1.2rem", display: "flex", flexDirection: "column", gap: "0.9rem" }}>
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

              <div style={{ background: "var(--brand-50)", borderRadius: "0.9rem", padding: "1.1rem 1.2rem" }}>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">Institutional Registry</p>
                <img src={registerPipeline} alt="Onboarding pipeline illustration" width={480} height={360} loading="lazy" style={{ width: "100%", height: 220, objectFit: "cover", objectPosition: "top", borderRadius: "0.7rem", marginTop: "0.7rem", display: "block" }} />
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
              <div className="mt-3 space-y-2.5">
                <Stepper steps={["Choose role", "Your details", "Review"]} current={step - 1} />
                <ProgressBar value={(step / 3) * 100} label="Registration progress" />
              </div>

              {step === 1 && (<div onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); setError(""); setStep(2); } }}>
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
                        {role === r.key && <span style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--surface)" }} />}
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
                  <div className={inputCls} style={{ background: "var(--bg)", color: "#334155" }}>{institutionName}</div>
                  <p className="text-[11px] text-gray-400 mt-1">Single-university deployment (DMSM University).</p>
                </div>

                {role === "student" && (
                  catalogQ.isLoading ? (
                    <Skeleton lines={2} />
                  ) : catalogQ.isError ? (
                    <div>
                      <AlertBanner tone="error" title="Could not load programmes" message="Wing and programme lists failed to load." />
                      <button type="button" className="gf-btn-ghost mt-2" onClick={() => catalogQ.refetch()}>Retry</button>
                    </div>
                  ) : (
                    <div className="gf-row" style={{ gap: "0.6rem", alignItems: "flex-end" }}>
                      <Select
                        label="Wing"
                        value={wingSel}
                        onChange={(v) => { setWingSel(v); setProgrammeId(""); }}
                        options={[
                          { value: "junior", label: "Junior College (HSC)" },
                          { value: "ug", label: "Undergraduate" },
                          { value: "pg", label: "Postgraduate" },
                        ]}
                        className="flex-1"
                      />
                      <Select
                        label="Programme"
                        value={programmeId}
                        onChange={setProgrammeId}
                        options={[
                          { value: "", label: programmesAll.filter((p) => p.wing === wingSel).length === 0 ? "No programmes in this wing yet" : "Select programme" },
                          ...programmesAll.filter((p) => p.wing === wingSel).map((p) => ({ value: p.id, label: `${p.name} (${p.code})` })),
                        ]}
                        className="flex-1"
                      />
                    </div>
                  )
                )}

                {role !== "student" && !catalogQ.isLoading && departmentsAll.length > 0 && (
                  <Select
                    label="Department"
                    value={deptId}
                    onChange={setDeptId}
                    options={[
                      { value: "", label: "Select department" },
                      ...departmentsAll.map((dep: any) => ({ value: dep.id, label: `${dep.name}${dep.code ? ` (${dep.code})` : ""}` })),
                    ]}
                    className="w-full"
                  />
                )}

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

                {/* Strength meter (kit PasswordMeter) */}
                <div style={{ background: "var(--bg)", borderRadius: "0.8rem", padding: "0.8rem 1rem" }}>
                  <PasswordMeter password={password} />
                  <div className="gf-row text-[11px] text-gray-400 mt-2" style={{ gap: "1rem", flexWrap: "wrap" }}>
                    {[
                      { ok: password.length >= 8, label: "8+ characters" },
                      { ok: /[A-Za-z]/.test(password), label: "Letter" },
                      { ok: /\d/.test(password), label: "Number" },
                      { ok: password === confirm && password.length > 0, label: "Passwords match" },
                    ].map((r) => (
                      <span key={r.label} className="inline-flex items-center gap-1" style={{ color: r.ok ? "#15803d" : undefined }}>
                        {r.ok ? <Icon name="ok" size={13} /> : "○"} {r.label}
                      </span>
                    ))}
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
                <div style={{ background: "var(--bg)", borderRadius: "0.8rem", padding: "0.8rem 1rem" }}>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-1.5">3 · Review &amp; accept</p>
                  <div className="text-xs text-gray-700 space-y-1">
                    <div className="flex justify-between"><span className="text-gray-400">Role</span><span className="font-semibold">{REG_ROLES.find((r) => r.key === role)?.title ?? role}</span></div>
                    <div className="flex justify-between"><span className="text-gray-400">Name</span><span className="font-semibold">{first.trim()} {last.trim()}</span></div>
                    <div className="flex justify-between"><span className="text-gray-400">Email</span><span className="font-semibold">{email}</span></div>
                    <div className="flex justify-between"><span className="text-gray-400">Institution</span><span className="font-semibold">{institutionName}</span></div>
                    {role === "student" && selectedProgramme && (
                      <div className="flex justify-between"><span className="text-gray-400">Programme</span><span className="font-semibold">{selectedProgramme.name} ({selectedProgramme.code})</span></div>
                    )}
                    {role !== "student" && (
                      <div className="flex justify-between"><span className="text-gray-400">Department</span><span className="font-semibold">{departmentsAll.find((x: any) => x.id === deptId)?.name ?? "Not selected"}</span></div>
                    )}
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
