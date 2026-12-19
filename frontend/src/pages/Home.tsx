import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import SiteHeader from "../components/SiteHeader";
import SiteFooter from "../components/SiteFooter";
import {
  Accordion, CountdownRing, FeatureCard, KpiCard, ProgressBar,
  SegmentedControl, Skeleton, Tag,
} from "../components/ui";
import { Icon } from "../lib/icons";
import wingJunior from "../assets/maroon/wing-junior.webp";
import heroBg from "../assets/maroon/hero-campus.webp";
import highlightAcademic from "../assets/maroon/card-academic.webp";
import highlightInfra from "../assets/maroon/card-infrastructure.webp";
import highlightLife from "../assets/maroon/card-campus-life.webp";
import highlightResearch from "../assets/maroon/card-innovation.webp";
import badgeBook from "../assets/maroon/icons-white/book-open.svg";
import badgeBuilding from "../assets/maroon/icons-white/building-2.svg";
import badgeTrophy from "../assets/maroon/icons-white/trophy.svg";
import badgeSparkles from "../assets/maroon/icons-white/sparkles.svg";
import buildingLineart from "../assets/maroon/building-sketch-maroon.svg";
import wingUg from "../assets/maroon/wing-ug.webp";
import wingPg from "../assets/maroon/wing-pg.webp";
import portalStudent from "../assets/maroon/portal-student.webp";
import portalFaculty from "../assets/maroon/portal-teacher.webp";
import portalAdmin from "../assets/maroon/portal-admin.webp";
import pillarHierarchy from "../assets/maroon/portal-hod.webp";
import featurePlacement from "../assets/maroon/portal-tp.webp";
import aboutCampus from "../assets/maroon/about-campus.webp";

const KEY_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function randomKey() {
  const pick = () => KEY_CHARS[Math.floor(Math.random() * KEY_CHARS.length)];
  return `${pick()}${pick()}${pick()}-${pick()}${pick()}${pick()}`;
}

