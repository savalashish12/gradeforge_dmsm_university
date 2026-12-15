import { useEffect, useRef, useState } from "react";
import StaticShell, { type LegalDoc } from "../components/StaticShell";
import { Countdown, StatusPill } from "../components/ui";
import { Icon } from "../lib/icons";

/** UI-system: maintenance page with an indicative return window countdown. */
export default function MaintenancePage({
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
  const h1Ref = useRef<HTMLHeadingElement>(null);
  const [eta] = useState(() => Date.now() + 60 * 60 * 1000);

  useEffect(() => {
    document.title = "Maintenance — GradeForge";
    h1Ref.current?.focus();
  }, []);

  return (
    <StaticShell
      onHome={onHome}
      onSignIn={onSignIn}
      onHelp={onHelp}
      onLegal={onLegal}
      breadcrumbs={[{ label: "Home", onClick: onHome }, { label: "Maintenance" }]}
    >
      <div className="gf-container" style={{ paddingBlock: "4rem 5rem", textAlign: "center" }}>
        <div className="gf-float inline-flex w-20 h-20 rounded-3xl items-center justify-center mb-4" style={{ background: "var(--brand-50)", color: "var(--brand)" }} aria-hidden="true">
          <Icon name="wrench" size={38} />
        </div>
        <h1 ref={h1Ref} tabIndex={-1} className="text-2xl font-bold tracking-tight mt-2" style={{ color: "var(--text)", outline: "none" }}>
          GradeForge is under maintenance
        </h1>
        <p className="text-sm mt-2" style={{ maxWidth: 460, marginInline: "auto", lineHeight: 1.7, color: "var(--muted)" }}>
          We&apos;re applying an update — grading queues are paused and will resume automatically.
          No submissions or marks are lost during maintenance windows.
        </p>
        <div className="flex flex-col items-center gap-3 mt-6">
          <StatusPill status="processing" label="Maintenance in progress" />
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            Expected back within:{" "}
            <strong style={{ color: "var(--text)" }}><Countdown to={new Date(eta).toISOString()} /></strong>
            <span className="block text-xs mt-1">(indicative window — we&apos;ll be back as soon as checks pass)</span>
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2 mt-7">
          <button onClick={onHome} className="gf-btn-primary nudge">Check again <span className="icon" aria-hidden="true">→</span></button>
          <a href="#gf-newsletter-email" className="gf-btn-ghost">Subscribe for updates</a>
        </div>
      </div>
    </StaticShell>
  );
}
