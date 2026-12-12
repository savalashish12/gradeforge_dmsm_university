import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import SiteHeader from "../components/SiteHeader";
import pillarAttendance from "../assets/pillar_attendance.png";
import pillarHierarchy from "../assets/pillar-hierarchy.png";
import pillarAIEvaluation from "../assets/pillar-ai-evaluation.png";
import portalStudent from "../assets/portal-student.png";
import portalFaculty from "../assets/portal-faculty.png";
import portalAdmin from "../assets/portal-admin.png";

const STATS = [
  { k: "2×", t: "Independent AI runs", s: "Every document scored twice" },
  { k: "Δ > 8", t: "Flagged for review", s: "Instructors see the diff" },
  { k: "100%", t: "Marks with reasons", s: "Feedback on every criterion" },
  { k: "4", t: "Role dashboards", s: "Student to admin, scoped access" },
];

const PILLARS = [
  {
    title: "Ephemeral Attendance Engine",
    art: pillarAttendance,
    artAlt: "Ephemeral attendance key countdown illustration",
    text: "Short-lived keys issued twice daily (entry & exit) with a visible countdown. Keys expire automatically and every check-in is recorded against the student's session.",
    points: ["100m GPS campus polygon geofencing", "Hardware device ID salt validation", "Zero-proxy student IP subnet match"],
    footK: "Session store",
    footV: "Daily-key sessions",
  },
  {
    title: "Multi-Tier Academic Hierarchy",
    art: pillarHierarchy,
    artAlt: "Academic hierarchy tree illustration",
    text: "Cascading permissions from University Registrar to Deans, Departments, Semesters, Divisions, and Subject Loads — with automated hall-ticket gatekeeping.",
    points: ["Strict >75% hall-ticket barring logic", "Faculty workload & lab group mapping", "Automated condone petition auditing"],
    footK: "Role Permissions",
    footV: "RBAC + Row-Level Security",
  },
  {
    title: "Dual-Pass RAG AI Evaluation",
    art: pillarAIEvaluation,
    artAlt: "Dual-pass AI grading illustration",
    text: "Dual inference against vector-indexed course rubrics. Discrepancies over the threshold automatically route to human evaluators for adjudication.",
    points: ["Delta < threshold: auto-publish with rationale", "Delta ≥ threshold: faculty review escalation", "Per-criterion rubric vector matching"],
    footK: "Evaluation Runs",
    footV: "2× independent passes",
  },
];

const PORTALS = [
  {
    title: "Student Portal Access",
    text: "Verify check-ins, unlock real-time hall tickets, view detailed dual-pass grade breakdowns, and appeal rubric variances.",
    points: ["120s token check-in dashboard", "Instant digital hall ticket download"],
    cta: "Login as Student",
    primary: false,
  },
  {
    title: "Faculty & Evaluator Center",
    text: "Generate lecture OTP nonces, inspect AI grading rationales, override consensus scores, and benchmark learning curves.",
    points: ["Human-in-the-loop AI review queue", "Vector rubric authoring workbench"],
    cta: "Login as Faculty",
    primary: true,
  },
  {
    title: "Registrar & Department Admin",
    text: "Full control of organizational hierarchies, semester catalogs, faculty allotments, and accreditation export pipelines.",
    points: ["Autonomous tier-1 mapping console", "One-click NAAC criterion audit export"],
    cta: "Login as Admin",
    primary: false,
  },
];

const ACCREDITATIONS = [
  { t: "NAAC A++ Ready", s: "Criteria II & III Mapped" },
  { t: "NBA Accredited", s: "Outcome-Based Matrix" },
  { t: "AICTE Aligned", s: "Mandatory Model Curriculum" },
  { t: "FERPA & SOC2 II", s: "AES-256 Vault Encryption" },
];

const KEY_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function randomKey() {
  const pick = () => KEY_CHARS[Math.floor(Math.random() * KEY_CHARS.length)];
  return `${pick()}${pick()}${pick()}-${pick()}${pick()}${pick()}`;
}

