import { LogoLockup } from "./Logo";

const PRODUCT = [
  { href: "#how", label: "How it works" },
  { href: "#features", label: "Features" },
  { href: "#roles", label: "Who it's for" },
  { href: "#faq", label: "FAQ" },
];

const ROLES = [
  { href: "#roles", label: "Students" },
  { href: "#roles", label: "Instructors" },
  { href: "#roles", label: "HODs & Admins" },
];

export default function SiteFooter({
  onSignIn,
  onRegister,
}: {
  onSignIn: () => void;
  onRegister: () => void;
}) {
  return (
    <footer style={{ background: "#0f172a", color: "#cbd5e1" }}>
      <div className="gf-container gf-section" style={{ paddingBottom: "2rem" }}>
        <div className="gf-grid-cards" style={{ gap: "2rem" }}>
          <div style={{ flex: "2 1 280px" }}>
            <LogoLockup light />
            <p className="text-sm mt-4" style={{ maxWidth: 320, lineHeight: 1.6, color: "#94a3b8" }}>
              AI-powered academic evaluation. Students submit work, AI grades it twice, instructors
              review the doubtful ones — every mark ships with its reason.
            </p>
            <div className="gf-row mt-4">
              <button onClick={onRegister} className="gf-btn-primary" style={{ padding: "0.6rem 1.2rem" }}>
                Get started
              </button>
              <button
                onClick={onSignIn}
                className="text-sm font-medium"
                style={{ border: "1px solid #334155", borderRadius: "0.8rem", padding: "0.6rem 1.2rem", color: "#e2e8f0" }}
              >
                Sign in
              </button>
            </div>
          </div>
          <nav aria-label="Product" style={{ flex: "1 1 140px" }}>
            <h3 className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: "#e2e8f0" }}>
              Product
            </h3>
            <ul style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
              {PRODUCT.map((l) => (
                <li key={l.label}>
                  <a href={l.href} className="text-sm hover:text-white" style={{ color: "#94a3b8" }}>
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Roles" style={{ flex: "1 1 140px" }}>
            <h3 className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: "#e2e8f0" }}>
              Roles
            </h3>
            <ul style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
              {ROLES.map((l) => (
                <li key={l.label}>
                  <a href={l.href} className="text-sm hover:text-white" style={{ color: "#94a3b8" }}>
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div style={{ flex: "1 1 180px" }}>
            <h3 className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: "#e2e8f0" }}>
              Pipeline
            </h3>
            <p className="text-sm" style={{ color: "#94a3b8", lineHeight: 1.7 }}>
              Submit → AI grades ×2 → teacher reviews → feedback published
            </p>
          </div>
        </div>
        <div
          className="mt-8 pt-6 text-xs"
          style={{
            borderTop: "1px solid #1e293b",
            display: "flex",
            flexWrap: "wrap",
            gap: "0.75rem",
            justifyContent: "space-between",
            color: "#64748b",
          }}
        >
          <span>© 2026 GradeForge · Academic AI</span>
          <span>Dual-pass evaluation · Human-in-the-loop · Institution-isolated data</span>
        </div>
      </div>
    </footer>
  );
}
