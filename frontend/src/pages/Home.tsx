import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import SiteHeader from "../components/SiteHeader";
import SiteFooter from "../components/SiteFooter";
import {
  Accordion, CountdownRing, FeatureCard, KpiCard, LiveStatus, ProgressBar,
  SegmentedControl, Skeleton, Stepper,
} from "../components/ui";
import { Icon } from "../lib/icons";
import heroCampus from "../assets/hero-campus.webp.png";
import wingJunior from "../assets/wing-junior.webp.png";
import wingUg from "../assets/wing-ug.webp.webp";
import wingPg from "../assets/wing-pg.webp.webp";
import portalStudent from "../assets/portal-student.png";
import portalFaculty from "../assets/portal-faculty.png";
import portalAdmin from "../assets/portal-admin.png";
import pillarHierarchy from "../assets/pillar-hierarchy.png";
import featurePlacement from "../assets/feature-placement.webp.webp";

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

function CountUp({ to, suffix = "" }: { to: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const started = useRef(false);
  const [val, setVal] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries[0].isIntersecting || started.current) return;
        started.current = true;
        if (reduce) { setVal(to); return; }
        const t0 = performance.now();
        const tick = (t: number) => {
          const p = Math.min(1, (t - t0) / 900);
          setVal(Math.round(to * (1 - Math.pow(1 - p, 3))));
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [to]);
  return <span ref={ref}>{val}{suffix}</span>;
}

function Reveal({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          el.classList.add("is-visible");
          io.disconnect();
        }
      },
      { threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`gf-reveal ${className}`}>{children}</div>;
}

const FEATURES = [
  { icon: "rubrics", title: "Rubric builder", desc: "Teachers define marking criteria with weights that must total 100% before anything is graded." },
  { icon: "ai", title: "Dual-run AI scoring", desc: "Every submission is graded twice against the rubric (Groq Llama 3.3), keeping both justifications." },
  { icon: "review", title: "Human review gate", desc: "Runs that disagree by more than Δ 8 land in a teacher review queue — nothing publishes itself blindly." },
  { icon: "attendance", title: "Key & QR attendance", desc: "Daily entry/exit keys with countdowns, rotating QR codes, manual-mark audit and a 75% rule per subject." },
  { icon: "gradebook", title: "Gradebook, SGPA & CGPA", desc: "Weighted components behind a publish gate: Junior class, UG/PG SGPA & CGPA, backlogs tracked." },
  { icon: "alerts", title: "Early-warning alerts", desc: "Low attendance, marks or composite scores flag students to teachers and HODs, with optional email digests." },
  { icon: "placement", title: "Placement cell", desc: "Drives with eligibility rules (CGPA, backlogs, attendance, batch), applications and shortlisting." },
  { icon: "services", title: "Services & helpdesk", desc: "Bonafide/NOC/certificate requests with HOD approval and verifiable PDFs, plus category-routed support tickets." },
];

const WINGS = [
  {
    key: "junior", title: "Junior College", icon: "school", img: wingJunior, imgAlt: "Junior College students on campus",
    desc: "11th–12th annual programmes with percentage + class results (Distinction, First Class and above).",
    term: "Annual term",
  },
  {
    key: "ug", title: "Undergraduate", icon: "courses", img: wingUg, imgAlt: "Undergraduate programmes",
    desc: "Semester programmes with credit-weighted SGPA, grade points and backlog tracking.",
    term: "Semester term",
  },
  {
    key: "pg", title: "Postgraduate", icon: "landmark", img: wingPg, imgAlt: "Postgraduate programmes",
    desc: "Semester postgraduate programmes with the same gradebook, evaluation and services tooling.",
    term: "Semester term",
  },
] as const;

const FALLBACK_CODES: Record<string, string[]> = {
  junior: ["JUN-SCI", "JUN-COM"],
  ug: ["BCA", "BCOM"],
  pg: ["MCA"],
};

