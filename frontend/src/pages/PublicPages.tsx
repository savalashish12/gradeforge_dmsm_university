import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import StaticShell, { type LegalDoc } from "../components/StaticShell";
import {
  Accordion, AlertBanner, Checkbox, EmptyState, ErrorState, FilterChips,
  PageHeader, SegmentedControl, Select, Skeleton, Spinner, WingBadge, useToast,
} from "../components/ui";
import { Icon } from "../lib/icons";
import { useUrlTab } from "../lib/useUrlTab";
import { MAPS_URL, SITE, SOCIAL_LINKS } from "../lib/siteConfig";
import wingJunior from "../assets/maroon/wing-junior.webp";
import wingUg from "../assets/maroon/wing-ug.webp";
import wingPg from "../assets/maroon/wing-pg.webp";
import featurePlacement from "../assets/maroon/feature-placement.webp";
import featureQr from "../assets/maroon/feature-qr-attendance.webp";
import featureReports from "../assets/maroon/feature-alerts.webp";
import featureServices from "../assets/maroon/feature-services.webp";
import pillarAI from "../assets/maroon/feature-ai-evaluation.webp";
import portalAdmin from "../assets/maroon/portal-admin.webp";
import portalFaculty from "../assets/maroon/portal-teacher.webp";
import featureMarks from "../assets/maroon/feature-marks-cgpa.webp";
import featureSyllabus from "../assets/maroon/feature-syllabus.webp";
import featureHumanReview from "../assets/maroon/feature-human-review.webp";
import contactBanner from "../assets/maroon/contact-banner.webp";
import emptySyllabus from "../assets/maroon/empty-syllabus.webp";

export type { LegalDoc };
export type PublicPage = "academics" | "features" | "how" | "contact";

type Props = {
  onHome: () => void;
  onSignIn: () => void;
  onHelp: () => void;
  onLegal: (d: LegalDoc) => void;
  onNavigate: (p: PublicPage) => void;
};

