import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import StaticShell, { type LegalDoc } from "../components/StaticShell";
import {
  Accordion, EmptyState, PageHeader, SearchInput, SegmentedControl, Skeleton, StatusPill, Tabs,
} from "../components/ui";
import { Icon } from "../lib/icons";
import { useUrlTab } from "../lib/useUrlTab";
import { useStore } from "../store";
import { api } from "../lib/api";
import { homeForRole } from "../lib/guards";
import { SITE } from "../lib/siteConfig";

type Guide = { id: string; title: string; body: string[]; icon: string; roles: string[] };
type Faq = { q: string; a: string; topic: string };

const GUIDES: Guide[] = [
  {
    id: "start",
    title: "Getting started",
    icon: "subjects",
    roles: ["student", "teacher", "hod", "admin"],
    body: [
      "Register with your institutional email, pick your role (student, instructor, or HOD), and choose your programme from the catalogue.",
      "After your first sign-in, a 1-minute onboarding wizard connects you to your division, tunes notifications, and tours your dashboard.",
      "Verify your email from the amber banner on your dashboard — it unlocks password recovery and email notifications.",
    ],
  },
  {
    id: "student",
    title: "For students",
    icon: "students",
    roles: ["student"],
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
    icon: "teachers",
    roles: ["teacher"],
    body: [
      "Create assignments and attach a versioned rubric (criteria weights must sum to 100). The AI grades every submission twice.",
      "Review queue: runs with a score delta above 8 land here. Accept, Edit, or Reject each criterion, then publish.",
      "Attendance manager: start ENTRY/EXIT sessions to generate the daily key; history shows who marked. Gradebook: configure components (MST, End-Sem…) and enter marks.",
    ],
  },
  {
    id: "hod",
    title: "For HODs & admins",
    icon: "departments",
    roles: ["hod", "admin"],
    body: [
      "Build the hierarchy: departments → courses → academic years → semesters → divisions & subjects.",
      "Assign teachers to subject + division pairs; enroll students into semester + division.",
      "Approvals clear pending staff registrations; every view is scoped to your institution and department at the API layer.",
    ],
  },
  {
    id: "account",
    title: "Account & security",
    icon: "security",
    roles: ["student", "teacher", "hod", "admin"],
    body: [
      "Profile & Settings lives in your dashboard sidebar: display name, avatar, password change, notification preferences, and account deletion.",
      "Enable TOTP two-factor authentication for a 6-digit login challenge via any authenticator app.",
      "Forgot your password? Use “Forgot password?” on the sign-in page — reset links are single-use and expire in 60 minutes.",
    ],
  },
];

const FAQ_TOPICS = ["Account", "Attendance", "Assignments & AI grading", "Marks", "Placement", "Services", "Helpdesk"] as const;

const FAQS: Faq[] = [
  { topic: "Assignments & AI grading", q: "Why is my evaluation still PROCESSING?", a: "The dual-pass AI pipeline (parse → chunk → embed → score ×2 → consistency check) takes up to ~2 minutes per document. Queued submissions process in order." },
  { topic: "Assignments & AI grading", q: "What does the consistency flag mean?", a: "The two AI runs disagreed by more than 8 points, so an instructor must review before the score publishes. This is by design — doubtful marks never auto-publish." },
  { topic: "Attendance", q: "My attendance key says expired?", a: "Keys are valid for 2 minutes by design (prevents screenshot sharing). Ask your teacher to start a fresh session." },
  { topic: "Account", q: "Can another institution see my data?", a: "No. Every record carries an institution_id boundary and the API rejects cross-institution access with 403." },
  { topic: "Account", q: "Where is my data stored?", a: "GradeForge is local-first: SQLite on your institution's server by default, with an optional move to managed Postgres later. No code changes are needed for the switch." },
  { topic: "Placement", q: "How does placement eligibility work?", a: "Each drive sets its own criteria (programmes, wings, minimum CGPA, max backlogs, minimum attendance, batch year). Your dashboard shows eligible drives with the reasons, and applications move applied → shortlisted → interviewed → selected." },
  { topic: "Services", q: "How do I track my certificate request?", a: "Open Services → My requests. Your request moves through stages (HOD review, then admin approval); when issued, the PDF downloads from the same list and anyone can verify it at /verify with its code." },
  { topic: "Helpdesk", q: "How do I raise a support ticket?", a: "After signing in, open Helpdesk in your sidebar, choose a category and priority, describe the issue and attach files if needed. Staff replies appear in the same thread, and you can rate the resolution." },
  { topic: "Marks", q: "When do my marks appear?", a: "Only after your teacher publishes the subject. Until then the subject shows “Not published yet” — check Marks → Current term after results are declared." },
];