const PORTALS = [
  { title: "Student", img: portalStudent, alt: "Student portal", text: "Mark attendance, submit assignments, track AI feedback and download grade cards and certificates.", cta: "Sign in as Student" },
  { title: "Teacher", img: portalFaculty, alt: "Faculty portal", text: "Run attendance sessions, review flagged AI evaluations, enter marks and publish results.", cta: "Sign in as Teacher" },
  { title: "HOD", img: pillarHierarchy, alt: "HOD portal", text: "Department overview, staff approvals, results analysis and services inbox for your department.", cta: "Sign in as HOD" },
  { title: "Admin", img: portalAdmin, alt: "Admin portal", text: "University structure, users and approvals, security audit log and system health.", cta: "Sign in as Admin" },
  { title: "T&P Officer", img: featurePlacement, alt: "Training and placement portal", text: "Companies, drives and eligibility shortlists, applications and placement statistics.", cta: "Sign in as T&P Officer" },
];

const FAQS = [
  {
    title: "Who can register on GradeForge?",
    content: "Students can register and sign in right away. Teachers and HODs can register too, but their accounts stay pending until an admin (or their HOD) approves them. Admin accounts are created by the university office only — never from the public form.",
  },
  {
    title: "Why do staff accounts need approval?",
    content: "So that only verified faculty and department heads get access to attendance keys, mark entry and student data. Students are active immediately because they only ever see their own records.",
  },
  {
    title: "How does attendance work?",
    content: "Teachers start an ENTRY and an EXIT session each day. A short-lived 6-character key (valid for 2 minutes) or a rotating QR code is displayed in class; students mark themselves present with it. Attendance below 75% in a subject is flagged on dashboards and in alerts.",
  },
  {
    title: "How does AI grading work?",
    content: "Each PDF/DOCX submission is graded twice by the AI against the teacher's rubric, with a justification per criterion. If the two runs disagree by more than Δ 8, the evaluation is flagged for a teacher to review side-by-side before publishing. Every published result shows its reasons.",
  },
  {
    title: "Is my data private?",
    content: "Accounts are scoped to DMSM University and to your role — students only see their own records, teachers only their subjects, HODs only their department. Issued documents carry a verification code anyone can check at /verify, without exposing marks. The Privacy page lists exactly what is collected and how to request deletion.",
  },
];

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
  onLegal: (doc: "terms" | "privacy" | "cookies" | "credits") => void;
  onHelp: () => void;
}) {
  const navigate = useNavigate();
  const health = useQuery({ queryKey: ["health"], queryFn: () => api("/health") });
  const catalog = useQuery({ queryKey: ["public-catalog"], queryFn: () => api("/public/catalog") });
  const [simTab, setSimTab] = useState<"attendance" | "evaluation" | "risk">("attendance");
  const sim = useSimKey();
  const [simAnchor] = useState(() => Date.now());
  const online = health.data?.status === "ok";

  const codesFor = (wing: string): string[] => {
    const list = ((catalog.data?.programmes ?? []) as any[])
      .filter((p) => p.wing === wing)
      .map((p) => p.code)
      .filter(Boolean);
    return list.length > 0 ? list : FALLBACK_CODES[wing] ?? [];
  };

  return (
    <div className="min-h-screen flex flex-col" style={{ background: "var(--bg)", color: "var(--text)" }}>
      <SiteHeader apiOnline={!!health.data} onSignIn={onSignIn} onRegister={onRegister} onHome={onHome} />

      <main className="flex-1">
        {/* 2. Hero */}
        <section id="overview" style={{ position: "relative", overflow: "hidden", background: "linear-gradient(180deg, var(--brand-50) 0%, var(--bg) 100%)" }}>
          <div className="gf-container" style={{ paddingTop: "3rem", paddingBottom: "3.5rem" }}>
            <div className="gf-split" style={{ alignItems: "center" }}>
              <div>
                <span className="gf-eyebrow"><Icon name="landmark" size={14} /> {`DMSM University`}</span>
                <h1 className="font-bold tracking-tight mt-4" style={{ fontSize: "clamp(2rem, 4.5vw, 3.1rem)", lineHeight: 1.12 }}>
                  Grading that explains itself, for every wing of DMSM University
                </h1>
                <p className="mt-4" style={{ lineHeight: 1.7, maxWidth: 560, color: "var(--muted)" }}>
                  One platform for Junior College, UG and PG: daily-key attendance, dual-run AI evaluation
                  with a human review gate, and wing-aware results — every published mark carries its reason.
                </p>
                <div className="gf-row mt-6" style={{ flexWrap: "wrap" }}>
                  <button onClick={onRegister} className="gf-btn-primary nudge">Register <span className="icon" aria-hidden="true">→</span></button>
                  <button onClick={onSignIn} className="gf-btn-ghost">Sign in</button>
                  <a href="#simulator" className="text-sm font-semibold gf-footer-link">Try the simulator ↓</a>
                </div>
                <p className="gf-row mt-6 text-xs flex-wrap" style={{ color: "var(--muted)", gap: "1.25rem" }}>
                  <span className="inline-flex items-center gap-1.5"><Icon name="ok" size={14} /> Rubrics you control</span>
                  <span className="inline-flex items-center gap-1.5"><Icon name="ok" size={14} /> Human review built in</span>
                  <span className="inline-flex items-center gap-1.5"><Icon name="ok" size={14} /> Institution-isolated data</span>
                </p>
              </div>

              <div className="gf-hero-art" style={{ minHeight: 320 }}>
                <img src={heroCampus} alt="DMSM University campus" width={900} height={640} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", aspectRatio: "4/3" }} />
                <span className="gf-float-card" style={{ top: 16, left: 16 }}>
                  <LiveStatus label={online ? "System online" : "Degraded"} />
                </span>
                <div className="gf-float-card" style={{ bottom: 16, right: 16, maxWidth: 300 }}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold">Sample evaluation</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: "var(--brand-50)", color: "var(--brand)" }}>Simulation</span>
                  </div>
                  <p className="text-[11px] mt-1" style={{ color: "var(--muted)" }}>DBMS Assignment 2 · Run 1: 91 · Run 2: 89 · Δ within 8 → published with reasons</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Stats strip */}
        <section aria-label="Key facts" style={{ background: "var(--surface)", borderTop: "1px solid var(--border)", borderBottom: "1px solid var(--border)" }}>
          <div className="gf-container grid grid-cols-2 lg:grid-cols-4 gap-4" style={{ paddingBlock: "1.75rem" }}>
            <KpiCard label="Independent AI runs" value={<CountUp to={2} suffix="×" />} icon={<Icon name="ai" size={18} />} />
            <KpiCard label="Delta threshold for review" value="Δ > 8" icon={<Icon name="review" size={18} />} />
            <KpiCard label="Attendance rule" value={<CountUp to={75} suffix="%" />} icon={<Icon name="attendance" size={18} />} />
            <KpiCard label="Role dashboards" value={<CountUp to={5} />} icon={<Icon name="users" size={18} />} />
          </div>
        </section>

        {/* 4. Wings */}
        <section id="wings" className="gf-container gf-section" aria-labelledby="wings-heading">
          <Reveal>
            <div className="text-center" style={{ maxWidth: 680, margin: "0 auto 2.5rem" }}>
              <span className="gf-eyebrow">Three wings, one university</span>
              <h2 id="wings-heading" className="text-2xl md:text-3xl font-bold tracking-tight mt-3">Built for Junior College, UG and PG</h2>
              <p className="mt-2" style={{ color: "var(--muted)" }}>Same platform, wing-aware grading: percentage + class for Junior, grade points + SGPA/CGPA for UG/PG.</p>
            </div>
          </Reveal>
          <div className="grid md:grid-cols-3 gap-4">
            {WINGS.map((w) => (
              <Reveal key={w.key}>
                <article className="gf-card is-interactive overflow-hidden">
                  <div className="gf-img-zoom">
                    <img src={w.img} alt={w.imgAlt} width={640} height={420} loading="lazy" style={{ width: "100%", aspectRatio: "3/2", objectFit: "cover", display: "block" }} />
                  </div>
                  <div className="p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold flex items-center gap-2"><Icon name={w.icon} size={18} /> {w.title}</h3>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: "var(--brand-50)", color: "var(--brand)" }}>{w.term}</span>
                    </div>
                    <p className="text-sm mt-2" style={{ color: "var(--muted)" }}>{w.desc}</p>
                    <div className="flex flex-wrap gap-1.5 mt-3" aria-label={`${w.title} programmes`}>
                      {catalog.isLoading ? (
                        <><Skeleton lines={1} /><span className="sr-only">Loading programmes…</span></>
                      ) : (
                        codesFor(w.key).map((code) => (
                          <span key={code} className="text-[11px] font-bold px-2 py-0.5 rounded-full border" style={{ borderColor: "var(--border)", color: "var(--brand)", background: "var(--brand-50)" }}>{code}</span>
                        ))
                      )}
                    </div>
                    <button type="button" className="gf-footer-link text-sm font-semibold mt-4 inline-flex items-center gap-1" onClick={() => navigate("/academics")}>
                      Explore programmes <Icon name="arrowRight" size={14} />
                    </button>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        {/* 5. Core features */}
        <section id="features" aria-labelledby="features-heading" style={{ background: "var(--surface)", borderTop: "1px solid var(--border)", borderBottom: "1px solid var(--border)" }}>
          <div className="gf-container gf-section">
            <Reveal>
              <div className="text-center" style={{ maxWidth: 680, margin: "0 auto 2.5rem" }}>
                <span className="gf-eyebrow">Built modules</span>
                <h2 id="features-heading" className="text-2xl md:text-3xl font-bold tracking-tight mt-3">Everything above is live in the product</h2>
              </div>
            </Reveal>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {FEATURES.map((f) => (
                <Reveal key={f.title}>
                  <div className="h-full flex flex-col">
                    <FeatureCard icon={<Icon name={f.icon} size={20} />} title={f.title} desc={f.desc} />
                    <button type="button" className="gf-footer-link text-sm font-semibold mt-2 self-start inline-flex items-center gap-1" onClick={() => navigate("/features")}>
                      Learn more <Icon name="arrowRight" size={14} />
                    </button>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* 6. Workflow */}
        <section aria-labelledby="workflow-heading" className="gf-container gf-section">
          <Reveal>
            <div className="text-center" style={{ maxWidth: 680, margin: "0 auto 2rem" }}>
              <span className="gf-eyebrow">How it flows</span>
              <h2 id="workflow-heading" className="text-2xl md:text-3xl font-bold tracking-tight mt-3">From registration to published result</h2>
            </div>
          </Reveal>
          <Reveal>
            <div className="relative" style={{ maxWidth: 860, margin: "0 auto" }}>
              <div className="gf-step-line" aria-hidden="true" style={{ position: "absolute", top: 22, left: "12%", right: "12%", height: 2, background: "linear-gradient(90deg, var(--brand), var(--accent))" }} />
              <div className="flex justify-center">
                <Stepper steps={["Register", "Get approved & enrolled", "Attend, submit, learn", "Evaluated with insights"]} current={3} />
              </div>
              <p className="text-sm text-center mt-4" style={{ color: "var(--muted)" }}>
                Students are active instantly; staff accounts need approval first. Submissions are graded
                twice by AI and flagged evaluations wait for a teacher before publishing.
              </p>
            </div>
          </Reveal>
        </section>

        {/* 7. Simulator */}
        <section id="simulator" aria-labelledby="simulator-heading" style={{ background: "var(--brand-50)", borderTop: "1px solid var(--border)" }}>
          <div className="gf-container gf-section">
            <Reveal>
              <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
                <div>
                  <span className="gf-eyebrow">Try it</span>
                  <h2 id="simulator-heading" className="text-2xl md:text-3xl font-bold tracking-tight mt-2 flex items-center gap-3">
                    Interactive simulator
                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-full text-white" style={{ background: "var(--warn)" }}>Simulation</span>
                  </h2>
                  <p className="text-sm mt-1" style={{ color: "var(--muted)" }}>Illustrative data only — nothing here needs a login or touches real records.</p>
                </div>
                <SegmentedControl
                  label="Simulator mode"
                  options={[
                    { value: "attendance", label: "Attendance" },
                    { value: "evaluation", label: "Evaluation" },
                    { value: "risk", label: "Risk" },
                  ]}
                  value={simTab}
                  onChange={setSimTab}
                />
              </div>
            </Reveal>

            <Reveal>
              <div className="gf-card p-5 md:p-6">
                {simTab === "attendance" && (
                  <div className="gf-split" style={{ alignItems: "center" }}>
                    <div className="text-center flex flex-col items-center gap-3">
                      <CountdownRing to={new Date(simAnchor + sim.secs * 1000).toISOString()} totalMs={120000} size={120} />
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>Sample entry key · Division A</p>
                        <p className="text-2xl font-mono font-bold tracking-widest mt-1">{sim.key}</p>
                      </div>
                      <button type="button" onClick={sim.refresh} className="gf-btn-ghost text-xs">Refresh key (simulation)</button>
                    </div>
                    <div>
                      <h3 className="font-semibold">How marking really works</h3>
                      <ul className="text-sm mt-3 space-y-2.5" style={{ color: "var(--muted)" }}>
                        <li className="flex gap-2"><Icon name="ok" size={16} /> Teacher starts an ENTRY session — the 6-character key is shown once and expires after 2 minutes.</li>
                        <li className="flex gap-2"><Icon name="ok" size={16} /> Students type the key (or scan the rotating QR) within the window; wrong or expired keys are rejected.</li>
                        <li className="flex gap-2"><Icon name="ok" size={16} /> An EXIT session runs later the same day. Below 75% attendance, students are flagged to teachers and HODs.</li>
                      </ul>
                    </div>
                  </div>
                )}

                {simTab === "evaluation" && (
                  <div className="gf-split" style={{ alignItems: "stretch" }}>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--brand)" }}>Submission specimen (simulation)</p>
                      <h3 className="font-semibold mt-1">Question 3: Raft consensus invariants</h3>
                      <p className="text-sm italic mt-2" style={{ color: "var(--muted)" }}>“Explain leader-election split-brain prevention using randomized election timeouts and majority quorums.”</p>
                      <div className="text-sm mt-3 rounded-xl border p-3" style={{ borderColor: "var(--border)", background: "var(--bg)" }}>
                        <span className="text-[11px] uppercase font-semibold" style={{ color: "var(--muted)" }}>Student answer preview</span>
                        <p className="mt-1">“Raft uses randomized heartbeat timeouts (150–300ms)… majority quorum (N/2 + 1) required to commit…”</p>
                      </div>
                    </div>
                    <div className="space-y-3">
                      {[
                        ["Run 1 · temperature 0", "9.5 / 10", "Accurate quorum math and election intervals."],
                        ["Run 2 · temperature 0.3", "9.0 / 10", "Covers timeouts accurately; slightly less precise on log matching."],
                      ].map(([title, score, desc]) => (
                        <div key={title} className="rounded-xl border p-3.5" style={{ borderColor: "var(--border)", background: "var(--brand-50)" }}>
                          <div className="flex items-center justify-between text-sm">
                            <strong>{title}</strong><span className="text-lg font-bold">{score}</span>
                          </div>
                          <p className="text-sm mt-1" style={{ color: "var(--muted)" }}>{desc}</p>
                        </div>
                      ))}
                      <div className="flex items-center justify-between rounded-xl border px-4 py-3 text-sm" style={{ borderColor: "var(--border)", background: "color-mix(in srgb, var(--ok) 10%, var(--surface))" }}>
                        <span className="inline-flex items-center gap-1.5"><Icon name="ok" size={16} /> <strong>Consensus reached (Δ within 8)</strong> — in the real app this publishes with reasons.</span>
                        <strong>9.25 / 10</strong>
                      </div>
                    </div>
                  </div>
                )}

                {simTab === "risk" && (
                  <div>
                    <div className="grid md:grid-cols-3 gap-4">
                      {[
                        ["Present in sample class", "61 / 64", "Marked with today's key in this simulation.", 95],
                        ["Below 75% attendance (sample)", "3 students", "In the real app these are flagged to the teacher and HOD.", 35],
                        ["Submissions evaluated (sample)", "88%", "Dual-run grading with a human review gate.", 88],
                      ].map(([title, value, desc, pct]) => (
                        <div key={title as string} className="rounded-xl border p-4" style={{ borderColor: "var(--border)", background: "var(--bg)" }}>
                          <h3 className="text-sm font-semibold">{title}</h3>
                          <div className="text-2xl font-bold mt-1" style={{ color: "var(--brand)" }}>{value}</div>
                          <p className="text-sm mt-1" style={{ color: "var(--muted)" }}>{desc}</p>
                          <div className="mt-3"><ProgressBar value={pct as number} /></div>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs mt-4" style={{ color: "var(--muted)" }}>All figures on this tab are sample data for illustration.</p>
                  </div>
                )}
              </div>
            </Reveal>
          </div>
        </section>

        {/* 8. Portals */}
        <section id="portals" aria-labelledby="portals-heading" className="gf-container gf-section">
          <Reveal>
            <div className="text-center" style={{ maxWidth: 640, margin: "0 auto 2.5rem" }}>
              <span className="gf-eyebrow">Five role dashboards</span>
              <h2 id="portals-heading" className="text-2xl md:text-3xl font-bold tracking-tight mt-3">Seamless portals for every stakeholder</h2>
            </div>
          </Reveal>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {PORTALS.map((p) => (
              <Reveal key={p.title}>
                <article className="gf-card is-interactive overflow-hidden h-full flex flex-col">
                  <div className="gf-img-zoom">
                    <img src={p.img} alt={p.alt} width={640} height={420} loading="lazy" style={{ width: "100%", aspectRatio: "16/10", objectFit: "cover", display: "block" }} />
                  </div>
                  <div className="p-5 flex flex-col flex-1">
                    <h3 className="font-semibold text-lg">{p.title}</h3>
                    <p className="text-sm mt-2 flex-1" style={{ color: "var(--muted)", lineHeight: 1.65 }}>{p.text}</p>
                    <button type="button" onClick={onSignIn} className="gf-btn-primary nudge justify-center mt-4" style={{ width: "100%" }}>
                      {p.cta} <span className="icon" aria-hidden="true">→</span>
                    </button>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        {/* 9. FAQ */}
        <section aria-labelledby="faq-heading" style={{ background: "var(--surface)", borderTop: "1px solid var(--border)" }}>
          <div className="gf-container gf-section" style={{ maxWidth: 860 }}>
            <Reveal>
              <div className="text-center mb-8">
                <span className="gf-eyebrow">Questions</span>
                <h2 id="faq-heading" className="text-2xl md:text-3xl font-bold tracking-tight mt-3">Frequently asked questions</h2>
              </div>
            </Reveal>
            <Reveal>
              <Accordion items={FAQS.map((f) => ({ title: f.title, content: <p>{f.content}</p> }))} />
            </Reveal>
          </div>
        </section>

        {/* 10. Final CTA */}
        <section aria-labelledby="cta-heading" style={{ background: "linear-gradient(120deg, var(--brand) 0%, var(--brand-600) 70%, #4f46e5 130%)", color: "#fff" }}>
          <div className="gf-container gf-split" style={{ paddingBlock: "3rem", alignItems: "center" }}>
            <div>
              <p className="text-xs uppercase tracking-wider font-semibold" style={{ color: "#C7D2FE" }}>DMSM University</p>
              <h2 id="cta-heading" className="text-2xl md:text-3xl font-bold tracking-tight mt-1">Start with your wing today</h2>
              <p className="text-sm mt-2" style={{ color: "#E0E7FF" }}>Students sign in instantly; teacher and HOD accounts are activated after a quick admin approval.</p>
            </div>
            <div className="gf-row" style={{ flexWrap: "wrap" }}>
              <button onClick={onRegister} className="gf-btn-primary nudge" style={{ background: "#fff", color: "var(--brand)" }}>
                Register <span className="icon" aria-hidden="true">→</span>
              </button>
              <button onClick={onSignIn} className="gf-btn-ghost" style={{ borderColor: "rgba(255,255,255,.5)", color: "#fff", background: "transparent" }}>
                Sign in
              </button>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter onSignIn={onSignIn} onRegister={onRegister} onHome={onHome} onHelp={onHelp} onLegal={onLegal} />
    </div>
  );
}
