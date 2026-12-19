import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import StaticShell, { type LegalDoc } from "../components/StaticShell";
import { CommandPalette, SearchInput, type CommandItem } from "../components/ui";
import { Icon } from "../lib/icons";
import error404 from "../assets/maroon/error-404.webp";

/** UI-system: 404 with search (opens palette), go-back and home actions. */
export default function NotFoundPage({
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
  const h1Ref = useRef<HTMLHeadingElement>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [q, setQ] = useState("");

  useEffect(() => {
    document.title = "404 · Page not found — GradeForge";
    h1Ref.current?.focus();
  }, []);

  const items: CommandItem[] = [
    { id: "home", label: "Home", hint: "Page", onSelect: onHome },
    { id: "academics", label: "Academics", hint: "Page", onSelect: () => navigate("/academics") },
    { id: "features", label: "Features", hint: "Page", onSelect: () => navigate("/features") },
    { id: "how", label: "How it works", hint: "Page", onSelect: () => navigate("/how-it-works") },
    { id: "contact", label: "Contact", hint: "Page", onSelect: () => navigate("/contact") },
    { id: "help", label: "Help centre", hint: "Help", onSelect: onHelp },
    { id: "verify", label: "Verify a document", hint: "Public", onSelect: () => navigate("/verify") },
    { id: "signin", label: "Sign in", hint: "Account", onSelect: onSignIn },
  ];

  return (
    <StaticShell
      onHome={onHome}
      onSignIn={onSignIn}
      onHelp={onHelp}
      onLegal={onLegal}
      breadcrumbs={[{ label: "Home", onClick: onHome }, { label: "Page not found" }]}
    >
      <div className="gf-container" style={{ paddingBlock: "4rem 5rem", textAlign: "center" }}>
        <img src={error404} alt="Lost student with a map illustration" width={800} height={600} className="mx-auto gf-float" style={{ height: 210, width: "auto", maxWidth: "100%", objectFit: "contain" }} />
        <div className="gf-float" style={{ fontSize: "3rem", fontWeight: 800, color: "var(--brand)", letterSpacing: "-0.05em", lineHeight: 1 }} aria-hidden="true">
          404
        </div>
        <h1 ref={h1Ref} tabIndex={-1} className="text-2xl font-bold tracking-tight mt-3" style={{ color: "var(--text)", outline: "none" }}>
          This page slipped out of the register
        </h1>
        <p className="text-sm mt-2" style={{ maxWidth: 460, marginInline: "auto", lineHeight: 1.7, color: "var(--muted)" }}>
          The link you followed doesn&apos;t exist or was moved. Your data is safe — pick a way back below, or search from here.
        </p>
        <div className="mx-auto mt-6" style={{ maxWidth: 380 }}>
          <SearchInput
            value={q}
            onChange={(v) => { setQ(v); if (v.length > 0) setPaletteOpen(true); }}
            placeholder="Search pages…"
            label="Search GradeForge pages"
          />
        </div>
        <div className="flex flex-wrap justify-center gap-2 mt-6">
          <button onClick={onHome} className="gf-btn-primary nudge">Back to Home <span className="icon" aria-hidden="true">→</span></button>
          <button onClick={() => window.history.back()} className="gf-btn-ghost">Go back</button>
          <button onClick={onSignIn} className="gf-btn-ghost inline-flex items-center gap-1.5"><Icon name="profile" size={15} /> Sign in</button>
        </div>
        <p className="text-xs mt-6 inline-flex items-center gap-1.5" style={{ color: "var(--muted)" }}>
          <Icon name="helpdesk" size={14} /> Still lost? <button type="button" className="gf-footer-link font-semibold" onClick={onHelp}>Open Help</button>
        </p>
      </div>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} items={items} />
    </StaticShell>
  );
}