const CHANGELOG: { v: string; date: string; items: string[] }[] = [
  {
    v: `v${SITE.version}`,
    date: "2026-12-15",
    items: [
      "UI foundation: design tokens, dark theme, EN/मराठी switcher, icons and a shared component kit (dev gallery at /ui-gallery).",
      "Public header/footer redesign with command palette (Ctrl+K), newsletter signup and one-click unsubscribe.",
      "Dashboard chrome: collapsible icon rail, topbar with palette and status, notification bell with tabs, profile menu with sign-out confirmation.",
      "Contact form with admin inbox, and a fresh-database migration fix so new installs run upgrade + seed cleanly.",
    ],
  },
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

function Highlight({ text, q }: { text: string; q: string }) {
  const query = q.trim();
  if (!query) return <>{text}</>;
  const lower = text.toLowerCase();
  const needle = query.toLowerCase();
  const parts: React.ReactNode[] = [];
  let i = 0;
  let k = 0;
  for (;;) {
    const idx = lower.indexOf(needle, i);
    if (idx < 0) break;
    if (idx > i) parts.push(text.slice(i, idx));
    parts.push(
      <mark key={k++} style={{ background: "var(--accent)", color: "#111827", borderRadius: 2, padding: "0 1px" }}>
        {text.slice(idx, idx + needle.length)}
      </mark>,
    );
    i = idx + needle.length;
  }
  if (parts.length === 0) return <>{text}</>;
  if (i < text.length) parts.push(text.slice(i));
  return <>{parts}</>;
}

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
  const navigate = useNavigate();
  const token = useStore((s) => s.token);
  const [tab, setTab] = useUrlTab<string>("/help", "guides", ["guides", "faq", "changelog"]);
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");

  const me = useQuery({
    queryKey: ["me", token],
    queryFn: () => api("/auth/me", token ?? ""),
    enabled: !!token,
  });

  const query = q.trim().toLowerCase();
  const searching = query.length > 0;

  const matchedGuides = useMemo(
    () => (searching ? GUIDES.filter((g) => (g.title + g.body.join(" ")).toLowerCase().includes(query)) : GUIDES),
    [searching, query],
  );
  const matchedFaqs = useMemo(
    () => (searching ? FAQS.filter((f) => (f.q + f.a).toLowerCase().includes(query)) : FAQS),
    [searching, query],
  );
  const visibleGuides = roleFilter === "all" ? matchedGuides : matchedGuides.filter((g) => g.roles.includes(roleFilter));
  const noResults = searching && matchedGuides.length === 0 && matchedFaqs.length === 0;

  const roleOptions = [
    { value: "all", label: "All roles" },
    { value: "student", label: "Student" },
    { value: "teacher", label: "Teacher" },
    { value: "hod", label: "HOD" },
    { value: "admin", label: "Admin" },
  ];

  const ticketPath = me.data ? `${homeForRole(me.data.role)}/helpdesk` : null;

  const guideCard = (g: Guide) => (
    <article key={g.id} className="gf-card is-interactive p-5">
      <h3 className="font-bold flex items-center gap-2">
        <span className="inline-flex w-9 h-9 rounded-xl items-center justify-center" style={{ background: "var(--brand-50)", color: "var(--brand)" }} aria-hidden="true">
          <Icon name={g.icon} size={17} />
        </span>
        <Highlight text={g.title} q={q} />
      </h3>
      <div className="mt-3">
        <Accordion
          items={[
            {
              title: "Steps",
              content: (
                <ol className="space-y-2 list-none">
                  {g.body.map((p, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="font-bold shrink-0" style={{ color: "var(--brand)" }}>{i + 1}.</span>
                      <span><Highlight text={p} q={q} /></span>
                    </li>
                  ))}
                </ol>
              ),
            },
          ]}
        />
      </div>
    </article>
  );

  return (
    <StaticShell
      onHome={onHome}
      onSignIn={onSignIn}
      onHelp={onHelp}
      onLegal={onLegal}
      breadcrumbs={[{ label: "Home", onClick: onHome }, { label: "Help" }]}
    >
      <div className="gf-container gf-section" style={{ maxWidth: 1120 }}>
        <PageHeader
          title="Help & Docs"
          subtitle="Guides, answers, and what's new in GradeForge."
        />
        <div className="mt-5" style={{ maxWidth: 560 }}>
          <SearchInput value={q} onChange={setQ} placeholder="Search guides & FAQs…" label="Search help" />
        </div>

        <div className="grid lg:grid-cols-[1fr_300px] gap-6 mt-8 items-start">
          <div className="min-w-0 space-y-6">
            {!searching && (
              <Tabs
                tabs={[
                  { key: "guides", label: "Guides" },
                  { key: "faq", label: "FAQ" },
                  { key: "changelog", label: "Changelog" },
                ]}
                active={tab}
                onChange={setTab}
              />
            )}

            {searching ? (
              noResults ? (
                <EmptyState
                  title={`No results for “${q.trim()}”`}
                  hint="Try different words, or ask us directly — we usually reply within a working day."
                  icon={<Icon name="search" size={36} />}
                  action={<button type="button" className="gf-btn-primary" onClick={() => navigate("/contact")}>Contact us</button>}
                />
              ) : (
                <>
                  {matchedGuides.length > 0 && (
                    <section aria-label="Matching guides">
                      <h2 className="font-bold flex items-center gap-2 mb-3"><Icon name="subjects" size={17} /> Guides</h2>
                      <div className="grid md:grid-cols-2 gap-4">{matchedGuides.map(guideCard)}</div>
                    </section>
                  )}
                  {matchedFaqs.length > 0 && (
                    <section aria-label="Matching FAQs">
                      <h2 className="font-bold mb-3">FAQs</h2>
                      <Accordion items={matchedFaqs.map((f) => ({ title: f.q, content: <Highlight text={f.a} q={q} /> }))} />
                    </section>
                  )}
                </>
              )
            ) : tab === "guides" ? (
              <>
                <SegmentedControl label="Guides by role" options={roleOptions} value={roleFilter} onChange={setRoleFilter} />
                <div className="grid md:grid-cols-2 gap-4">
                  {visibleGuides.map(guideCard)}
                </div>
                {visibleGuides.length === 0 && (
                  <EmptyState title="No guides for this role" hint="Try the All roles filter." icon={<Icon name="subjects" size={36} />} />
                )}
              </>
            ) : tab === "faq" ? (
              <div className="space-y-7">
                {FAQ_TOPICS.map((topic) => {
                  const items = FAQS.filter((f) => f.topic === topic);
                  if (items.length === 0) return null;
                  return (
                    <section key={topic} aria-label={topic}>
                      <h2 className="font-bold mb-2.5 flex items-center gap-2"><Icon name="circleHelp" size={17} /> {topic}</h2>
                      <Accordion items={items.map((f) => ({ title: f.q, content: f.a }))} />
                    </section>
                  );
                })}
              </div>
            ) : (
              <section aria-label="Changelog">
                <h2 className="font-bold flex items-center gap-2"><Icon name="history" size={17} /> Changelog</h2>
                <ol className="relative mt-5 space-y-0">
                  <span className="absolute left-[7px] top-2 bottom-2 w-px" style={{ background: "var(--border)" }} aria-hidden="true" />
                  {CHANGELOG.map((c, idx) => (
                    <li key={c.v} className="relative pl-8 pb-7 last:pb-0">
                      <span className="absolute left-0 top-1 w-4 h-4 rounded-full border-2" style={{ background: idx === 0 ? "var(--accent)" : "var(--surface)", borderColor: idx === 0 ? "var(--accent)" : "var(--border)" }} aria-hidden="true" />
                      <div className="flex items-center gap-2 flex-wrap">
                        <StatusPill status="published" label={c.v} />
                        <span className="text-xs" style={{ color: "var(--muted)" }}>{c.date}</span>
                        {idx === 0 && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: "var(--brand-50)", color: "var(--brand)" }}>Current</span>}
                      </div>
                      <ul className="mt-2 space-y-1.5">
                        {c.items.map((it, i) => (
                          <li key={i} className="text-sm flex gap-2" style={{ color: "var(--muted)", lineHeight: 1.6 }}>
                            <Icon name="ok" size={14} className="shrink-0 mt-0.5" /> {it}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {searching && <Skeleton lines={2} />}
          </div>

          {/* Side card */}
          <aside className="gf-card p-5 lg:sticky lg:top-24 space-y-3" aria-label="Still stuck">
            <h2 className="font-bold flex items-center gap-2"><Icon name="helpdesk" size={17} /> Still stuck?</h2>
            <p className="text-sm" style={{ color: "var(--muted)", lineHeight: 1.65 }}>
              Message the helpdesk cell through the contact form, or raise a tracked ticket from your dashboard.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="gf-btn-ghost" onClick={() => navigate("/contact")}>Contact</button>
              {token && ticketPath && (
                <button type="button" className="gf-btn-primary" onClick={() => navigate(ticketPath)}>Raise a ticket</button>
              )}
            </div>
            <p className="text-xs" style={{ color: "var(--muted)" }}>
              Email: <a href={`mailto:${SITE.helpdeskEmail}`} className="gf-footer-link font-medium">{SITE.helpdeskEmail}</a>
            </p>
          </aside>
        </div>
      </div>
    </StaticShell>
  );
}
