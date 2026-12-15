import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import StaticShell from "../components/StaticShell";
import { Spinner } from "../components/ui";
import { Icon } from "../lib/icons";

function prettyDocType(t?: string | null): string {
  if (!t) return "Document";
  return t.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

/** UI-1+: public document verification result (/verify/:code) in the UI-1 shell. */
export default function DocVerifyPage({ code, onHome }: { code: string; onHome: () => void }) {
  const navigate = useNavigate();
  const q = useQuery({
    queryKey: [`/public/verify/${code}`],
    queryFn: () => api(`/public/verify/${code}`),
    enabled: !!code,
    retry: false,
  });
  const d: any = q.data;
  const status: string = d?.status ?? (q.isError ? "not_found" : "loading");
  const valid = status === "valid";
  const revoked = status === "revoked";
  const expired = status === "expired";

  const accent = valid ? "var(--ok)" : revoked || expired ? "var(--accent)" : status === "loading" ? "var(--border)" : "var(--danger)";
  const iconName = valid ? "shieldCheck" : revoked || expired ? "triangleAlert" : "xCircle";
  const heading = valid
    ? "Document is valid"
    : revoked
      ? "Document revoked"
      : expired
        ? "Document expired"
        : "Document not found";

  return (
    <StaticShell
      onHome={onHome}
      onSignIn={() => navigate("/login")}
      onHelp={() => navigate("/help")}
      onLegal={(doc) => navigate(`/legal/${doc}`)}
      breadcrumbs={[{ label: "Home", onClick: onHome }, { label: "Verify a document" }]}
    >
      <div className="gf-container gf-section" style={{ maxWidth: 980 }}>
        <div className="grid lg:grid-cols-[1fr_320px] gap-6 items-start">
          <div
            key={status}
            className={`gf-card gf-fade-in ${status === "not_found" ? "gf-shake" : ""} relative p-7 text-center`}
            style={{ border: `2px solid ${accent}` }}
            role="status"
            aria-live="polite"
          >
            {status === "loading" ? (
              <div className="flex flex-col items-center gap-3 py-10">
                <Spinner size={26} />
                <p className="text-sm" style={{ color: "var(--muted)" }}>Checking document…</p>
              </div>
            ) : (
              <>
                {valid && (
                  <span
                    aria-hidden="true"
                    className="absolute top-4 right-4 w-[74px] h-[74px] rounded-full border-2 flex items-center justify-center text-center"
                    style={{ borderColor: "var(--ok)", color: "var(--ok)", transform: "rotate(-12deg)", fontSize: 9, fontWeight: 800, lineHeight: 1.25, opacity: 0.75 }}
                  >
                    DMSM<br />Verified
                  </span>
                )}
                <div
                  className="mx-auto w-16 h-16 rounded-full flex items-center justify-center"
                  style={{
                    background: valid ? "color-mix(in srgb, var(--ok) 14%, transparent)" : revoked || expired ? "color-mix(in srgb, var(--accent) 20%, transparent)" : "color-mix(in srgb, var(--danger) 12%, transparent)",
                    color: accent,
                  }}
                  aria-hidden="true"
                >
                  <Icon name={iconName} size={30} />
                </div>
                <h1 className="text-xl font-bold mt-4" style={{ color: accent }}>{heading}</h1>
                <p className="text-sm mt-1.5" style={{ color: "var(--muted)" }}>
                  {valid
                    ? "This document was issued by DMSM University and has not been revoked."
                    : "This code does not match a currently valid issued document."}
                </p>
                <div className="text-left text-sm space-y-2.5 mt-6 rounded-xl border p-4" style={{ borderColor: "var(--border)", background: "var(--bg)" }}>
                  {d?.doc_type && (
                    <div className="flex justify-between gap-3"><span style={{ color: "var(--muted)" }}>Document</span><span className="font-semibold" style={{ color: "var(--text)" }}>{prettyDocType(d.doc_type)}</span></div>
                  )}
                  <div className="flex justify-between gap-3"><span style={{ color: "var(--muted)" }}>Code</span><span className="font-mono font-semibold" style={{ color: "var(--text)" }}>{code}</span></div>
                  {d?.issued_at && (
                    <div className="flex justify-between gap-3"><span style={{ color: "var(--muted)" }}>Issued</span><span className="font-semibold" style={{ color: "var(--text)" }}>{String(d.issued_at).slice(0, 10)}</span></div>
                  )}
                  {d?.programme && (
                    <div className="flex justify-between gap-3"><span style={{ color: "var(--muted)" }}>Programme</span><span className="font-semibold" style={{ color: "var(--text)" }}>{d.programme}</span></div>
                  )}
                  {d?.student_name_masked && (
                    <div className="flex justify-between gap-3"><span style={{ color: "var(--muted)" }}>Student</span><span className="font-semibold" style={{ color: "var(--text)" }}>{d.student_name_masked}</span></div>
                  )}
                </div>
                <div className="flex flex-wrap justify-center gap-2 mt-6">
                  <button type="button" onClick={() => navigate("/verify")} className="gf-btn-ghost">Verify another</button>
                  <button type="button" onClick={onHome} className="gf-btn-primary">Back to home</button>
                </div>
              </>
            )}
          </div>

          <aside className="space-y-4" aria-label="How verification works">
            <section className="gf-card p-5">
              <h2 className="font-bold flex items-center gap-2"><Icon name="shieldCheck" size={17} /> How to verify</h2>
              <ol className="text-sm mt-3 space-y-2.5 list-none" style={{ color: "var(--muted)", lineHeight: 1.65 }}>
                <li className="flex gap-2"><strong style={{ color: "var(--brand)" }}>1.</strong> Scan the QR code printed on any GradeForge issued document, or type its code on the verify page.</li>
                <li className="flex gap-2"><strong style={{ color: "var(--brand)" }}>2.</strong> Green “valid” means DMSM issued it and it has not been revoked. No marks are ever shown here.</li>
                <li className="flex gap-2"><strong style={{ color: "var(--brand)" }}>3.</strong> Revoked or not-found codes should be treated as invalid — contact the university if in doubt.</li>
              </ol>
            </section>
            <section className="gf-card p-5">
              <h2 className="font-bold flex items-center gap-2"><Icon name="triangleAlert" size={17} /> Report misuse</h2>
              <p className="text-sm mt-2" style={{ color: "var(--muted)", lineHeight: 1.65 }}>
                Suspect a forged document or misused code? Tell the university office so it can be revoked.
              </p>
              <button type="button" className="gf-btn-ghost mt-3" onClick={() => navigate("/contact")}>Report to Contact</button>
            </section>
          </aside>
        </div>
      </div>
    </StaticShell>
  );
}

/** UI-1: code-entry landing for the footer "Verify a document" link (/verify). */
export function VerifyEntryPage({ onHome, onSignIn, onHelp, onLegal }: {
  onHome: () => void;
  onSignIn: () => void;
  onHelp: () => void;
  onLegal: (doc: "terms" | "privacy" | "cookies" | "credits") => void;
}) {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    const value = code.trim().toUpperCase();
    if (!value) {
      setError("Enter the verification code printed on your document.");
      return;
    }
    navigate(`/verify/${encodeURIComponent(value)}`);
  }

  return (
    <StaticShell
      onHome={onHome}
      onSignIn={onSignIn}
      onHelp={onHelp}
      onLegal={onLegal}
      breadcrumbs={[{ label: "Home", onClick: onHome }, { label: "Verify a document" }]}
    >
      <div className="gf-container gf-section" style={{ maxWidth: 560 }}>
        <h1 className="text-2xl font-bold" style={{ color: "var(--text)" }}>Verify a document</h1>
        <p className="text-sm mt-2" style={{ color: "var(--muted)" }}>
          Every GradeForge issued document (progress report, certificate) carries a verification
          code. Enter it below to check whether the document is currently valid.
        </p>
        <form onSubmit={submit} className="gf-card p-5 mt-6 space-y-3" noValidate>
          <label className="block text-sm font-medium" htmlFor="gf-verify-code" style={{ color: "var(--text)" }}>
            Verification code
          </label>
          <input
            id="gf-verify-code"
            className={`gf-input w-full uppercase ${error ? "is-invalid" : ""}`}
            style={{ padding: ".6rem .8rem", fontFamily: "monospace", textTransform: "uppercase" }}
            value={code}
            onChange={(e) => { setCode(e.target.value.toUpperCase()); setError(""); }}
            placeholder="e.g. X7KP2Q9AB1"
            autoComplete="off"
            autoFocus
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "gf-verify-error" : undefined}
          />
          {error && (
            <p id="gf-verify-error" role="alert" className="text-xs font-medium" style={{ color: "var(--danger)" }}>
              {error}
            </p>
          )}
          <button type="submit" className="gf-btn-primary nudge">Verify document <span className="icon" aria-hidden="true">→</span></button>
        </form>
      </div>
    </StaticShell>
  );
}
