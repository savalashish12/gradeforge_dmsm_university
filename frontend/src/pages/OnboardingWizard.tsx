import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { LogoLockup } from "../components/Logo";
import { AlertBanner, Spinner, Stepper, Switch } from "../components/ui";
import { Icon } from "../lib/icons";
import tourAttendance from "../assets/maroon/tour-attendance.webp";
import tourAssignments from "../assets/maroon/tour-assignments.webp";
import tourMarks from "../assets/maroon/tour-marks.webp";
import tourPerformance from "../assets/maroon/tour-performance.webp";

const TOUR_ICONS: Record<string, string[]> = {
  student: ["assignments", "attendance", "marks"],
  instructor: ["assignments", "review", "attendance"],
  hod: ["structure", "teachers", "analytics"],
  admin: ["departments", "users", "security"],
};

type Division = { id: string; name: string; semester_id: string };

const TOUR: Record<string, { t: string; ps: string[] }[]> = {
  student: [
    { t: "1 · Assignments", ps: ["Submit PDFs, track QUEUED → EVALUATED status, and read AI feedback with reasons per criterion."] },
    { t: "2 · Attendance", ps: ["Enter the daily key your teacher displays in class — the key expires in 2 minutes."] },
    { t: "3 · Marks & Performance", ps: ["Watch component-wise marks roll into semester totals and early-alert flags."] },
  ],
  instructor: [
    { t: "1 · Assignments & Rubrics", ps: ["Create assignments, attach versioned rubrics, and let the dual-pass AI do the first grading."] },
    { t: "2 · Review queue", ps: ["Inconsistent runs (delta > 8) land here — Accept, Edit, or Reject before publishing."] },
    { t: "3 · Attendance & Gradebook", ps: ["Start daily-key sessions, enter component marks, and track class performance."] },
  ],
  hod: [
    { t: "1 · Institute hierarchy", ps: ["Departments → courses → semesters → divisions & subjects, all in one place."] },
    { t: "2 · People", ps: ["Assign teachers to subject + division, enroll students, manage roles."] },
    { t: "3 · Oversight", ps: ["Department analytics, notifications, and audit-friendly changelogs."] },
  ],
  admin: [
    { t: "1 · Institutions", ps: ["Provision institutions, manage users across tenants, and bootstrap HODs."] },
    { t: "2 · Oversight", ps: ["Full-visibility dashboards with institution isolation enforced at the API layer."] },
    { t: "3 · Security", ps: ["Audit logs, role guards, and soft-delete account lifecycle."] },
  ],
};

