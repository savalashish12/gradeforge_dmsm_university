import { useState } from "react";
import { LogoLockup } from "./Logo";

const LINKS = [
  { href: "#overview", label: "Platform Overview" },
  { href: "#simulator", label: "Attendance System" },
  { href: "#pillars", label: "Dual-Pass AI" },
  { href: "#security", label: "Institutional Security" },
  { href: "#about", label: "About" },
];

export default function SiteHeader({
  apiOnline,
  onSignIn,
  onRegister,
  onHome,
}: {
  apiOnline: boolean;
  onSignIn: () => void;
  onRegister: () => void;
  onHome: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <header className="gf-header">
      <div className="gf-container gf-row" style={{ justifyContent: "space-between", height: 64 }}>
        <button onClick={onHome} aria-label="GradeForge home" style={{ display: "inline-flex" }}>
          <LogoLockup />
        </button>
        <nav className="gf-row hidden lg:flex" aria-label="Primary" style={{ gap: "0.25rem" }}>
          {LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="text-sm text-gray-600 hover:text-gray-900"
              style={{ padding: "0.5rem 0.8rem", borderRadius: "0.6rem" }}
            >
              {l.label}
            </a>
          ))}
        </nav>
        <div className="gf-row hidden lg:flex">
          <span
            className="text-xs px-2.5 py-1 rounded-full font-medium"
            style={{ background: apiOnline ? "#dcfce7" : "#f3f4f6", color: apiOnline ? "#15803d" : "#6b7280" }}
          >
            ● API {apiOnline ? "online" : "…"}
          </span>
          <button onClick={onSignIn} className="text-sm text-gray-600 hover:text-gray-900 font-medium">
            Sign In
          </button>
          <button onClick={onRegister} className="gf-btn-primary" style={{ padding: "0.55rem 1.1rem" }}>
            Get Started
          </button>
        </div>
        <button
          className="lg:hidden text-sm font-medium text-gray-700 border rounded-lg px-3 py-1.5"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label="Toggle menu"
        >
          {open ? "✕ Close" : "☰ Menu"}
        </button>
      </div>
      {open && (
        <nav className="lg:hidden border-t" aria-label="Mobile" style={{ background: "#fff" }}>
          <div className="gf-container" style={{ display: "flex", flexDirection: "column", paddingBlock: "0.75rem" }}>
            {LINKS.map((l) => (
              <a
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="text-sm text-gray-700"
                style={{ padding: "0.7rem 0", borderBottom: "1px solid #f1f5f9" }}
              >
                {l.label}
              </a>
            ))}
            <div className="gf-row" style={{ paddingTop: "0.75rem" }}>
              <button onClick={onSignIn} className="gf-btn-ghost" style={{ flex: 1 }}>
                Sign In
              </button>
              <button onClick={onRegister} className="gf-btn-primary" style={{ flex: 1 }}>
                Get Started
              </button>
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