function useSimKey() {
  const [key, setKey] = useState("8K4-P7X");
  const [secs, setSecs] = useState(96);
  useEffect(() => {
    const id = setInterval(() => {
      setSecs((s) => {
        if (s <= 1) {
          setKey(randomKey());
          return 120;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, []);
  return { key, secs, refresh: () => { setKey(randomKey()); setSecs(120); } };
}

export default function Home({
  onSignIn,
  onRegister,
  onHome,
  onLegal,
  onHelp,
}: {
  onSignIn: () => void;
  onRegister: () => void;
  onHome: () => void;
  onLegal: (doc: "terms" | "privacy" | "cookies") => void;
  onHelp: () => void;
}) {
  const health = useQuery({ queryKey: ["health"], queryFn: () => api("/health") });
  const [simTab, setSimTab] = useState<"attendance" | "evaluation" | "risk">("attendance");
  const sim = useSimKey();
  const ring = 339.292;
  const ringOff = ring - (sim.secs / 120) * ring;

  const simBtn = (active: boolean): React.CSSProperties => ({
    padding: "0.45rem 1rem",
    borderRadius: "0.6rem",
    fontSize: "0.8rem",
    fontWeight: 600,
    background: active ? "#fff" : "transparent",
    color: active ? "#1d4ed8" : "#64748b",
    boxShadow: active ? "0 1px 4px rgba(15,23,42,0.12)" : "none",
  });

  return (
    <div className="min-h-screen bg-white text-gray-900" style={{ background: "#faf8ff" }}>
      <SiteHeader apiOnline={!!health.data} onSignIn={onSignIn} onRegister={onRegister} onHome={onHome} />

      {/* Hero */}
      <section id="overview" style={{ position: "relative", overflow: "hidden", paddingBottom: "4rem" }}>
        <div className="gf-container" style={{ paddingTop: "2.5rem" }}>
          <div className="gf-split" style={{ alignItems: "center" }}>
            <div>
              <span
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem", background: "#e3e7ff", color: "#1d4ed8", borderRadius: 999, padding: "0.4rem 1rem" }}
              >
                <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#2563eb" }} /> AI-powered academic evaluation
              </span>
              <p className="text-xs font-semibold uppercase tracking-wider mt-4" style={{ color: "#1d4ed8" }}>DMSM University (DMSM) - Single-university deployment</p>
              <h1 className="font-bold tracking-tight mt-2" style={{ fontSize: "clamp(2rem, 4.5vw, 3rem)", lineHeight: 1.1 }}>
                GradeForge for <span style={{ color: "#2563eb" }}>DMSM University</span>
              </h1>
              <p className="text-gray-600 mt-4" style={{ lineHeight: 1.7, maxWidth: 560 }}>
                One platform for Junior College, UG, and PG wings: attendance (daily key), AI-assisted evaluation,
                marks/gradebook, and role dashboards. Disagreements go to instructors and every published mark carries a reason.
              </p>
              <div className="gf-row mt-4" style={{ gap: "0.5rem", flexWrap: "wrap" }}>
                {["Junior College (11-12)", "UG (Semester)", "PG (Semester)"].map((w) => (
                  <span key={w} className="text-xs font-semibold" style={{ background: "#eef2ff", color: "#1e40af", borderRadius: 999, padding: "0.35rem 0.8rem" }}>{w}</span>
                ))}
              </div>
              <div className="gf-row mt-6" style={{ flexWrap: "wrap" }}>
                <button onClick={onRegister} className="gf-btn-primary">Get Started & Register →</button>
                <button onClick={onSignIn} className="gf-btn-ghost">Institutional Sign In</button>
                <a href="#simulator" className="text-sm font-semibold" style={{ color: "#2563eb" }}>◈ View Live Interactive Demos</a>
              </div>
              <div className="gf-row mt-6 text-xs text-gray-500" style={{ gap: "1.5rem" }}>
                <span>✓ Rubrics you control</span>
                <span>✓ Human review built in</span>
                <span>✓ Institution-isolated data</span>
              </div>
            </div>
            {/* Sample evaluation preview — static illustration, not a live session */}
            <div className="gf-card" style={{ padding: "1.25rem", boxShadow: "0 20px 50px rgba(15,23,42,0.12)" }}>
              <div className="gf-row" style={{ justifyContent: "space-between", paddingBottom: "0.75rem", marginBottom: "0.75rem", borderBottom: "1px solid #f1f5f9" }}>
                <strong className="text-sm">▣ Sample evaluation</strong>
                <span className="text-[11px] font-semibold" style={{ background: "#e0e7ff", color: "#3730a3", borderRadius: 999, padding: "0.2rem 0.7rem" }}>Preview — no login needed</span>
              </div>
              <div className="text-sm" style={{ background: "#f8fafc", borderRadius: "0.7rem", padding: "0.7rem 0.9rem" }}>
                <div className="font-semibold">DBMS Assignment 2 · B-Tree Indexing</div>
                <div className="text-[11px] text-gray-500 mt-0.5">verma_rohan_mca101_asg2.pdf · evaluated against 3-criterion rubric</div>
              </div>
              <div className="mt-3" style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                {[
                  ["AI Pass 1", 91, "#2563eb"],
                  ["AI Pass 2", 89, "#16a34a"],
                ].map(([label, score, color]) => (
                  <div key={label as string} className="text-sm" style={{ background: "#f8fafc", borderRadius: "0.7rem", padding: "0.6rem 0.9rem" }}>
                    <div className="gf-row" style={{ justifyContent: "space-between", fontSize: "0.75rem", color: "#475569" }}>
                      <span>{label}</span>
                      <strong style={{ color: color as string }}>{score} / 100</strong>
                    </div>
                    <div style={{ height: 6, background: "#e5e7eb", borderRadius: 999, marginTop: 6, overflow: "hidden" }}>
                      <div style={{ width: `${score}%`, height: "100%", background: color as string, borderRadius: 999 }} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="gf-row text-sm mt-3" style={{ justifyContent: "space-between", background: "#dcfce7", borderRadius: "0.7rem", padding: "0.7rem 0.9rem" }}>
                <span>✓ <strong>Agreement within Δ 8</strong> · auto-published</span>
                <span className="text-xl font-bold">90 <span className="text-xs font-semibold" style={{ color: "#15803d" }}>A</span></span>
              </div>
              <p className="text-[11px] text-gray-500 mt-3" style={{ lineHeight: 1.6 }}>
                Illustrative example. When the two runs disagree beyond Δ 8, the instructor reviews
                the side-by-side diff before anything is published.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Stats strip */}
      <section style={{ background: "#fff", borderTop: "1px solid #eef2f7", borderBottom: "1px solid #eef2f7" }}>
        <div className="gf-container gf-grid-cards" style={{ paddingBlock: "1.75rem" }}>
          {STATS.map((s) => (
            <div key={s.t}>
              <div className="text-2xl font-bold" style={{ color: "#0058bd" }}>{s.k}</div>
              <div className="text-sm font-semibold mt-1">{s.t}</div>
              <div className="text-xs text-gray-500">{s.s}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Pillars */}
      <section id="pillars" className="gf-container gf-section">
        <div className="text-center" style={{ maxWidth: 720, margin: "0 auto 2.5rem" }}>
          <span className="gf-eyebrow">Core Pillars of Modern Governance</span>
          <h2 className="text-2xl md:text-3xl font-bold tracking-tight mt-3">Engineered for University Autonomy & Cryptographic Certainty</h2>
          <p className="text-gray-600 mt-2">A resilient tri-pillar architecture replacing manual roll calls, subjective grading discrepancies, and siloed admin stacks.</p>
        </div>
        <div className="gf-grid-cards">
          {PILLARS.map((p) => (
            <article key={p.title} className="gf-card" style={{ display: "flex", flexDirection: "column", overflow: "hidden", padding: 0 }}>
              <img src={p.art} alt={p.artAlt} width={480} height={360} loading="lazy" style={{ width: "100%", aspectRatio: "4/3", objectFit: "contain", background: "#f8fafc", display: "block" }} />
              <div style={{ padding: "1.3rem 1.4rem 1.4rem", display: "flex", flexDirection: "column", flex: 1 }}>
              <h3 className="font-semibold text-lg">{p.title}</h3>
              <p className="text-sm text-gray-600 mt-2" style={{ lineHeight: 1.65, flex: 1 }}>{p.text}</p>
              <ul className="mt-4" style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                {p.points.map((pt) => (
                  <li key={pt} className="text-xs text-gray-600 gf-row" style={{ gap: "0.5rem" }}>
                    <span style={{ color: "#15803d", fontWeight: 700 }}>✓</span> {pt}
                  </li>
                ))}
              </ul>
              <div className="gf-row text-xs text-gray-500 mt-4" style={{ justifyContent: "space-between", background: "#f8fafc", borderRadius: "0.6rem", padding: "0.6rem 0.8rem" }}>
                <span>{p.footK}</span><strong className="text-gray-800">{p.footV}</strong>
              </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Simulator */}
      <section id="simulator" className="gf-section" style={{ background: "#eef2ff" }}>
        <div className="gf-container">
          <div className="gf-row" style={{ justifyContent: "space-between", flexWrap: "wrap", marginBottom: "1.5rem", alignItems: "flex-end" }}>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "#2563eb" }}>System Diagnostics & Demos</p>
              <h2 className="text-2xl md:text-3xl font-bold tracking-tight mt-1">Interactive product tour</h2>
              <p className="text-sm text-gray-500 mt-1">
                <span className="font-semibold" style={{ background: "#e0e7ff", color: "#3730a3", borderRadius: 999, padding: "0.15rem 0.7rem" }}>Simulated demo</span>
                <span className="ml-2">Illustrative data — click around, nothing here needs a login.</span>
              </p>
            </div>
            <div className="gf-row" style={{ background: "#e0e7ff", borderRadius: "0.7rem", padding: 4 }} role="tablist" aria-label="Simulator tabs">
              {(["attendance", "evaluation", "risk"] as const).map((t) => (
                <button key={t} role="tab" aria-selected={simTab === t} onClick={() => setSimTab(t)} style={simBtn(simTab === t)}>
                  {t === "attendance" ? "Attendance Key Simulator" : t === "evaluation" ? "Dual-Pass Evaluation Matchup" : "Academic Risk Radar"}
                </button>
              ))}
            </div>
          </div>

          {simTab === "attendance" && (
            <div className="gf-split" style={{ alignItems: "stretch" }}>
              <div className="gf-card text-center" style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "1rem" }}>
                <p className="text-xs font-semibold text-gray-500">Sample class • Division A • Morning session (simulated)</p>
                <div style={{ position: "relative", width: 160, height: 160 }}>
                  <svg viewBox="0 0 120 120" style={{ width: 160, height: 160, transform: "rotate(-90deg)" }}>
                    <circle cx="60" cy="60" r="54" fill="none" stroke="#e0e7ff" strokeWidth="8" />
                    <circle cx="60" cy="60" r="54" fill="none" stroke="#2563eb" strokeWidth="8" strokeLinecap="round" strokeDasharray={ring} strokeDashoffset={ringOff} style={{ transition: "stroke-dashoffset 1s linear" }} />
                  </svg>
                  <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                    <span className="text-xl font-bold tracking-widest">{sim.key}</span>
                    <span className="text-[11px] text-gray-500">Dynamic Nonce</span>
                  </div>
                </div>
                <div className="gf-row" style={{ flexWrap: "wrap", justifyContent: "center" }}>
                  <span className="text-xs font-semibold" style={{ background: "#eef2ff", borderRadius: 999, padding: "0.35rem 0.9rem" }}>
                    Expires in: <strong style={{ color: "#2563eb" }}>{sim.secs}s</strong>
                  </span>
                  <button onClick={sim.refresh} className="text-xs font-semibold text-white" style={{ background: "#2563eb", borderRadius: 999, padding: "0.35rem 0.9rem" }}>
                    ⟳ Force Refresh
                  </button>
                </div>
                <div className="gf-row" style={{ gap: "0.6rem", width: "100%", alignItems: "stretch" }}>
                  {[["Total Strength", "64 Scholars", "#0f172a"], ["Authenticated", "61 Verified", "#15803d"], ["Proxy Attempts", "0 Flagged", "#dc2626"]].map(([k, v, c]) => (
                    <div key={k} style={{ flex: 1, background: "#f8fafc", borderRadius: "0.6rem", padding: "0.6rem" }}>
                      <div className="text-[10px] uppercase text-gray-400 font-semibold">{k}</div>
                      <div className="text-sm font-bold" style={{ color: c }}>{v}</div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="gf-card">
                <div className="gf-row" style={{ justifyContent: "space-between" }}>
                  <h3 className="font-semibold">Zero-Trust Telemetry Verification</h3>
                  <span className="text-xs font-semibold" style={{ color: "#15803d" }}>Strict Mode Active</span>
                </div>
                <div className="mt-3" style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                  {[
                    ["Perimeter Polygon GPS Anchor", "Lat 12.9716° N • Lon 77.5946° E (±4.2m)", "Passed"],
                    ["WebGL Canvas & Shader Fingerprint", "Hash: 7b9e…4a12 [Single-device bound]", "Verified"],
                    ["Campus Enterprise Subnet (WPA3)", "BSSID: c4:72:95:81:ef:10 [VLAN 40]", "Whitelisted"],
                    ["Classroom BLE Beacon Anchor", "RSSI: -62 dBm (Proximity Verified)", "In Range"],
                  ].map(([t, s, b]) => (
                    <div key={t} className="gf-row text-sm" style={{ justifyContent: "space-between", background: "#f8fafc", borderRadius: "0.6rem", padding: "0.7rem 0.9rem" }}>
                      <div><div className="font-semibold">{t}</div><div className="text-[11px] text-gray-500">{s}</div></div>
                      <span className="text-[11px] font-semibold" style={{ background: "#dcfce7", color: "#15803d", borderRadius: 999, padding: "0.2rem 0.6rem", flexShrink: 0 }}>{b}</span>
                    </div>
                  ))}
                </div>
                <div className="gf-row text-xs text-gray-500 mt-3" style={{ justifyContent: "space-between", background: "#eff6ff", borderRadius: "0.6rem", padding: "0.6rem 0.8rem" }}>
                  <span>Sample audit reference</span><strong style={{ color: "#2563eb" }}>demo-audit-001</strong>
                </div>
              </div>
            </div>
          )}

          {simTab === "evaluation" && (
            <div className="gf-split" style={{ alignItems: "stretch" }}>
              <div className="gf-card">
                <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "#2563eb" }}>Submission Specimen</p>
                <h4 className="font-semibold mt-1">Question 3: Raft Consensus Invariants</h4>
                <p className="text-sm text-gray-600 italic mt-2">"Explain leader election split-brain prevention using randomized election timeouts and majority quorums."</p>
                <div className="text-sm mt-3" style={{ background: "#f8fafc", borderRadius: "0.6rem", padding: "0.7rem 0.9rem" }}>
                  <span className="text-[11px] uppercase text-gray-400 font-semibold">Student answer preview</span>
                  <p className="text-gray-700 mt-1">"Raft uses randomized heartbeat timeouts (150–300ms)… majority quorum (N/2 + 1) required to commit…"</p>
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                {[
                  ["Model Pass 1: Groq Llama-3 70B", "9.5 / 10", "Accurate quorum math and election intervals. Rubric match 96%."],
                  ["Model Pass 2: Claude 3.5 Sonnet", "9.0 / 10", "Covers timeouts accurately; −0.5 for omitted log-matching term comparison."],
                ].map(([t, s, d]) => (
                  <div key={t} className="gf-card" style={{ background: "#eef2ff" }}>
                    <div className="gf-row text-sm" style={{ justifyContent: "space-between" }}>
                      <strong>{t}</strong><span className="text-xl font-bold">{s}</span>
                    </div>
                    <p className="text-sm text-gray-600 mt-1">{d}</p>
                  </div>
                ))}
                <div className="gf-row text-sm" style={{ justifyContent: "space-between", background: "#dcfce7", borderRadius: "0.8rem", padding: "0.8rem 1rem" }}>
                  <span><strong style={{ color: "#15803d" }}>✓ Consensus Reached: Delta 5.0%</strong> · Auto-published <strong>9.25 / 10</strong></span>
                  <span className="text-[11px] font-semibold text-white" style={{ background: "#15803d", borderRadius: "0.5rem", padding: "0.3rem 0.7rem" }}>Grade Committed</span>
                </div>
              </div>
            </div>
          )}

          {simTab === "risk" && (
            <div className="gf-grid-cards">
              {[
                ["Hall Ticket Clearance", "94.2%", "Cohort eligible on >75% strict attendance ledgering.", 94.2, "#16a34a"],
                ["Flagged for Attendance", "7 Students", "Below 70% threshold. Condone notices dispatched.", 35, "#dc2626"],
                ["Curriculum Progress", "88.5%", "Objectives mapped to Bloom's Level 4 across 18 labs.", 88.5, "#2563eb"],
              ].map(([t, v, d, pct, c]) => (
                <div key={t as string} className="gf-card">
                  <h3 className="font-semibold">{t}</h3>
                  <div className="text-2xl font-bold mt-1" style={{ color: c as string }}>{v}</div>
                  <p className="text-sm text-gray-600 mt-1">{d}</p>
                  <div style={{ height: 8, background: "#e5e7eb", borderRadius: 999, marginTop: 10, overflow: "hidden" }}>
                    <div style={{ width: `${pct}%`, height: "100%", background: c as string, borderRadius: 999 }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Portals */}
      <section id="about" className="gf-container gf-section">
        <div className="text-center" style={{ maxWidth: 640, margin: "0 auto 2.5rem" }}>
          <span className="gf-eyebrow">Role-Specific Access Gateways</span>
          <h2 className="text-2xl md:text-3xl font-bold tracking-tight mt-3">Seamless portals for every stakeholder</h2>
        </div>
        <div className="gf-grid-cards">
          {PORTALS.map((p, i) => (
            <article key={p.title} className="gf-card" style={{ display: "flex", flexDirection: "column", overflow: "hidden", padding: 0 }}>
              <img src={[portalStudent, portalFaculty, portalAdmin][i]} alt={`${p.title} illustration`} width={480} height={360} loading="lazy" style={{ width: "100%", aspectRatio: "4/3", objectFit: "contain", background: "#f8fafc", display: "block" }} />
              <div style={{ padding: "1.3rem 1.4rem 1.4rem", display: "flex", flexDirection: "column", flex: 1 }}>
              <h3 className="font-semibold text-lg">{p.title}</h3>
              <p className="text-sm text-gray-600 mt-2" style={{ lineHeight: 1.65, flex: 1 }}>{p.text}</p>
              <ul className="mt-3" style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                {p.points.map((pt) => (
                  <li key={pt} className="text-xs text-gray-600">✓ {pt}</li>
                ))}
              </ul>
              <button
                onClick={p.primary ? onRegister : onSignIn}
                className={p.primary ? "gf-btn-primary" : "gf-btn-ghost"}
                style={{ width: "100%", marginTop: "1.1rem" }}
              >
                {p.cta}
              </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Accreditations */}
      <section id="security" style={{ background: "#fff", borderTop: "1px solid #eef2f7" }}>
        <div className="gf-container" style={{ paddingBlock: "2.5rem" }}>
          <p className="text-xs uppercase tracking-widest text-gray-500 text-center">Institutional Accreditations & Compliance Framework</p>
          <h3 className="font-semibold text-center mt-1 mb-6">Architected to global academic standards</h3>
          <div className="gf-grid-cards">
            {ACCREDITATIONS.map((a) => (
              <div key={a.t} className="gf-row" style={{ background: "#f8fafc", borderRadius: "0.8rem", padding: "1rem 1.2rem", gap: "0.8rem" }}>
                <span style={{ color: "#0058bd", fontWeight: 800 }}>✓</span>
                <div><div className="text-sm font-semibold">{a.t}</div><div className="text-xs text-gray-500">{a.s}</div></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section style={{ background: "linear-gradient(90deg, #0058bd, #4259ab)", color: "#fff" }}>
        <div className="gf-container gf-split" style={{ paddingBlock: "3rem", alignItems: "center" }}>
          <div>
            <p className="text-xs uppercase tracking-wider" style={{ color: "#adc6ff" }}>Empower your campus department</p>
            <h2 className="text-2xl md:text-3xl font-bold tracking-tight mt-1">Ready to modernize your institute's academic governance?</h2>
            <p className="text-sm mt-2" style={{ color: "#d8e2ff" }}>Deploy GradeForge across your department in under 48 hours with turnkey migrations and zero hardware overhead.</p>
          </div>
          <div className="gf-row" style={{ flexWrap: "wrap" }}>
            <button onClick={onRegister} className="font-semibold text-sm" style={{ background: "#fff", color: "#0058bd", borderRadius: "0.7rem", padding: "0.8rem 1.5rem" }}>
              Register Institutional Account
            </button>
            <a href="#security" className="font-semibold text-sm" style={{ border: "1px solid rgba(255,255,255,0.4)", color: "#fff", borderRadius: "0.7rem", padding: "0.8rem 1.5rem" }}>
              Review Security Whitepaper
            </a>
          </div>
        </div>
      </section>

      <footer style={{ background: "#fff", borderTop: "1px solid #eef2f7" }}>
        <div
          className="gf-container text-xs text-gray-500"
          style={{ paddingBlock: "1.25rem", display: "flex", flexWrap: "wrap", gap: "0.75rem", justifyContent: "space-between" }}
        >
          <span>● Institution-isolated data · Role-scoped access</span>
          <span className="gf-row" style={{ gap: "1rem" }}>
            <button onClick={() => onLegal("terms")} className="hover:text-gray-900">Terms</button>
            <button onClick={() => onLegal("privacy")} className="hover:text-gray-900">Privacy</button>
            <button onClick={() => onLegal("cookies")} className="hover:text-gray-900">Cookies</button>
            <button onClick={onHelp} className="hover:text-gray-900">Help</button>
            <span>© 2026 GradeForge · Academic AI</span>
          </span>
        </div>
      </footer>
    </div>
  );
}