export default function OnboardingWizard({
  token,
  name,
  role,
  onDone,
}: {
  token: string;
  name: string;
  role: string;
  onDone: () => void;
}) {
  const isStudent = role === "student";
  // Students: welcome → division → notifications → tour. Others skip division.
  const [step, setStep] = useState(0);
  const [divisionId, setDivisionId] = useState("");
  const [inapp, setInapp] = useState(true);
  const [emailOpt, setEmailOpt] = useState(true);
  const [tourIdx, setTourIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const divisions = useQuery({
    queryKey: ["divisions", token],
    queryFn: () => api("/divisions", token),
    enabled: !!token && isStudent,
  });

  const steps = isStudent
    ? ["Welcome", "Division", "Notifications", "Tour"]
    : ["Welcome", "Notifications", "Tour"];
  // Map wizard position -> logical step for non-students (no division step).
  const logical = isStudent ? step : step === 0 ? 0 : step + 1;

  function go(n: number) {
    setError("");
    setStep(n);
  }

  async function finish() {
    setBusy(true);
    setError("");
    try {
      await api("/auth/onboarding/complete", token, {
        method: "POST",
        body: JSON.stringify({
          division_id: isStudent && divisionId ? divisionId : null,
          notifications_enabled: inapp,
          email_enabled: emailOpt,
        }),
      });
      onDone();
    } catch {
      setError("Couldn't save onboarding. Check the API and try again.");
    } finally {
      setBusy(false);
    }
  }

  const tour = TOUR[role] ?? TOUR.student;

  return (
    <div className="min-h-screen" style={{ background: "var(--bg)", display: "flex", alignItems: "center", justifyContent: "center", padding: "2rem 1rem" }}>
      <main className="gf-card" style={{ width: "100%", maxWidth: 560, padding: "2rem", boxShadow: "0 20px 50px rgba(15,23,42,0.08)" }}>
        <LogoLockup size={32} />
        {/* Stepper (kit) */}
        <div className="mt-5">
          <Stepper steps={steps} current={step} />
        </div>

        <div key={`${step}-${tourIdx}`} className="mt-6 gf-page-enter">
          {logical === 0 && (
            <>
              <h1 className="text-xl font-bold tracking-tight">Welcome to GradeForge, {name.split(" ")[0] || "there"}</h1>
              <p className="text-sm text-gray-500 mt-2" style={{ lineHeight: 1.7 }}>
                You're signed in as <strong>{role}</strong>. This 1-minute setup connects you to your
                division, tunes notifications, and tours your dashboard.
              </p>
              <button autoFocus onClick={() => go(step + 1)} className="gf-btn-primary nudge mt-5 justify-center" style={{ width: "100%" }}>
                Start setup <span className="icon" aria-hidden="true">→</span>
              </button>
            </>
          )}

          {logical === 1 && isStudent && (
            <>
              <h1 className="text-xl font-bold tracking-tight">Pick your division</h1>
              <p className="text-sm text-gray-500 mt-1 mb-4">This links your attendance and marks to the right class.</p>
              {divisions.isLoading && <p className="text-sm text-gray-400">Loading divisions…</p>}
              {divisions.data && (divisions.data as Division[]).length === 0 && (
                <p className="text-sm text-amber-700" style={{ background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "0.7rem", padding: "0.7rem 1rem" }}>
                  No divisions published yet — ask your HOD to set up the hierarchy. You can skip and pick later.
                </p>
              )}
              <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                {((divisions.data ?? []) as Division[]).map((d) => (
                  <button
                    key={d.id}
                    onClick={() => setDivisionId(d.id)}
                    className="text-sm text-left"
                    style={{
                      border: divisionId === d.id ? "2px solid #0058bd" : "1px solid #e5e7eb",
                      background: divisionId === d.id ? "var(--brand-50)" : "#fff",
                      borderRadius: "0.8rem",
                      padding: "0.7rem 1rem",
                      fontWeight: divisionId === d.id ? 600 : 400,
                    }}
                  >
                    {d.name}
                  </button>
                ))}
              </div>
              <div className="gf-row mt-5" style={{ gap: "0.6rem" }}>
                <button onClick={() => go(step - 1)} className="gf-btn-ghost" style={{ flex: 1 }}>← Back</button>
                <button autoFocus onClick={() => go(step + 1)} className="gf-btn-primary nudge" style={{ flex: 2 }}>
                  {divisionId ? "Continue →" : "Skip for now →"}
                </button>
              </div>
            </>
          )}

          {logical === 2 && (
            <>
              <h1 className="text-xl font-bold tracking-tight">Stay in the loop</h1>
              <p className="text-sm text-gray-500 mt-1 mb-4">Choose how GradeForge reaches you.</p>
              {[
                { v: inapp, set: setInapp, t: "In-app notifications", s: "Eval published, marks entered, assignments — inside your dashboard." },
                { v: emailOpt, set: setEmailOpt, t: "Email notifications", s: "Same alerts mirrored to your inbox (verification required)." },
              ].map((o) => (
                <label key={o.t} className="gf-row mt-2" style={{ gap: "0.75rem", background: "var(--bg)", borderRadius: "0.8rem", padding: "0.8rem 1rem", cursor: "pointer", justifyContent: "space-between" }}>
                  <span>
                    <span className="text-xs text-gray-500">{o.s}</span>
                  </span>
                  <Switch label={o.t} checked={o.v} onChange={o.set} />
                </label>
              ))}
              <div className="gf-row mt-5" style={{ gap: "0.6rem" }}>
                <button onClick={() => go(step - 1)} className="gf-btn-ghost" style={{ flex: 1 }}>← Back</button>
                <button autoFocus onClick={() => go(step + 1)} className="gf-btn-primary nudge" style={{ flex: 2 }}>Continue →</button>
              </div>
            </>
          )}

          {logical === 3 && (
            <>
              <h1 className="text-xl font-bold tracking-tight">Your dashboard tour</h1>
              <p className="text-sm text-gray-500 mt-1 mb-4">Card {tourIdx + 1} of {tour.length} — what lives where.</p>
              <div style={{ background: "var(--brand-50)", border: "1px solid #bfdbfe", borderRadius: "0.9rem", padding: "1.25rem" }}>
                {(() => { const tt = tour[tourIdx].t.toLowerCase(); const im = tt.includes("attendance") ? tourAttendance : tt.includes("mark") ? tourMarks : tt.includes("perform") ? tourPerformance : tourAssignments; return <img src={im} alt="" width={600} height={450} loading="lazy" className="w-full rounded-xl mb-3" style={{ height: 150, objectFit: "cover" }} />; })()}
                <div className="text-base font-bold flex items-center gap-2" style={{ color: "#1d4ed8" }}>
                  <Icon name={(TOUR_ICONS[role] ?? TOUR_ICONS.student)[tourIdx] ?? "overview"} size={20} /> {tour[tourIdx].t}
                </div>
                {tour[tourIdx].ps.map((p, i) => (
                  <p key={i} className="text-sm text-gray-700 mt-2" style={{ lineHeight: 1.6 }}>{p}</p>
                ))}
              </div>
              <div className="gf-row mt-4" style={{ gap: "0.6rem" }}>
                {tourIdx > 0 ? (
                  <button onClick={() => setTourIdx(tourIdx - 1)} className="gf-btn-ghost" style={{ flex: 1 }}>← Prev</button>
                ) : (
                  <button onClick={() => go(step - 1)} className="gf-btn-ghost" style={{ flex: 1 }}>← Back</button>
                )}
                {tourIdx < tour.length - 1 ? (
                  <button autoFocus onClick={() => setTourIdx(tourIdx + 1)} className="gf-btn-primary nudge" style={{ flex: 2 }}>Next →</button>
                ) : (
                  <button autoFocus onClick={finish} disabled={busy} className="gf-btn-primary nudge" style={{ flex: 2, opacity: busy ? 0.6 : 1 }}>
                    {busy ? <Spinner size={15} /> : null} {busy ? "Finishing…" : "Finish & open dashboard"}
                  </button>
                )}
              </div>
              <button onClick={finish} disabled={busy} className="text-xs text-gray-400 hover:text-gray-600 mt-3" style={{ width: "100%", textAlign: "center" }}>
                Skip tour and finish
              </button>
            </>
          )}
        </div>

        {error && (
          <div className="mt-4">
            <AlertBanner tone="error" title="Could not save onboarding" message={error} />
          </div>
        )}
      </main>
    </div>
  );
}