function useSimKey() {
  const [key, setKey] = useState("8K4-P7X");
  const [secs, setSecs] = useState(105);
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
  { icon: "rubrics", category: "Evaluation", title: "Rubric builder", desc: "Teachers define marking criteria with weights that must total 100% before anything is graded." },
  { icon: "ai", category: "Evaluation", title: "Dual-run AI scoring", desc: "Every submission is graded twice against the rubric (Groq Llama 3.3), keeping both justifications." },
  { icon: "review", category: "Evaluation", title: "Human review gate", desc: "Runs that disagree by more than Δ 8 land in a teacher review queue — nothing publishes itself blindly." },
  { icon: "attendance", category: "Attendance", title: "Key & QR attendance", desc: "Daily entry/exit keys with countdowns, rotating QR codes, manual-mark audit and a 75% rule per subject." },
  { icon: "gradebook", category: "Results", title: "Gradebook, SGPA & CGPA", desc: "Weighted components behind a publish gate: Junior class, UG/PG SGPA & CGPA, backlogs tracked." },
  { icon: "alerts", category: "Alerts", title: "Early-warning alerts", desc: "Low attendance, marks or composite scores flag students to teachers and HODs, with optional email digests." },
  { icon: "placement", category: "Placement", title: "Placement cell", desc: "Drives with eligibility rules (CGPA, backlogs, attendance, batch), applications and shortlisting." },
  { icon: "services", category: "Services", title: "Services & helpdesk", desc: "Bonafide/NOC/certificate requests with HOD approval and verifiable PDFs, plus category-routed support tickets." },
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
        <section id="overview" className="relative flex items-center overflow-hidden" style={{ minHeight: "calc(100vh - 110px)" }}>
          <img src={heroBg} alt="" aria-hidden="true" width={1920} height={1080} className="absolute inset-0 w-full h-full" style={{ objectFit: "cover" }} />
          <div aria-hidden="true" className="absolute inset-0" style={{ background: "linear-gradient(90deg, rgba(101,0,24,.94) 0%, rgba(101,0,24,.82) 42%, rgba(101,0,24,.38) 72%, rgba(101,0,24,.14) 100%)" }} />
          <div className="gf-container relative w-full" style={{ paddingTop: "4rem", paddingBottom: "4rem", zIndex: 1 }}>
            <div style={{ maxWidth: 680 }}>
              <p className="flex items-center gap-3">
                <span aria-hidden="true" style={{ width: 44, height: 2, background: "#E75B78", display: "inline-block" }} />
                <span className="text-xs font-bold tracking-[0.32em]" style={{ color: "#F3B8C6" }}>LEARN &bull; GROW &bull; EXCEL</span>
              </p>
              <h1 className="font-bold mt-5 text-white text-[clamp(2.2rem,4.5vw,4.5rem)] leading-[1.08]" style={{ textShadow: "0 4px 24px rgba(0,0,0,.35)" }}>
                Building a <span style={{ color: "#E75B78" }}>Brighter</span> Future
              </h1>
              <p className="mt-4 font-semibold text-white text-[clamp(1.05rem,1.6vw,1.45rem)] leading-snug">
                Empowering Minds, Shaping Careers, Serving Society
              </p>
              <p className="mt-3 text-[clamp(0.95rem,1.15vw,1.15rem)] leading-relaxed" style={{ color: "rgba(255,255,255,.78)", maxWidth: 560 }}>
                One platform for Junior College, UG and PG: daily-key attendance, dual-run AI evaluation
                with a human review gate, and wing-aware results — every published mark carries its reason.
              </p>
              <div className="gf-row mt-7" style={{ flexWrap: "wrap" }}>
                <a href="#highlights" className="gf-btn-primary nudge rounded-full" style={{ background: "#E75B78", color: "#fff", borderColor: "transparent", padding: ".8rem 1.6rem", boxShadow: "0 12px 28px rgba(231,91,120,.45)" }}>
                  Explore Our College <span className="icon" aria-hidden="true">→</span>
                </a>
                <button onClick={onSignIn} className="gf-btn-ghost rounded-full" style={{ borderColor: "rgba(255,255,255,.55)", color: "#fff", background: "rgba(255,255,255,.08)", padding: ".8rem 1.4rem", backdropFilter: "blur(6px)" }}>Sign in</button>
              </div>
              <div className="gf-row mt-7 flex-wrap" style={{ gap: "0.6rem" }}>
                {["Rubrics you control", "Human review built in", "Institution-isolated data"].map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1.5 rounded-full border"
                    style={{ background: "rgba(255,255,255,.12)", borderColor: "rgba(255,255,255,.3)", color: "#fff", backdropFilter: "blur(6px)" }}
                  >
                    <Icon name="ok" size={13} /> {t}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Institutional highlights (UI-HOME) */}
        <section id="highlights" aria-labelledby="highlights-heading" className="gf-container gf-section">
          <Reveal>
            <div className="text-center" style={{ maxWidth: 680, margin: "0 auto 2.5rem" }}>
              <span className="gf-eyebrow">Institutional Highlights</span>
              <h2 id="highlights-heading" className="text-2xl md:text-3xl font-bold tracking-tight mt-3">Four pillars of the DMSM experience</h2>
            </div>
          </Reveal>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              { img: highlightAcademic, badge: badgeBook, title: "Academic Excellence", desc: "Quality Education Across Disciplines" },
              { img: highlightInfra, badge: badgeBuilding, title: "Modern Infrastructure", desc: "Well-Equipped Campus for Holistic Learning" },
              { img: highlightLife, badge: badgeTrophy, title: "Vibrant Campus Life", desc: "Sports, Cultural & Co-Curricular Activities" },
              { img: highlightResearch, badge: badgeSparkles, title: "Innovation & Research", desc: "Creating Knowledge for a Better Tomorrow" },
            ].map((h) => (
              <Reveal key={h.title}>
                <article className="gf-card is-interactive overflow-hidden relative group" style={{ aspectRatio: "4/5" }}>
                  <div className="gf-img-zoom absolute inset-0">
                    <img src={h.img} alt="" aria-hidden="true" width={960} height={1200} loading="lazy" className="w-full h-full" style={{ objectFit: "cover" }} />
                  </div>
                  <div aria-hidden="true" className="absolute inset-0" style={{ background: "linear-gradient(180deg, transparent 42%, rgba(43,0,10,.88) 100%)" }} />
                  <span className="absolute top-4 left-4 w-11 h-11 rounded-full flex items-center justify-center text-white shadow-lg" style={{ background: "var(--brand)" }} aria-hidden="true">
                    <img src={h.badge} alt="" width={24} height={24} style={{ width: 22, height: 22 }} />
                  </span>
                  <div className="absolute bottom-0 inset-x-0 p-5">
                    <h3 className="text-white text-xl font-bold leading-tight">{h.title}</h3>
                    <p className="text-sm mt-1 leading-relaxed" style={{ color: "rgba(255,255,255,.82)" }}>{h.desc}</p>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

                {/* 3. Stats strip */}
        <section aria-label="Key facts" style={{ background: "var(--surface)", borderTop: "1px solid var(--border)", borderBottom: "1px solid var(--border)" }}>
          <div className="gf-container grid grid-cols-2 lg:grid-cols-4 gap-4" style={{ paddingBlock: "1.75rem" }}>
            <KpiCard label="Independent AI runs" value={<CountUp to={2} suffix="×" />} icon={<Icon name="ai" size={18} />} desc="Every submission is graded twice against your teacher's rubric, keeping both justifications." href="#simulator" linkLabel="See it in the simulator" />
            <KpiCard label="Delta threshold for review" value="Δ > 8" icon={<Icon name="review" size={18} />} desc="When the two runs disagree by more than 8 points, a teacher reviews before anything publishes." href="#features" linkLabel="How review works" />
            <KpiCard label="Attendance rule" value={<CountUp to={75} suffix="%" />} icon={<Icon name="attendance" size={18} />} desc="Daily key/QR marking per subject — below 75% students are flagged to teachers and HODs." href="#simulator" linkLabel="Try the key demo" />
            <KpiCard label="Role dashboards" value={<CountUp to={5} />} icon={<Icon name="users" size={18} />} desc="Student, Teacher, HOD, Admin and T&P Officer — each scoped to only their own work." href="#portals" linkLabel="See the portals" />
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
                <article className="gf-card is-interactive overflow-hidden h-full flex flex-col">
                  <div className="gf-img-zoom" style={{ height: 208, background: "#fff" }}>
                    <img src={w.img} alt={w.imgAlt} width={640} height={420} loading="lazy" style={{ width: "100%", height: "100%", objectFit: w.key === "junior" ? "contain" : "cover", display: "block", padding: w.key === "junior" ? "0.75rem" : 0 }} />
                  </div>
                  <div className="p-5 flex flex-col flex-1">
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
                    <button type="button" className="gf-footer-link text-sm font-semibold mt-auto pt-4 inline-flex items-center gap-1" onClick={() => navigate("/academics")}>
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
                  <div className="relative h-full">
                    <span className="absolute top-3 right-3" style={{ zIndex: 1 }}><Tag>{f.category}</Tag></span>
                    <div className="h-full" onClick={() => navigate("/features")} role="presentation">
                      <FeatureCard icon={<Icon name={f.icon} size={20} />} title={f.title} desc={f.desc} />
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Vision & values (UI-HOME) */}
        <section aria-labelledby="vision-heading" style={{ background: "var(--surface)", borderTop: "1px solid var(--border)", borderBottom: "1px solid var(--border)" }}>
          <div className="gf-container gf-section">
            <Reveal>
              <div className="grid lg:grid-cols-3 gap-10 items-start">
                <div>
                  <h2 id="vision-heading" className="text-2xl md:text-3xl font-bold tracking-tight">Our Vision</h2>
                  <span aria-hidden="true" className="block mt-2.5 rounded-full" style={{ width: 56, height: 4, background: "var(--accent)" }} />
                  <p className="text-sm mt-4 leading-relaxed" style={{ color: "var(--muted)" }}>
                    To nurture knowledge, character and capability across Junior, Undergraduate and
                    Postgraduate studies — serving society through quality, accessible education where
                    every student&apos;s progress is visible, guided and celebrated.
                  </p>
                  <img src={aboutCampus} alt="DMSM college campus building" width={1200} height={800} loading="lazy" className="w-full rounded-2xl mt-6" style={{ aspectRatio: "3/2", objectFit: "cover" }} />
                  <img src={buildingLineart} alt="Line illustration of the DMSM college building" width={1400} height={560} loading="lazy" className="w-full mt-6" style={{ maxHeight: 180, objectFit: "contain" }} />
                </div>
                <div>
                  <h2 className="text-2xl md:text-3xl font-bold tracking-tight">Why Choose Us?</h2>
                  <span aria-hidden="true" className="block mt-2.5 rounded-full" style={{ width: 56, height: 4, background: "var(--accent)" }} />
                  <div className="grid grid-cols-2 gap-3 mt-5">
                    {[
                      { icon: "teachers", label: "Experienced Faculty" },
                      { icon: "results", label: "Proven Academic Record" },
                      { icon: "services", label: "Supportive Environment" },
                      { icon: "placement", label: "Bright Career Opportunities" },
                    ].map((tile) => (
                      <div key={tile.label} className="gf-card p-4 text-center">
                        <span className="inline-flex w-11 h-11 rounded-2xl items-center justify-center mb-2.5" style={{ background: "var(--brand-50)", color: "var(--brand)" }} aria-hidden="true">
                          <Icon name={tile.icon} size={20} />
                        </span>
                        <p className="text-sm font-semibold leading-snug" style={{ color: "var(--text)" }}>{tile.label}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="relative overflow-hidden rounded-3xl p-7 md:p-8 flex flex-col justify-center min-h-[280px]" style={{ background: "linear-gradient(150deg,#6B0F2A 0%,#650018 55%,#8B1538 130%)" }}>
                  <span aria-hidden="true" className="absolute rounded-full border pointer-events-none" style={{ width: 240, height: 240, top: -90, right: -70, borderColor: "rgba(255,255,255,.18)" }} />
                  <span aria-hidden="true" className="absolute rounded-full border pointer-events-none" style={{ width: 150, height: 150, bottom: -60, left: -40, borderColor: "rgba(231,91,120,.4)" }} />
                  <p className="script-font text-white relative" style={{ fontSize: "clamp(1.9rem, 3vw, 2.6rem)", lineHeight: 1.25 }}>
                    Together Towards<br />a Greater Tomorrow
                  </p>
                  <svg viewBox="0 0 240 24" aria-hidden="true" className="relative mt-2" style={{ width: 220, maxWidth: "80%" }}>
                    <path d="M6 14 Q 120 26 234 8" fill="none" stroke="#E75B78" strokeWidth="4" strokeLinecap="round" />
                  </svg>
                  <p className="relative text-sm mt-4" style={{ color: "rgba(255,255,255,.75)" }}>Learn · Grow · Excel — the DMSM way, together.</p>
                </div>
              </div>
            </Reveal>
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
            <div className="relative">
              <div className="gf-step-line hidden lg:block" aria-hidden="true" style={{ position: "absolute", top: 28, left: "14%", right: "14%", height: 2, background: "linear-gradient(90deg, var(--brand), var(--accent))" }} />
              <ol className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 list-none" aria-label="How GradeForge flows">
                {[
                  { icon: "userPlus", title: "Register", text: "Students sign in instantly with their PRN. Teachers and HODs register for approval." },
                  { icon: "userCheck", title: "Get approved & enrolled", text: "Admin/HOD approves staff accounts; students confirm programme and division in onboarding." },
                  { icon: "calendarCheck", title: "Attend, submit, learn", text: "Mark attendance with the daily key or QR, upload assignments and follow live status." },
                  { icon: "sparkles", title: "Evaluated with insights", text: "Dual-run AI grading with reasons per criterion — flagged work waits for teacher review before publishing." },
                ].map((s, i) => (
                  <li key={s.title} className="gf-card is-interactive p-5 text-center relative">
                    <span
                      className="relative z-10 mx-auto w-14 h-14 rounded-full flex items-center justify-center border shadow-sm"
                      style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--brand)" }}
                      aria-hidden="true"
                    >
                      <Icon name={s.icon} size={24} />
                    </span>
                    <span className="block text-[10px] font-bold uppercase tracking-widest mt-3" style={{ color: "var(--accent)" }}>Step {i + 1}</span>
                    <h3 className="font-bold mt-1" style={{ color: "var(--text)" }}>{s.title}</h3>
                    <p className="text-sm mt-1.5 leading-relaxed" style={{ color: "var(--muted)" }}>{s.text}</p>
                  </li>
                ))}
              </ol>
              <p className="text-sm text-center mt-5" style={{ color: "var(--muted)" }}>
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
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 gap-4">
            {PORTALS.map((p) => (
              <Reveal key={p.title}>
                <article className="gf-card is-interactive overflow-hidden h-full flex flex-col">
                  <div className="flex items-center justify-center" style={{ height: 208, padding: "1rem", background: "var(--brand-50)" }}>
                    <img src={p.img} alt={p.alt} width={560} height={360} loading="lazy" style={{ width: "auto", height: "100%", maxWidth: "100%", objectFit: "contain", display: "block" }} />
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
          <div className="gf-container gf-section">
            <Reveal>
              <div className="text-center mb-8">
                <span className="gf-eyebrow">Questions</span>
                <h2 id="faq-heading" className="text-2xl md:text-3xl font-bold tracking-tight mt-3">Frequently asked questions</h2>
              </div>
            </Reveal>
            <Reveal>
              <div className="grid lg:grid-cols-2 gap-4 items-start w-full">
                <Accordion defaultOpen={-1} items={FAQS.filter((_, i) => i % 2 === 0).map((f) => ({ title: f.title, content: <p>{f.content}</p> }))} />
                <Accordion defaultOpen={-1} items={FAQS.filter((_, i) => i % 2 === 1).map((f) => ({ title: f.title, content: <p>{f.content}</p> }))} />
              </div>
            </Reveal>
          </div>
        </section>

        {/* 10. Final CTA */}
        <section aria-labelledby="cta-heading" style={{ background: "linear-gradient(120deg, var(--brand) 0%, var(--brand-600) 70%, #4f46e5 130%)", color: "#fff" }}>
          <div className="gf-container flex flex-col lg:flex-row lg:items-center justify-between gap-6 w-full" style={{ paddingBlock: "3rem" }}>
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-wider font-semibold" style={{ color: "#C7D2FE" }}>DMSM University</p>
              <h2 id="cta-heading" className="text-2xl md:text-3xl font-bold tracking-tight mt-1">Start with your wing today</h2>
              <p className="text-sm mt-2" style={{ color: "#E0E7FF" }}>Students sign in instantly; teacher and HOD accounts are activated after a quick admin approval.</p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0 w-full lg:w-auto lg:ml-auto [&>button]:flex-1 lg:[&>button]:flex-none">
              <button onClick={onRegister} className="gf-btn-primary nudge" style={{ background: "var(--surface)", color: "var(--brand)" }}>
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
