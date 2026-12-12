import { LogoLockup } from "./Logo";

export type LegalDoc = "terms" | "privacy" | "cookies";

/** Slim public shell (logo header + legal footer) for static pages. */
export default function StaticShell({
  onHome,
  onSignIn,
  onHelp,
  onLegal,
  children,
}: {
  onHome: () => void;
  onSignIn: () => void;
  onHelp: () => void;
  onLegal: (doc: LegalDoc) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen" style={{ background: "#faf8ff", display: "flex", flexDirection: "column" }}>
      <header style={{ background: "#fff", borderBottom: "1px solid #eef2f7" }}>
        <div className="gf-container gf-row" style={{ justifyContent: "space-between", height: 64 }}>
          <button onClick={onHome} aria-label="GradeForge home" style={{ display: "inline-flex" }}>
            <LogoLockup />
          </button>
          <div className="gf-row">
            <button onClick={onHelp} className="text-sm text-gray-600 hover:text-gray-900 font-medium">
              Help
            </button>
            <button onClick={onSignIn} className="gf-btn-primary" style={{ padding: "0.55rem 1.1rem" }}>
              Sign In
            </button>
          </div>
        </div>
      </header>

      <div style={{ flex: 1 }}>{children}</div>

      <footer style={{ background: "#fff", borderTop: "1px solid #eef2f7" }}>
        <div
          className="gf-container text-xs text-gray-500"
          style={{ paddingBlock: "1.25rem", display: "flex", flexWrap: "wrap", gap: "0.75rem", justifyContent: "space-between" }}
        >
          <span className="gf-row" style={{ gap: "1rem" }}>
            {(["terms", "privacy", "cookies"] as LegalDoc[]).map((d) => (
              <button key={d} onClick={() => onLegal(d)} className="hover:text-gray-900 capitalize">
                {d === "terms" ? "Terms" : d}
              </button>
            ))}
            <button onClick={onHelp} className="hover:text-gray-900">Help</button>
          </span>
          <span>© 2026 GradeForge · Academic AI</span>
        </div>
      </footer>
    </div>
  );
}