function PublicNav({ current, onNavigate }: { current: PublicPage; onNavigate: (p: PublicPage) => void }) {
  const items: { key: PublicPage; label: string }[] = [
    { key: "academics", label: "Academics" },
    { key: "features", label: "Features" },
    { key: "how", label: "How it works" },
    { key: "contact", label: "Contact" },
  ];
  return (
    <div className="flex gap-2 flex-wrap mb-6">
      {items.map((i) => (
        <button
          key={i.key}
          onClick={() => onNavigate(i.key)}
          aria-current={current === i.key ? "page" : undefined}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition active:scale-[0.98] ${current === i.key ? "text-white border-transparent shadow" : "bg-white"}`}
          style={
            current === i.key
              ? { background: "linear-gradient(135deg,#1E2A78,#31439f)", color: "#fff" }
              : { color: "var(--muted)", borderColor: "var(--border)" }
          }
        >
          {i.label}
        </button>
      ))}
    </div>
  );
}

const PUBLIC_TITLES: Record<PublicPage, string> = {
  academics: "Academics",
  features: "Features",
  how: "How it works",
  contact: "Contact",
};

function Shell({ current, props, children }: { current: PublicPage; props: Props; children: React.ReactNode }) {
  return (
    <StaticShell
      onHome={props.onHome}
      onSignIn={props.onSignIn}
      onHelp={props.onHelp}
      onLegal={props.onLegal}
      breadcrumbs={[{ label: "Home", onClick: props.onHome }, { label: PUBLIC_TITLES[current] }]}
    >
      <div className="gf-container gf-section">
        <PublicNav current={current} onNavigate={props.onNavigate} />
        {children}
      </div>
    </StaticShell>
  );
}

const WING_META = {
  junior: {
    label: "Junior College", icon: "school", img: wingJunior, term: "Annual term",
    grading: "Junior results are percentage- and class-based (Distinction 75%+, First Class 60%+, Second Class 50%+, Pass 35%+).",
  },
  ug: {
    label: "Undergraduate", icon: "courses", img: wingUg, term: "Semester term",
    grading: "UG results use grade points (O to F) with credit-weighted SGPA per semester and CGPA overall.",
  },
  pg: {
    label: "Postgraduate", icon: "landmark", img: wingPg, term: "Semester term",
    grading: "PG results use the same grade-point scale with credit-weighted SGPA per semester and CGPA overall.",
  },
} as const;

export function AcademicsPage(props: Props) {
  const navigate = useNavigate();
  const [wing, setWing] = useUrlTab<string>("/academics", "junior", ["junior", "ug", "pg"]);
  const q = useQuery({ queryKey: ["public-catalog"], queryFn: () => api("/public/catalog") });
  const d: any = q.data;
  const programmes: any[] = d?.programmes ?? [];
  const deptName = (id: string | null) => ((d?.departments ?? []) as any[]).find((x) => x.id === id)?.name ?? "DMSM University";
  const meta = WING_META[wing as keyof typeof WING_META] ?? WING_META.junior;
  const visible = programmes.filter((p) => p.wing === wing);

  return (
    <Shell current="academics" props={props}>
      {/* Hero banner */}
      <div className="gf-hero-art mb-6">
        <div className="grid md:grid-cols-2">
          <div className="p-7 md:p-9 text-white flex flex-col justify-center">
            <span className="gf-eyebrow"><Icon name={meta.icon} size={14} /> {meta.label} · {meta.term}</span>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight mt-3">Academics at DMSM University</h1>
            <p className="text-sm mt-2" style={{ color: "#C7D2FE", lineHeight: 1.7 }}>
              Junior College (annual), Undergraduate and Postgraduate (semester) programmes — pick a wing to explore.
            </p>
          </div>
          <img src={meta.img} alt={`${meta.label} at DMSM University`} width={800} height={500} style={{ width: "100%", height: "100%", minHeight: 220, objectFit: "cover", display: "block" }} />
        </div>
      </div>

      <SegmentedControl
        label="Choose a wing"
        options={[
          { value: "junior", label: "Junior College" },
          { value: "ug", label: "Undergraduate" },
          { value: "pg", label: "Postgraduate" },
        ]}
        value={wing}
        onChange={setWing}
      />

      <div className="grid lg:grid-cols-[1fr_300px] gap-6 mt-6 items-start">
        <div className="space-y-4 min-w-0">
          {/* Overview card */}
          <section className="gf-card p-5" aria-label={`${meta.label} overview`}>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-bold flex items-center gap-2"><Icon name={meta.icon} size={18} /> {meta.label}</h2>
              <WingBadge wing={wing} />
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ background: "var(--brand-50)", color: "var(--brand)" }}>{meta.term}</span>
            </div>
            <p className="text-sm mt-2" style={{ color: "var(--muted)", lineHeight: 1.7 }}>{meta.grading}</p>
            {d?.departments?.length > 0 && (
              <div className="flex gap-2 flex-wrap mt-3">
                {(d.departments ?? []).slice(0, 8).map((dep: any) => (
                  <span key={dep.id} className="text-[11px] font-semibold px-2.5 py-1 rounded-full border" style={{ background: "var(--brand-50)", color: "var(--brand)", borderColor: "var(--border)" }}>
                    {dep.name}{dep.code ? ` · ${dep.code}` : ""}
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Programme grid */}
          {q.isLoading && (
            <div className="grid md:grid-cols-2 gap-3" aria-label="Loading programmes">
              <Skeleton variant="card" /><Skeleton variant="card" />
            </div>
          )}
          {q.isError && (
            <ErrorState
              title="Could not load the catalogue"
              message="Programmes could not be loaded right now."
              onRetry={() => q.refetch()}
            />
          )}
          {!q.isLoading && !q.isError && visible.length === 0 && (
            <EmptyState
              title="No programmes yet"
              hint={`No ${meta.label} programmes are listed right now. Please check back soon.`}
              illustration={<img src={emptySyllabus} alt="" width={600} height={450} loading="lazy" style={{ height: 110, width: "auto", maxWidth: "100%", objectFit: "contain" }} />}
            />
          )}
          <div className="grid md:grid-cols-2 gap-3">
            {visible.map((p: any) => (
              <article key={p.id} className="gf-card is-interactive p-5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{p.name}</h3>
                  <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded border shrink-0" style={{ borderColor: "var(--border)", color: "var(--brand)", background: "var(--brand-50)" }}>{p.code}</span>
                </div>
                <dl className="text-sm mt-3 space-y-1.5" style={{ color: "var(--muted)" }}>
                  <div className="flex items-center gap-2"><Icon name="departments" size={14} /> {deptName(p.department_id)}</div>
                  <div className="flex items-center gap-2"><Icon name="years" size={14} /> {p.term_type === "annual" ? "Annual term" : "Semester term"}{p.duration_years ? ` · ${p.duration_years} years` : ""}</div>
                  {typeof p.subject_count === "number" && (
                    <div className="flex items-center gap-2"><Icon name="subjects" size={14} /> {p.subject_count} subjects</div>
                  )}
                </dl>
                <button type="button" className="gf-footer-link text-sm font-semibold mt-4 inline-flex items-center gap-1" onClick={() => props.onNavigate("contact")}>
                  How admission works <Icon name="arrowRight" size={14} />
                </button>
              </article>
            ))}
          </div>
        </div>

        {/* Sticky apply / help column */}
        <aside className="space-y-4 lg:sticky lg:top-24" aria-label="Apply and help">
          <div className="gf-card p-5">
            <h2 className="font-bold">Apply / Register</h2>
            <p className="text-sm mt-2" style={{ color: "var(--muted)", lineHeight: 1.65 }}>
              Create your account to join {meta.label}. Students sign in instantly; staff accounts are
              activated after approval.
            </p>
            <button type="button" className="gf-btn-primary nudge w-full justify-center mt-4" onClick={() => navigate("/register")}>
              Register <span className="icon" aria-hidden="true">→</span>
            </button>
            <button type="button" className="gf-btn-ghost w-full justify-center mt-2" onClick={props.onSignIn}>
              Sign in
            </button>
          </div>
          <div className="gf-card p-5">
            <h2 className="font-bold flex items-center gap-2"><Icon name="helpdesk" size={17} /> Need help choosing?</h2>
            <p className="text-sm mt-2" style={{ color: "var(--muted)" }}>Talk to the helpdesk or browse the guides before you apply.</p>
            <div className="flex gap-2 mt-3 flex-wrap">
              <button type="button" className="gf-btn-ghost" onClick={props.onHelp}>Open Help</button>
              <button type="button" className="gf-btn-ghost" onClick={() => props.onNavigate("contact")}>Contact</button>
            </div>
          </div>
        </aside>
      </div>
    </Shell>
  );
}

type FeatureRow = {
  icon: string; title: string; desc: string; bullets: string[]; roles: string[]; img: string; alt: string; imgFirst: boolean;
};

const FEATURE_ROWS: FeatureRow[] = [
  {
    icon: "ai", title: "AI evaluation with human review",
    desc: "Rubric-based dual-pass AI grading (Groq Llama 3.3) with a mandatory human gate when runs disagree.",
    bullets: ["Every criterion scored twice, with justifications kept", "Delta over 8 escalates to a teacher review queue", "Published results show per-criterion reasons"],
    roles: ["Student", "Teacher"], img: pillarAI, alt: "AI evaluation scanning a document illustration", imgFirst: true,
  },
  {
    icon: "attendance", title: "Attendance — key & QR",
    desc: "Short-lived entry/exit keys plus rotating QR attendance, with manual-mark audit and screenshot-free records.",
    bullets: ["6-character keys valid for 2 minutes, ENTRY and EXIT separately", "Rotating QR tokens for fast classroom check-in", "75% rule flags students to teachers and HODs"],
    roles: ["Student", "Teacher"], img: featureQr, alt: "QR attendance illustration", imgFirst: false,
  },
  {
    icon: "gradebook", title: "Marks, SGPA & CGPA",
    desc: "Weighted mark components behind a publish gate, ending in wing-aware SGPA/CGPA and backlog tracking.",
    bullets: ["Junior: percentage + class; UG/PG: grade points + SGPA", "Students see marks only after publishing", "Downloadable grade cards and progress reports"],
    roles: ["Student", "Teacher", "HOD"], img: featureMarks, alt: "Marks and CGPA illustration", imgFirst: true,
  },
  {
    icon: "alerts", title: "Alerts & reports",
    desc: "Early warnings for low attendance, marks or composite scores — in-app, with optional email digests.",
    bullets: ["Threshold-based alerts for students, teachers and guardians", "Progress-report PDFs with marks, attendance and AI summary", "Verifiable issued documents at /verify/:code"],
    roles: ["Student", "Teacher", "HOD", "Admin"], img: featureReports, alt: "Reports and verification illustration", imgFirst: false,
  },
  {
    icon: "placement", title: "Placement cell",
    desc: "Eligibility shortlisting by CGPA, backlogs, attendance and batch — with drive-wise applications.",
    bullets: ["Role-based dashboards for the T&P officer", "Eligible / applied / shortlisted pipeline per drive", "Placement statistics by company and programme"],
    roles: ["Student", "T&P"], img: featurePlacement, alt: "Placement cell illustration", imgFirst: true,
  },
  {
    icon: "services", title: "Services portal & verification",
    desc: "Bonafide, NOC and character-certificate requests flowing HOD → admin, ending in verifiable PDFs.",
    bullets: ["Student document uploads with verification states", "SLA-tracked stages and reminders", "Issued PDFs verifiable by anyone with the code"],
    roles: ["Student", "HOD", "Admin"], img: featureServices, alt: "Services portal illustration", imgFirst: false,
  },
  {
    icon: "helpdesk", title: "Helpdesk",
    desc: "Category-routed support tickets with SLA timers, internal notes and post-resolution ratings.",
    bullets: ["Raises from any dashboard, tracked to resolution", "Staff queue with assignment and internal notes", "Ratings feed service quality"],
    roles: ["Student", "Teacher", "HOD", "Admin", "T&P"], img: portalFaculty, alt: "Support and helpdesk illustration", imgFirst: true,
  },
  {
    icon: "security", title: "Security & audit",
    desc: "Role-scoped access on every query, approval workflows for staff, and a full audit trail.",
    bullets: ["Approvals, deactivations, publishes and revokes are audited", "Login/register rate limits and password policy", "2FA, email verification and session controls"],
    roles: ["Admin", "HOD"], img: portalAdmin, alt: "Admin security overview after sign-in", imgFirst: false,
  },
];

const ROLE_FILTERS = [
  { value: "All", label: "All" },
  { value: "Student", label: "Student" },
  { value: "Teacher", label: "Teacher" },
  { value: "HOD", label: "HOD" },
  { value: "Admin", label: "Admin" },
  { value: "T&P", label: "T&P" },
];

export function FeaturesPage(props: Props) {
  const navigate = useNavigate();
  const [roleFilter, setRoleFilter] = useState<string[]>([]);
  const rows = FEATURE_ROWS.filter((r) => roleFilter.length === 0 || r.roles.some((x) => roleFilter.includes(x)));

  return (
    <Shell current="features" props={props}>
      <PageHeader
        title="Features"
        subtitle="One campus suite for evaluation, attendance, results and student services at DMSM University. Everything listed here is built and live."
      />
      <div className="mt-5">
        <FilterChips
          label="Filter features by role"
          options={ROLE_FILTERS}
          values={roleFilter}
          onToggle={(v) => setRoleFilter((cur) => (v === "All" ? [] : cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]))}
        />
      </div>

      <div className="space-y-10 mt-8">
        {rows.map((r) => (
          <article key={r.title} className="grid md:grid-cols-2 gap-6 items-center">
            <div className={`gf-img-zoom gf-card overflow-hidden ${r.imgFirst ? "" : "md:order-2"}`}>
              <img src={r.img} alt={r.alt} width={720} height={460} loading="lazy" style={{ width: "100%", aspectRatio: "16/10", objectFit: "cover", display: "block" }} />
            </div>
            <div className={r.imgFirst ? "" : "md:order-1"}>
              <span className="inline-flex w-10 h-10 rounded-xl items-center justify-center mb-3" style={{ background: "var(--brand-50)", color: "var(--brand)" }} aria-hidden="true">
                <Icon name={r.icon} size={20} />
              </span>
              <h2 className="text-xl font-bold">{r.title}</h2>
              <p className="text-sm mt-2" style={{ color: "var(--muted)", lineHeight: 1.7 }}>{r.desc}</p>
              <ul className="mt-3 space-y-1.5 text-sm" style={{ color: "var(--muted)" }}>
                {r.bullets.map((b) => (
                  <li key={b} className="flex gap-2"><Icon name="ok" size={15} className="shrink-0 mt-0.5" /> {b}</li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-1.5 mt-4" aria-label="Who uses this">
                {r.roles.map((role) => (
                  <span key={role} className="text-[11px] font-semibold px-2 py-0.5 rounded-full border" style={{ borderColor: "var(--border)", background: "var(--brand-50)", color: "var(--brand)" }}>{role}</span>
                ))}
              </div>
              <button type="button" className="gf-footer-link text-sm font-semibold mt-4 inline-flex items-center gap-1" onClick={() => props.onNavigate("how")}>
                See how it works <Icon name="arrowRight" size={14} />
              </button>
            </div>
          </article>
        ))}
        {rows.length === 0 && (
          <EmptyState title="No features for this role filter" hint="Try selecting a different role, or clear the filter." icon={<Icon name="search" size={36} />} />
        )}
      </div>

      {/* Comparison table */}
      <section className="mt-14" aria-labelledby="compare-heading">
        <h2 id="compare-heading" className="text-xl font-bold">Manual process vs GradeForge</h2>
        <div className="gf-card overflow-hidden mt-4">
          <div className="overflow-x-auto">
            <table className="gf-table w-full text-sm min-w-[560px]">
              <thead>
                <tr style={{ background: "var(--brand-50)", color: "var(--brand)" }}>
                  <th className="p-3 text-left font-semibold">Daily task</th>
                  <th className="p-3 text-left font-semibold">Manual way</th>
                  <th className="p-3 text-left font-semibold">With GradeForge</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["Attendance", "Paper register, totals counted by hand", "Key/QR check-in with automatic subject-wise percentages"],
                  ["Grading assignments", "One reading per answer, no second opinion", "Dual-run AI scoring; Δ > 8 waits for a teacher"],
                  ["Results & SGPA", "Spreadsheet math, errors found late", "Publish-gated gradebook with computed SGPA/CGPA and backlogs"],
                  ["Certificates", "Visit office, wait days, photocopies", "Online request, HOD approval, verifiable PDF"],
                ].map(([task, manual, gf]) => (
                  <tr key={task} className="border-t" style={{ borderColor: "var(--border)" }}>
                    <td className="p-3 font-semibold">{task}</td>
                    <td className="p-3" style={{ color: "var(--muted)" }}>{manual}</td>
                    <td className="p-3">{gf}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="mt-12 rounded-2xl p-7 text-white flex flex-wrap items-center justify-between gap-4" style={{ background: "linear-gradient(120deg, var(--brand), var(--brand-600) 70%, #4f46e5 130%)" }} aria-labelledby="features-cta">
        <div>
          <h2 id="features-cta" className="text-xl font-bold">See it on your own wing</h2>
          <p className="text-sm mt-1" style={{ color: "#C7D2FE" }}>Students start instantly. Staff accounts activate after approval.</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button type="button" className="gf-btn-primary nudge" style={{ background: "var(--surface)", color: "var(--brand)" }} onClick={() => navigate("/register")}>Register <span className="icon" aria-hidden="true">→</span></button>
          <button type="button" className="gf-btn-ghost" style={{ borderColor: "rgba(255,255,255,.5)", color: "#fff", background: "transparent" }} onClick={props.onSignIn}>Sign in</button>
        </div>
      </section>
    </Shell>
  );
}

const ROLE_FLOWS: Record<string, { icon: string; title: string; text: string }[]> = {
  student: [
    { icon: "userPlus", title: "Register and sign in", text: "Create your account with your PRN, pick your programme during onboarding, and you are active right away." },
    { icon: "calendarCheck", title: "Mark attendance", text: "Enter the 2-minute class key (or scan the QR) at session start; do the same for the exit session." },
    { icon: "upload", title: "Submit assignments", text: "Upload PDF/DOCX before the deadline and watch the live stepper: Queued → AI Evaluation → Consistency Check." },
    { icon: "sparkles", title: "See explained results", text: "Once published, open My Results for per-criterion scores and justifications — and Marks for your SGPA/CGPA." },
    { icon: "services", title: "Use services and placement", text: "Raise bonafide/NOC requests, track them to a verifiable PDF, and apply to placement drives you are eligible for." },
  ],
  teacher: [
    { icon: "userPlus", title: "Register and get approved", text: "Staff accounts start pending; after approval you can sign in and see only your subjects." },
    { icon: "rubrics", title: "Set rubrics and assignments", text: "Build rubrics whose weights total 100%, then create assignments — students get notified instantly." },
    { icon: "attendance", title: "Take attendance", text: "Start ENTRY/EXIT sessions, project the key or QR, watch the live marked count, export the register as CSV." },
    { icon: "review", title: "Review flagged evaluations", text: "Dual-run disagreements beyond Δ 8 land in your review queue — accept, edit or reject per criterion, then publish." },
    { icon: "gradebook", title: "Enter marks and publish", text: "Gradebook components are publish-gated per subject; students see Junior class or UG/PG SGPA only after you publish." },
  ],
  hod: [
    { icon: "departments", title: "Set up the institute", text: "Departments, programmes (with wings), terms, divisions, subjects and enrollments live under Institute Setup." },
    { icon: "approvals", title: "Approve staff", text: "Pending teacher registrations from your department wait in Approvals — one click activates the account." },
    { icon: "analytics", title: "Watch department health", text: "Result Analysis, alerts and flagged-student views show attendance and marks pressure early." },
    { icon: "services", title: "Clear the services inbox", text: "Student certificate requests arrive with SLA tracking; approve to issue a verifiable PDF." },
    { icon: "users", title: "Support your teachers", text: "The Teachers view lists subjects, divisions and pending reviews across the department." },
  ],
  admin: [
    { icon: "structure", title: "Own the university structure", text: "The structure tree shows wings → departments → programmes → terms → divisions with counts." },
    { icon: "approvals", title: "Approvals and users", text: "Approve any pending staff registration; manage every account's role, activation and department." },
    { icon: "security", title: "Audit everything sensitive", text: "Approvals, deactivations, publishes, revokes and manual attendance are written to the audit log." },
    { icon: "health", title: "Watch system health", text: "API/DB/AI status, queue depth and recent errors from one place." },
    { icon: "services", title: "Run services and helpdesk", text: "Final service-quota approvals and the institute-wide support queue." },
  ],
  tp: [
    { icon: "companies", title: "Add companies", text: "Register hiring companies with sector and contact details." },
    { icon: "drives", title: "Create drives with criteria", text: "Set programmes, wings, minimum CGPA, max backlogs, minimum attendance and batch year per drive." },
    { icon: "users", title: "Shortlist eligible students", text: "Eligible lists compute from live marks and attendance; bulk-shortlist with one action." },
    { icon: "placements", title: "Track applications to offers", text: "Applied → shortlisted → interviewed → selected, with placement statistics by company and programme." },
  ],
};

const ROLE_DAYS: Record<string, [string, string][]> = {
  student: [["08:55", "Enter the morning key in class"], ["16:40", "Upload today's assignment before the deadline"], ["19:30", "Check published feedback and your SGPA"]],
  teacher: [["08:50", "Start the ENTRY attendance session"], ["10:15", "Clear flagged evaluations in the review queue"], ["15:00", "Enter internal marks and publish the subject"]],
  hod: [["09:30", "Clear pending approvals and services inbox"], ["11:00", "Review flagged students and department analytics"], ["16:00", "Check teacher workloads for next term"]],
  admin: [["09:00", "Check system health and overnight audit events"], ["12:00", "Approve pending staff registrations"], ["17:00", "Review services queue and helpdesk SLA"]],
  tp: [["10:00", "Publish a new drive with eligibility criteria"], ["14:00", "Review eligible lists and shortlist"], ["16:30", "Export placement statistics for the office"]],
};

function PipelineDiagram() {
  const nodes = [
    { x: 8, label: "Upload", sub: "PDF / DOCX" },
    { x: 158, label: "Run 1", sub: "AI grading" },
    { x: 308, label: "Run 2", sub: "AI grading" },
    { x: 458, label: "Consistency", sub: "Δ check" },
  ];
  return (
    <svg viewBox="0 0 720 176" className="w-full" role="img" aria-label="AI evaluation pipeline: Upload, Run 1, Run 2, Consistency check, then auto-publish or teacher review">
      {nodes.map((n, i) => (
        <g key={n.label}>
          <rect x={n.x} y={38} width={128} height={52} rx={12} fill="var(--surface)" stroke="var(--brand)" strokeWidth="1.5" className="gf-fade-in" style={{ animationDelay: `${i * 160}ms` }} />
          <text x={n.x + 64} y={62} textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--text)">{n.label}</text>
          <text x={n.x + 64} y={79} textAnchor="middle" fontSize="10.5" fill="var(--muted)">{n.sub}</text>
          {i < nodes.length - 1 && (
            <path d={`M ${n.x + 128} 64 L ${nodes[i + 1].x - 6} 64`} stroke="var(--accent)" strokeWidth="2.5" fill="none" markerEnd="url(#gf-arrow)" className="gf-pipe-path" style={{ animationDelay: `${i * 160 + 100}ms` }} />
          )}
        </g>
      ))}
      <path d="M 586 64 L 640 64 L 640 108" stroke="var(--ok)" strokeWidth="2" fill="none" markerEnd="url(#gf-arrow)" className="gf-pipe-path" style={{ animationDelay: "700ms" }} />
      <path d="M 586 64 L 640 64 L 640 148" stroke="var(--warn)" strokeWidth="2" fill="none" markerEnd="url(#gf-arrow)" className="gf-pipe-path" style={{ animationDelay: "850ms" }} />
      <rect x={558} y={96} width={154} height={30} rx={9} fill="var(--brand-50)" stroke="var(--ok)" className="gf-fade-in" style={{ animationDelay: "750ms" }} />
      <text x={635} y={115} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--ok)">Auto-publish</text>
      <rect x={558} y={136} width={154} height={30} rx={9} fill="var(--surface)" stroke="var(--warn)" className="gf-fade-in" style={{ animationDelay: "900ms" }} />
      <text x={635} y={155} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--warn)">Teacher review</text>
      <defs>
        <marker id="gf-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="context-stroke" />
        </marker>
      </defs>
    </svg>
  );
}

const HOW_ROLES = [
  { key: "student", label: "Student" },
  { key: "teacher", label: "Teacher" },
  { key: "hod", label: "HOD" },
  { key: "admin", label: "Admin" },
  { key: "tp", label: "T&P Officer" },
] as const;

export function HowItWorksPage(props: Props) {
  const [role, setRole] = useState<string>("student");
  const steps = ROLE_FLOWS[role] ?? ROLE_FLOWS.student;
  const day = ROLE_DAYS[role] ?? ROLE_DAYS.student;

  return (
    <Shell current="how" props={props}>
      <PageHeader
        title="How it works"
        subtitle="Pick your role — here is the exact flow inside GradeForge, no marketing fluff."
        actions={
          <SegmentedControl
            label="Choose your role"
            options={HOW_ROLES.map((r) => ({ value: r.key, label: r.label }))}
            value={role}
            onChange={setRole}
          />
        }
      />

      <div className="grid lg:grid-cols-[1fr_320px] gap-6 mt-6 items-start">
        <ol className="relative space-y-0" aria-label={`${role} steps`}>
          <span className="gf-step-line absolute left-[19px] top-2 bottom-2 w-0.5" style={{ background: "linear-gradient(180deg, var(--brand), var(--accent))" }} aria-hidden="true" />
          {steps.map((s, i) => (
            <li key={s.title} className="relative flex gap-4 pb-6 last:pb-0">
              <span
                className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 border shadow-sm"
                style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--brand)", zIndex: 1 }}
                aria-hidden="true"
              >
                <Icon name={s.icon} size={18} />
              </span>
              <div className="gf-card p-4 flex-1">
                <h2 className="font-semibold text-sm">
                  <span style={{ color: "var(--muted)" }}>Step {i + 1} · </span>{s.title}
                </h2>
                <p className="text-sm mt-1" style={{ color: "var(--muted)", lineHeight: 1.65 }}>{s.text}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="space-y-4 lg:sticky lg:top-24">
          <section className="gf-card p-5" aria-label="Typical day">
            <h2 className="font-bold flex items-center gap-2"><Icon name="calendarCheck" size={17} /> A typical day</h2>
            <img src={featureSyllabus} alt="Open syllabus book illustration" width={800} height={600} loading="lazy" className="w-full rounded-xl mt-3" style={{ aspectRatio: "4/3", objectFit: "cover" }} />
            <ol className="mt-4 space-y-3">
              {day.map(([time, text]) => (
                <li key={time} className="flex gap-3 text-sm">
                  <span className="font-mono font-bold shrink-0" style={{ color: "var(--brand)" }}>{time}</span>
                  <span style={{ color: "var(--muted)" }}>{text}</span>
                </li>
              ))}
            </ol>
          </section>
          <section className="gf-card p-5" aria-label="Get started">
            <h2 className="font-bold">Ready when you are</h2>
            <p className="text-sm mt-1.5" style={{ color: "var(--muted)" }}>Sign in with your role account, or register — students start instantly.</p>
            <button type="button" className="gf-btn-primary nudge w-full justify-center mt-4" onClick={props.onSignIn}>
              Sign in <span className="icon" aria-hidden="true">→</span>
            </button>
          </section>
        </div>
      </div>

      <section className="gf-card p-6 mt-10" aria-labelledby="pipeline-heading">
        <h2 id="pipeline-heading" className="text-lg font-bold">AI evaluation pipeline</h2>
        <p className="text-sm mt-1 mb-4" style={{ color: "var(--muted)" }}>
          Upload → two independent AI runs → consistency check.agree within Δ 8 and it publishes with reasons;
          disagree and a teacher adjudicates first.
        </p>
        <div className="grid lg:grid-cols-[1fr_300px] gap-5 items-center"><PipelineDiagram /><img src={featureHumanReview} alt="Teacher reviewing AI score cards illustration" width={800} height={600} loading="lazy" className="w-full rounded-xl hidden lg:block" style={{ aspectRatio: "4/3", objectFit: "cover" }} /></div>
      </section>
    </Shell>
  );
}

const CONTACT_INFO = [
  { icon: "mapPin", title: "Address", value: SITE.address },
  { icon: "phone", title: "Phone", value: SITE.helpdeskPhone || "Shared on your helpdesk ticket" },
  { icon: "mail", title: "Email", value: SITE.helpdeskEmail },
];

export function ContactPage(props: Props) {
  const toast = useToast();
  const [form, setForm] = useState({ name: "", email: "", role: "Student", subject: "", message: "", website: "" });
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [bannerError, setBannerError] = useState("");

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.show(`${label} copied to clipboard`, "success");
    } catch {
      toast.show("Copy failed — select and copy manually");
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = "Please enter your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errs.email = "Enter a valid email address.";
    if (!form.subject.trim()) errs.subject = "Please add a subject.";
    if (form.message.trim().length < 10) errs.message = "Please write at least a short message (10+ characters).";
    if (!consent) errs.consent = "Please confirm we may contact you about this message.";
    setErrors(errs);
    setBannerError("");
    if (Object.keys(errs).length > 0) return;

    setBusy(true);
    try {
      await api("/public/contact", undefined, {
        method: "POST",
        body: JSON.stringify({
          name: form.name.trim(), email: form.email.trim(), role: form.role,
          subject: form.subject.trim(), message: form.message.trim(), website: form.website || undefined,
        }),
      });
      setSent(true);
      toast.show("Message sent — we usually reply within a working day.", "success");
    } catch {
      setBannerError("Your message could not be sent right now. Please retry in a moment.");
    } finally {
      setBusy(false);
    }
  }

  const field = (id: string, label: string, control: React.ReactNode) => (
    <div>
      <label htmlFor={id} className="block text-sm font-medium mb-1.5" style={{ color: "var(--text)" }}>{label}</label>
      {control}
      {errors[id] && (
        <p role="alert" className="text-xs font-medium mt-1.5" style={{ color: "var(--danger)" }}>{errors[id]}</p>
      )}
    </div>
  );

  return (
    <Shell current="contact" props={props}>
      {/* Banner (gradient stand-in; no stock photo is claimed) */}
      <div className="relative overflow-hidden rounded-2xl p-7 md:p-9 text-white mb-8">
        <img src={contactBanner} alt="College front office" width={1600} height={500} className="absolute inset-0 w-full h-full" style={{ objectFit: "cover" }} />
        <div aria-hidden="true" className="absolute inset-0" style={{ background: "linear-gradient(100deg, rgba(101,0,24,.92) 0%, rgba(101,0,24,.68) 55%, rgba(101,0,24,.28) 100%)" }} />
        <div className="relative">
        <span className="gf-eyebrow"><Icon name="mail" size={14} /> Contact</span>
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight mt-3">Talk to the right cell, first time</h1>
        <p className="text-sm mt-2" style={{ color: "rgba(255,255,255,.88)", maxWidth: 560, lineHeight: 1.7 }}>
          Use the form for anything public (admissions, documents, corrections) — signed-in users can also raise a tracked helpdesk ticket.
        </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-8 items-start">
        {/* Left: contact cards + hours + FAQ */}
        <div className="space-y-4">
          {CONTACT_INFO.map((c) => (
            <button
              key={c.title}
              type="button"
              onClick={() => copyText(c.value, c.title)}
              className="gf-card is-interactive w-full text-left p-4 flex items-center gap-3"
              aria-label={`Copy ${c.title}: ${c.value}`}
            >
              <span className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: "var(--brand-50)", color: "var(--brand)" }} aria-hidden="true">
                <Icon name={c.icon} size={18} />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-xs font-bold uppercase tracking-wide" style={{ color: "var(--muted)" }}>{c.title}</span>
                <span className="block text-sm font-medium truncate" style={{ color: "var(--text)" }}>{c.value}</span>
              </span>
              <Icon name="copy" size={15} />
              <span className="sr-only">Click to copy</span>
            </button>
          ))}

          <section className="gf-card p-5" aria-label="Office hours">
            <h2 className="font-bold flex items-center gap-2"><Icon name="years" size={17} /> Office hours</h2>
            {SITE.officeHours ? (
              <table className="w-full text-sm mt-3">
                <tbody>
                  {SITE.officeHours.split(";").map((row) => {
                    const [d, h] = row.split(":").map((s) => s?.trim());
                    return (
                      <tr key={row} className="border-t" style={{ borderColor: "var(--border)" }}>
                        <td className="py-2 font-medium">{d}</td>
                        <td className="py-2 text-right" style={{ color: "var(--muted)" }}>{h}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <p className="text-sm mt-2" style={{ color: "var(--muted)" }}>
                The university office hours are shared with your first helpdesk reply. Email answers usually arrive within one working day.
              </p>
            )}
            <a href={MAPS_URL} target="_blank" rel="noreferrer noopener" className="gf-footer-link text-sm font-semibold inline-flex items-center gap-1 mt-3">
              <Icon name="mapPin" size={14} /> Open in Maps
            </a>
            {SOCIAL_LINKS.length > 0 && (
              <div className="flex gap-2 mt-4">
                {SOCIAL_LINKS.map((s) => (
                  <a key={s.key} href={s.url} target="_blank" rel="noreferrer noopener" aria-label={s.label} className="gf-social">
                    <Icon name={s.key} size={17} />
                  </a>
                ))}
              </div>
            )}
          </section>

          <section aria-label="Quick answers">
            <h2 className="font-bold mb-3">Need a quick answer?</h2>
            <Accordion items={[
              { title: "How do I verify an issued document?", content: <>Open <button type="button" className="gf-footer-link font-semibold" onClick={() => props.onNavigate("contact")}>Verify a document</button> from the footer, or use the code printed on any GradeForge PDF.</> },
              { title: "My staff account is pending — what now?", content: "An admin or your HOD needs to approve it from Approvals. Raise a ticket from the dashboard after approval, or message us here with your employee ID." },
              { title: "Where are the detailed guides?", content: <button type="button" className="gf-footer-link font-semibold" onClick={props.onHelp}>Open the Help centre</button> },
            ]} />
          </section>
        </div>

        {/* Right: form */}
        <section className="gf-card p-6 lg:sticky lg:top-24" aria-label="Contact form">
          {sent ? (
            <div className="text-center py-8">
              <span className="inline-flex w-16 h-16 rounded-full items-center justify-center mb-4" style={{ background: "color-mix(in srgb, var(--ok) 14%, transparent)", color: "var(--ok)" }} aria-hidden="true">
                <Icon name="ok" size={30} />
              </span>
              <h2 className="text-xl font-bold">Message sent</h2>
              <p className="text-sm mt-2" style={{ color: "var(--muted)" }}>
                Thanks, {form.name.split(" ")[0]}. We usually reply to {form.email} within one working day.
              </p>
              <button
                type="button"
                className="gf-btn-ghost mt-5"
                onClick={() => { setSent(false); setForm({ name: "", email: "", role: "Student", subject: "", message: "", website: "" }); setConsent(false); }}
              >
                Send another message
              </button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="space-y-4">
              <h2 className="text-lg font-bold">Send us a message</h2>
              {bannerError && (
                <AlertBanner
                  tone="error"
                  title="Could not send your message"
                  message={bannerError}
                />
              )}
              {field("name", "Your name", (
                <input id="name" className={`gf-input w-full ${errors.name ? "is-invalid" : ""}`} style={{ padding: ".6rem .8rem" }} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Full name" autoComplete="name" aria-invalid={Boolean(errors.name)} />
              ))}
              {field("email", "Email address", (
                <input id="email" type="email" className={`gf-input w-full ${errors.email ? "is-invalid" : ""}`} style={{ padding: ".6rem .8rem" }} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@dmsm.edu" autoComplete="email" aria-invalid={Boolean(errors.email)} />
              ))}
              <Select
                label="You are a"
                value={form.role}
                onChange={(v) => setForm({ ...form, role: v })}
                options={["Student", "Teacher", "HOD", "Admin", "T&P Officer", "Other"].map((r) => ({ value: r, label: r }))}
                className="w-full"
              />
              {field("subject", "Subject", (
                <input id="subject" className={`gf-input w-full ${errors.subject ? "is-invalid" : ""}`} style={{ padding: ".6rem .8rem" }} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="e.g. Correction in my name on certificate" aria-invalid={Boolean(errors.subject)} />
              ))}
              <div>
                <label htmlFor="message" className="block text-sm font-medium mb-1.5" style={{ color: "var(--text)" }}>Message</label>
                <textarea
                  id="message"
                  rows={5}
                  maxLength={5000}
                  className={`gf-input w-full ${errors.message ? "is-invalid" : ""}`}
                  style={{ padding: ".6rem .8rem", resize: "vertical" }}
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  placeholder="Write your message…"
                  aria-invalid={Boolean(errors.message)}
                  aria-describedby="gf-contact-count"
                />
                <div className="flex justify-between mt-1">
                  {errors.message ? <span role="alert" className="text-xs font-medium" style={{ color: "var(--danger)" }}>{errors.message}</span> : <span />}
                  <span id="gf-contact-count" className="text-[11px] ml-auto" style={{ color: "var(--muted)" }}>{form.message.length} / 5000</span>
                </div>
              </div>
              {/* Honeypot: hidden from people, tempting to bots */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="gf-website">Website</label>
                <input id="gf-website" name="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
              </div>
              <div>
                <Checkbox label="I agree to be contacted about this message by email." checked={consent} onChange={setConsent} />
                {errors.consent && <p role="alert" className="text-xs font-medium mt-1.5" style={{ color: "var(--danger)" }}>{errors.consent}</p>}
              </div>
              <button type="submit" disabled={busy} className="gf-btn-primary nudge w-full justify-center">
                {busy ? <Spinner size={16} /> : null} {busy ? "Sending…" : "Send message"} <span className="icon" aria-hidden="true">→</span>
              </button>
              <p className="text-[11px] text-center" style={{ color: "var(--muted)" }}>
                Signed-in users get tracked replies in the Helpdesk instead.
              </p>
            </form>
          )}
        </section>
      </div>
      {toast.node}
    </Shell>
  );
}
