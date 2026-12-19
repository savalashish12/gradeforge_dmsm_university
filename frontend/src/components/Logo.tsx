import { useId } from "react";

function LogoMark({ size }: { size: number }) {
  const gid = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden style={{ flexShrink: 0, display: "block" }}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1470e8" />
          <stop offset="100%" stopColor="#004494" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="38" height="38" rx="11" fill={`url(#${gid})`} />
      {/* open book */}
      <path
        d="M11 12.5c2.4-1.2 5-1.2 7.4 0v12.6c-2.4-1.2-5-1.2-7.4 0V12.5z"
        fill="none"
        stroke="#fff"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M29 12.5c-2.4-1.2-5-1.2-7.4 0v12.6c2.4-1.2 5-1.2 7.4 0V12.5z"
        fill="none"
        stroke="#fff"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* check */}
      <circle cx="28.5" cy="28.5" r="7" fill="#00c878" stroke="#fff" strokeWidth="2" />
      <path d="M25.6 28.6l2 2 3.9-4.2" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function Logo({ size = 32 }: { size?: number }) {
  return (
    <span
      style={{
        display: "inline-flex",
        boxShadow: "0 2px 8px rgba(0, 88, 189, 0.35)",
        borderRadius: size * 0.28,
        flexShrink: 0,
      }}
    >
      <LogoMark size={size} />
    </span>
  );
}

export function LogoLockup({ size = 32, light = false }: { size?: number; light?: boolean }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}>
      <Logo size={size} />
      <span
        className="gf-display"
        style={{ fontWeight: 800, fontSize: size * 0.56, letterSpacing: "-0.02em", color: light ? "#fff" : "var(--text)" }}
      >
        GradeForge
      </span>
    </span>
  );
}
