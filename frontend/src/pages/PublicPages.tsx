import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import StaticShell, { type LegalDoc } from "../components/StaticShell";
import { WingBadge } from "../components/ui";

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
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${current === i.key ? "bg-blue-600 text-white border-blue-600" : "bg-white text-gray-600"}`}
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
      <div className="gf-container gf-section" style={{ maxWidth: 980 }}>
        <PublicNav current={current} onNavigate={props.onNavigate} />
        {children}
      </div>
    </StaticShell>
  );
}

export function AcademicsPage(props: Props) {
  const q = useQuery({ queryKey: ["public-catalog"], queryFn: () => api("/public/catalog") });
  const d: any = q.data;
  const programmes: any[] = d?.programmes ?? [];
  const byWing = (w: string) => programmes.filter((p: any) => p.wing === w);
  return (
    <Shell current="academics" props={props}>
      <h1 className="text-2xl font-bold text-gray-900">Academics</h1>
      <p className="text-sm text-gray-500 mt-1">
        Dakshin Maharashtra Shikshan Mandal University offers Junior College (annual), Undergraduate and Postgraduate programmes.
      </p>
      {q.isLoading && <p className="text-sm text-gray-400 mt-6">Loading programmes…</p>}
      {q.isError && <p className="text-sm text-red-600 mt-6">Could not load the catalogue right now.</p>}
      {d && (
        <>
          <div className="flex gap-2 flex-wrap mt-5">
            {(d.departments ?? []).map((dep: any) => (
              <span key={dep.id} className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                {dep.name}{dep.code ? ` · ${dep.code}` : ""}
              </span>
            ))}
          </div>
          {(["junior", "ug", "pg"] as const).map((w) => (
            <section key={w} className="mt-6">
              <h2 className="text-sm font-semibold text-gray-800 flex items-center gap-2">
                <WingBadge wing={w} />
                <span className="text-gray-400 font-normal">{w === "junior" ? "Annual term" : "Semester term"}</span>
              </h2>
              {byWing(w).length === 0 ? (
                <p className="text-xs text-gray-400 mt-2">No programmes listed yet.</p>
              ) : (
                <div className="grid md:grid-cols-2 gap-3 mt-2">
                  {byWing(w).map((p: any) => (
                    <div key={p.id} className="bg-white border rounded-xl p-4 shadow-xs">
                      <div className="font-semibold text-gray-900">{p.name}</div>
                      <div className="text-[11px] text-gray-500 mt-0.5">{p.code ?? ""} · {p.term_type}</div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ))}
        </>
      )}
    </Shell>
  );
}

const FEATURES = [
  ["AI-graded assignments", "Rubric-based dual-pass AI grading with a human review gate before publishing."],
  ["Attendance — key & QR", "Short-lived entry keys plus rotating QR attendance with manual correction audit."],
  ["Marks, SGPA & CGPA", "Weighted components, publish gate, credit-weighted SGPA/CGPA and backlog tracking per wing."],
  ["Early-warning alerts", "Low attendance/marks/composite alerts in-app and by email digests to students, teachers, HODs and guardians."],
  ["Reports & verification", "Progress-report PDFs with QR codes anyone can verify at /verify/:code."],
  ["Placement cell", "Eligibility shortlisting by CGPA, backlogs, attendance and batch, with CSV/XLSX exports."],
  ["Services portal", "Bonafide, NOC and character certificates with HOD → admin approval and SLA tracking."],
  ["Helpdesk", "Category-routed tickets with SLA timers, internal notes and post-resolution ratings."],
];

export function FeaturesPage(props: Props) {
  return (
    <Shell current="features" props={props}>
      <h1 className="text-2xl font-bold text-gray-900">Features</h1>
      <p className="text-sm text-gray-500 mt-1">One campus suite for evaluation, attendance, results and student services at DMSM University.</p>
      <div className="grid md:grid-cols-2 gap-3 mt-6">
        {FEATURES.map(([t, d]) => (
          <div key={t} className="bg-white border rounded-xl p-4 shadow-xs">
            <div className="font-semibold text-gray-900">{t}</div>
            <p className="text-xs text-gray-500 mt-1">{d}</p>
          </div>
        ))}
      </div>
    </Shell>
  );
}

export function HowItWorksPage(props: Props) {
  const steps: [string, string][] = [
    ["1 · Teacher sets up the class", "Programmes, terms, divisions and subjects are created by HOD/admin. Teachers attach mark components (weights summing to 100) and rubrics."],
    ["2 · Attendance is taken", "The teacher starts a session and displays a short-lived key or QR. Students mark present by key or scan in seconds."],
    ["3 · Students submit work", "Assignments are uploaded; AI grading runs automatically in the background."],
    ["4 · Human review & publishing", "Flagged evaluations go to a review queue. Teachers publish subject results — only then do students see marks, SGPA/CGPA and backlogs."],
    ["5 · Alerts & services", "Students below thresholds get early warnings; certificates flow HOD → admin and arrive as verifiable PDFs."],
  ];
  return (
    <Shell current="how" props={props}>
      <h1 className="text-2xl font-bold text-gray-900">How it works</h1>
      <div className="space-y-3 mt-6">
        {steps.map(([t, d]) => (
          <div key={t} className="bg-white border rounded-xl p-4 shadow-xs">
            <div className="font-semibold text-gray-900">{t}</div>
            <p className="text-xs text-gray-500 mt-1">{d}</p>
          </div>
        ))}
      </div>
    </Shell>
  );
}

export function ContactPage(props: Props) {
  const rows: [string, string][] = [
    ["Helpdesk", "helpdesk@dmsm.edu — raise a ticket any time from your dashboard."],
    ["Training & Placement", "tp@dmsm.edu"],
    ["Computer Science HOD", "hod.cs@dmsm.edu"],
    ["Junior College HOD", "hod.jc@dmsm.edu"],
    ["Campus", "DMSM University Campus, Maharashtra"],
  ];
  return (
    <Shell current="contact" props={props}>
      <h1 className="text-2xl font-bold text-gray-900">Contact</h1>
      <p className="text-sm text-gray-500 mt-1">Reach the right cell directly, or raise a helpdesk ticket from your dashboard after signing in.</p>
      <div className="space-y-3 mt-6">
        {rows.map(([t, d]) => (
          <div key={t} className="bg-white border rounded-xl p-4 shadow-xs flex justify-between gap-3 flex-wrap">
            <span className="font-semibold text-gray-900">{t}</span>
            <span className="text-xs text-gray-500">{d}</span>
          </div>
        ))}
      </div>
      <button onClick={props.onSignIn} className="gf-btn-primary mt-6">Sign in to raise a ticket</button>
    </Shell>
  );
}
