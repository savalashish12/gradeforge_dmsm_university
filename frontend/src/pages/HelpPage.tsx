import { useMemo, useState } from "react";
import StaticShell, { type LegalDoc } from "../components/StaticShell";

type Guide = { id: string; title: string; body: string[] };
type Faq = { q: string; a: string };

const GUIDES: Guide[] = [
  {
    id: "start",
    title: "Getting started",
    body: [
      "Register with your institutional email, pick your role (student, instructor, or HOD), and choose your institution from the dropdown.",
      "After your first sign-in, a 1-minute onboarding wizard connects you to your division, tunes notifications, and tours your dashboard.",
      "Verify your email from the amber banner on your dashboard — it unlocks password recovery and email notifications.",
    ],
  },
  {
    id: "student",
    title: "For students",
    body: [
      "Assignments tab: upload PDF/DOCX submissions and track status from QUEUED through EVALUATED.",
      "Attendance tab: enter the 6-character daily key your teacher displays — keys expire after 2 minutes, and exit attendance uses a separate key.",
      "Marks tab: component-wise scores roll into semester totals. Performance tab: composite of attendance + marks + AI evals with early-alert flags.",
      "Published evaluations show your score plus per-criterion reasons. Flagged (inconsistent) runs are reviewed by your instructor before publishing.",
    ],
  },
  {
    id: "teacher",
    title: "For instructors",
    body: [
      "Create assignments and attach a versioned rubric (criteria weights must sum to 100). The AI grades every submission twice.",
      "Review queue: runs with a score delta above 8 land here. Accept, Edit, or Reject each criterion, then publish.",
      "Attendance manager: start ENTRY/EXIT sessions to generate the daily key; history shows who marked. Gradebook: configure components (MST, End-Sem…) and enter marks.",
    ],
  },
  {
    id: "hod",
    title: "For HODs & admins",
    body: [
      "Build the hierarchy: departments → courses → academic years → semesters → divisions & subjects.",
      "Assign teachers to subject + division pairs; enroll students into semester + division.",
      "Admins provision institutions and HOD accounts; every view is scoped by institution_id at the API layer.",
    ],
  },
  {
    id: "account",
    title: "Account & security",
    body: [
      "Profile & Settings lives in your dashboard sidebar: display name, avatar, password change, notification preferences, and account deletion.",
      "Enable TOTP two-factor authentication for a 6-digit login challenge via any authenticator app.",
      "Forgot your password? Use “Forgot password?” on the sign-in page — reset links are single-use and expire in 60 minutes.",
    ],
  },
];

const FAQS: Faq[] = [
  { q: "Why is my evaluation still PROCESSING?", a: "The dual-pass AI pipeline (parse → chunk → embed → score ×2 → consistency check) takes up to ~2 minutes per document. Queued submissions process in order." },
  { q: "What does the consistency flag mean?", a: "The two AI runs disagreed by more than 8 points, so an instructor must review before the score publishes. This is by design — doubtful marks never auto-publish." },
  { q: "My attendance key says expired?", a: "Keys are valid for 2 minutes by design (prevents screenshot sharing). Ask your teacher to start a fresh session." },
  { q: "Can another institution see my data?", a: "No. Every record carries an institution_id boundary and the API rejects cross-institution access with 403." },
  { q: "Where is my data stored?", a: "GradeForge is local-first: SQLite on your institution's server by default, with an optional move to managed Postgres later. No code changes are needed for the switch." },
];

const CHANGELOG: { v: string; date: string; items: string[] }[] = [
  {
    v: "v0.2.0",
    date: "2026-09-16",
    items: [
      "Account UX polish: forgot/reset password with single-use tokens, email verification with dashboard banner.",
      "First-login onboarding wizard: division pick, notification opt-in, role-aware dashboard tour.",
      "Profile & Settings: avatar, password change, TOTP two-factor login, notification preferences, soft-delete accounts.",
      "Legal pages (Terms/Privacy/Cookies), error pages (404/500/maintenance), and this help center.",
    ],
  },
  {
    v: "v0.1.0",
    date: "2026-09-12",
    items: [
      "Core AI grading engine: dual-pass scoring, consistency gate, human review queue, publish flow.",
      "Institute management: hierarchy, daily-key attendance, marks & gradebook, notifications, performance analytics.",
      "Role dashboards for student, instructor, HOD, and admin with institution isolation + security audit.",
    ],
  },
];

