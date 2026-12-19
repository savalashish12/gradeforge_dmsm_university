import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import StaticShell from "../components/StaticShell";
import { Icon } from "../lib/icons";
import { useToast } from "../components/ui";
import error500 from "../assets/maroon/error-500.webp";

/** UI-system: 500 page (also rendered by ErrorBoundary). Props unchanged. */
export default function ServerErrorPage({
  detail,
  onRetry,
  onHome,
}: {
  detail?: string;
  onRetry: () => void;
  onHome: () => void;
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const h1Ref = useRef<HTMLHeadingElement>(null);
  const [errorId] = useState(() => {
    try {
      return crypto.randomUUID().slice(0, 8);
    } catch {
      return String(Date.now()).slice(-8);
    }
  });

  useEffect(() => {
    document.title = "500 · Something went wrong — GradeForge";
    h1Ref.current?.focus();
  }, []);

  async function copyId() {
    try {
      await navigator.clipboard.writeText(errorId);
      toast.show("Error ID copied", "success");
    } catch {
      toast.show("Copy failed — select the ID manually");
    }
  }

  return (
    <StaticShell
      onHome={onHome}
      onSignIn={() => navigate("/login")}
      onHelp={() => navigate("/help")}
      onLegal={(d) => navigate(`/legal/${d}`)}
      breadcrumbs={[{ label: "Home", onClick: onHome }, { label: "Server error" }]}
    >
      <div className="gf-container flex items-center justify-center" style={{ paddingBlock: "4rem 5rem" }}>
        <main className="gf-card gf-fade-in w-full text-center" style={{ maxWidth: 520, padding: "2.5rem" }}>
          <img src={error500} alt="Server rack with a wrench illustration" width={800} height={600} className="mx-auto gf-float" style={{ height: 170, width: "auto", maxWidth: "100%", objectFit: "contain" }} />
          <div className="gf-float" style={{ fontSize: "3rem", fontWeight: 800, color: "var(--danger)", letterSpacing: "-0.05em", lineHeight: 1 }} aria-hidden="true">
            500
          </div>
          <h1 ref={h1Ref} tabIndex={-1} className="text-xl font-bold tracking-tight mt-3" style={{ color: "var(--text)", outline: "none" }}>
            Something broke on our side
          </h1>
          <p className="text-sm mt-2" style={{ color: "var(--muted)", lineHeight: 1.65 }}>
            An unexpected error interrupted this view. Nothing was deleted — try again, or head home.
          </p>
          <div className="flex items-center justify-center gap-2 mt-4 text-xs" style={{ color: "var(--muted)" }}>
            <span>Error ID:</span>
            <code className="font-mono font-bold" style={{ color: "var(--text)" }}>{errorId}</code>
            <button type="button" onClick={copyId} className="gf-footer-link font-semibold inline-flex items-center gap-1" aria-label="Copy error ID">
              <Icon name="copy" size={13} /> Copy
            </button>
          </div>
          {detail && (
            <p className="text-xs mt-3 p-3 break-words" style={{ background: "color-mix(in srgb, var(--danger) 8%, var(--surface))", border: "1px solid var(--border)", borderRadius: "0.6rem", color: "var(--danger)", fontFamily: "monospace", textAlign: "left" }}>
              {detail}
            </p>
          )}
          <div className="flex flex-wrap justify-center gap-2 mt-6">
            <button onClick={onRetry} className="gf-btn-primary nudge">Try again <span className="icon" aria-hidden="true">↻</span></button>
            <button onClick={onHome} className="gf-btn-ghost">Back to Home</button>
          </div>
          <p className="text-xs mt-5" style={{ color: "var(--muted)" }}>
            Still happening?{" "}
            <button type="button" className="gf-footer-link font-semibold" onClick={() => navigate("/contact")}>
              Report this with error ID {errorId}
            </button>
          </p>
        </main>
      </div>
      {toast.node}
    </StaticShell>
  );
}