export default function HelpPage({
  onHome,
  onSignIn,
  onHelp,
  onLegal,
}: {
  onHome: () => void;
  onSignIn: () => void;
  onHelp: () => void;
  onLegal: (doc: LegalDoc) => void;
}) {
  const [q, setQ] = useState("");
  const [active, setActive] = useState<string>("start");
  const [showChangelog, setShowChangelog] = useState(false);

  const query = q.trim().toLowerCase();
  const guides = useMemo(
    () => (query ? GUIDES.filter((g) => (g.title + g.body.join(" ")).toLowerCase().includes(query)) : GUIDES),
    [query]
  );
  const faqs = useMemo(
    () => (query ? FAQS.filter((f) => (f.q + f.a).toLowerCase().includes(query)) : FAQS),
    [query]
  );

  return (
    <StaticShell onHome={onHome} onSignIn={onSignIn} onHelp={onHelp} onLegal={onLegal}>
      <div className="gf-container" style={{ paddingBlock: "2.5rem" }}>
        <h1 className="text-2xl font-bold tracking-tight">Help & Docs</h1>
        <p className="text-sm text-gray-500 mt-1">Guides, answers, and what's new in GradeForge.</p>
        <input
          className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 mt-4"
          placeholder="Search guides & FAQs…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ maxWidth: 480 }}
        />

        <div className="mt-6" style={{ display: "flex", gap: "2rem", alignItems: "flex-start", flexWrap: "wrap" }}>
          <aside style={{ flex: "0 0 200px", position: "sticky", top: "1rem" }}>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">Guides</p>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
              {guides.map((g) => (
                <button
                  key={g.id}
                  onClick={() => { setActive(g.id); setShowChangelog(false); }}
                  className="text-sm text-left"
                  style={{
                    padding: "0.6rem 0.9rem",
                    borderRadius: "0.7rem",
                    background: g.id === active && !showChangelog ? "#e3e7ff" : "transparent",
                    color: g.id === active && !showChangelog ? "#1d4ed8" : "#475569",
                    fontWeight: g.id === active && !showChangelog ? 600 : 400,
                  }}
                >
                  {g.title}
                </button>
              ))}
            </div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mt-4 mb-2">More</p>
            <button
              onClick={() => setShowChangelog(true)}
              className="text-sm text-left"
              style={{
                width: "100%",
                padding: "0.6rem 0.9rem",
                borderRadius: "0.7rem",
                background: showChangelog ? "#e3e7ff" : "transparent",
                color: showChangelog ? "#1d4ed8" : "#475569",
                fontWeight: showChangelog ? 600 : 400,
              }}
            >
              📋 Changelog
            </button>
          </aside>

          <main className="gf-card" style={{ flex: "1 1 480px", padding: "2rem", boxShadow: "0 20px 50px rgba(15,23,42,0.06)" }}>
            {showChangelog ? (
              <>
                <h2 className="text-xl font-bold">Changelog</h2>
                {CHANGELOG.map((c) => (
                  <section key={c.v} className="mt-5">
                    <div className="gf-row" style={{ gap: "0.6rem", alignItems: "baseline" }}>
                      <span className="text-sm font-bold" style={{ background: "#0058bd", color: "#fff", borderRadius: "0.5rem", padding: "0.15rem 0.6rem" }}>{c.v}</span>
                      <span className="text-xs text-gray-400">{c.date}</span>
                    </div>
                    <ul className="mt-2" style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                      {c.items.map((it, i) => (
                        <li key={i} className="text-sm text-gray-600" style={{ lineHeight: 1.6 }}>• {it}</li>
                      ))}
                    </ul>
                  </section>
                ))}
              </>
            ) : guides.length === 0 ? (
              <p className="text-sm text-gray-500">No guides match “{q}”. Try different words, or browse the FAQs below.</p>
            ) : (
              <>
                {(query ? guides : guides.filter((g) => g.id === active)).map((g) => (
                  <section key={g.id}>
                    <h2 className="text-xl font-bold">{g.title}</h2>
                    {g.body.map((p, i) => (
                      <p key={i} className="text-sm text-gray-600 mt-2" style={{ lineHeight: 1.7 }}>{p}</p>
                    ))}
                  </section>
                ))}
                <section className="mt-8">
                  <h2 className="text-xl font-bold">Frequently asked</h2>
                  {faqs.length === 0 && <p className="text-sm text-gray-500 mt-2">No FAQs match “{q}”.</p>}
                  {faqs.map((f) => (
                    <div key={f.q} className="mt-3" style={{ background: "#f8fafc", borderRadius: "0.8rem", padding: "0.9rem 1.1rem" }}>
                      <p className="text-sm font-bold">{f.q}</p>
                      <p className="text-sm text-gray-600 mt-1" style={{ lineHeight: 1.6 }}>{f.a}</p>
                    </div>
                  ))}
                </section>
              </>
            )}
          </main>
        </div>
      </div>
    </StaticShell>
  );
}
