import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { api } from "../lib/api";
import { SITE } from "../lib/siteConfig";
import lockupCollege from "../assets/maroon/lockup-compact-white.svg";
import ThemeToggle from "./ThemeToggle";
import LanguageSwitcher from "./LanguageSwitcher";
import { CommandPalette, Drawer, LiveStatus, Tooltip, type CommandItem } from "./ui";
import { Icon } from "../lib/icons";

/**
 * UI-1 public header. Props kept from the original component
 * ({apiOnline, onSignIn, onRegister, onHome}); onRegister is now optional
 * (StaticShell pages fall back to router navigation). Page navigation uses
 * react-router hooks so no prop signatures had to change.
 */
export default function SiteHeader({
  apiOnline,
  onSignIn,
  onRegister,
  onHome,
}: {
  apiOnline: boolean;
  onSignIn: () => void;
  onRegister?: () => void;
  onHome: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const health = useQuery({
    queryKey: ["health"],
    queryFn: () => api("/health"),
    refetchInterval: 30000,
  });
  const online = health.data ? health.data.status === "ok" : apiOnline;
  const lastChecked = health.dataUpdatedAt
    ? new Date(health.dataUpdatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
    : null;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (path: string) => {
    setDrawerOpen(false);
    navigate(path);
  };

  const NAV = [
    { key: "home", label: t("nav.home"), path: "/", action: onHome },
    { key: "academics", label: t("nav.academics"), path: "/academics", action: () => go("/academics") },
    { key: "features", label: t("nav.features"), path: "/features", action: () => go("/features") },
    { key: "how", label: t("nav.howItWorks"), path: "/how-it-works", action: () => go("/how-it-works") },
    { key: "help", label: t("nav.help"), path: "/help", action: () => go("/help") },
    { key: "contact", label: t("nav.contact"), path: "/contact", action: () => go("/contact") },
  ];

  const isActive = (path: string) =>
    path === "/" ? location.pathname === "/" : location.pathname.startsWith(path);

  const paletteItems: CommandItem[] = [
    ...NAV.map((n) => ({ id: `nav-${n.key}`, label: n.label, hint: "Page", onSelect: n.action })),
    { id: "wing-junior", label: "Junior College (HSC) programmes", hint: "Wing", onSelect: () => go("/academics") },
    { id: "wing-ug", label: "Undergraduate programmes", hint: "Wing", onSelect: () => go("/academics") },
    { id: "wing-pg", label: "Postgraduate programmes", hint: "Wing", onSelect: () => go("/academics") },
    { id: "help-centre", label: "Help centre — guides, FAQ and changelog", hint: "Help", onSelect: () => go("/help") },
    { id: "help-attendance", label: "Help — attendance (keys, QR, 75% rule)", hint: "Help", onSelect: () => go("/help") },
    { id: "help-submissions", label: "Help — submissions, AI review and results", hint: "Help", onSelect: () => go("/help") },
    { id: "verify-doc", label: "Verify a document", hint: "Public", onSelect: () => go("/verify") },
    { id: "signin", label: t("nav.signIn"), hint: "Account", onSelect: () => { setDrawerOpen(false); onSignIn(); } },
    { id: "register", label: t("nav.register"), hint: "Account", onSelect: () => { setDrawerOpen(false); (onRegister ?? (() => navigate("/register")))(); } },
  ];

  const statusPill = (
    <span
      className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border"
      style={{
        background: online ? "color-mix(in srgb, var(--ok) 12%, var(--surface))" : "color-mix(in srgb, var(--danger) 10%, var(--surface))",
        color: online ? "var(--ok)" : "var(--danger)",
        borderColor: "var(--border)",
      }}
    >
      <span className="live-dot" style={{ background: online ? "var(--ok)" : "var(--danger)" }} aria-hidden="true" />
      {online ? "System online" : "Degraded"}
    </span>
  );

  return (
    <header className="gf-print-hide">
      {/* Top bar */}
      <div style={{ background: "var(--surface)", borderBottom: "1px solid var(--border)", color: "var(--muted)" }}>
        <div
          className="gf-container flex items-center justify-between gap-3 flex-wrap text-[11px] font-medium"
          style={{ paddingBlock: "0.4rem" }}
        >
          <span className="flex items-center gap-3 flex-wrap min-w-0">
            <span className="font-bold uppercase tracking-wide" style={{ color: "var(--text)" }}>{SITE.university}</span>
            <a href={`mailto:${SITE.helpdeskEmail}`} className="gf-footer-link truncate">{SITE.helpdeskEmail}</a>
            {SITE.helpdeskPhone && (
              <a href={`tel:${SITE.helpdeskPhone.replace(/\s/g, "")}`} className="gf-footer-link">{SITE.helpdeskPhone}</a>
            )}
          </span>
          <span className="flex items-center gap-2.5">
            <LanguageSwitcher />
            <ThemeToggle />
            {lastChecked ? (
              <Tooltip label={`Last checked ${lastChecked}`}>{statusPill}</Tooltip>
            ) : (
              statusPill
            )}
          </span>
        </div>
      </div>

      {/* Main bar */}
      <div className={`glass-header ${scrolled ? "is-scrolled" : ""}`} style={{ background: "linear-gradient(90deg,#6B0F2A 0%,#650018 60%,#7A122E 100%)", borderBottom: "1px solid rgba(255,255,255,.14)" }}>
        <div className="gf-container flex items-center justify-between gap-3" style={{ minHeight: 64 }}>
          <button onClick={onHome} aria-label="GradeForge home" className="flex items-center gap-2.5 shrink-0 text-left">
            <img src={lockupCollege} alt="D.M.S. Mandal's College, Belagavi" width={489} height={116} style={{ height: 38, width: "auto", display: "block" }} />
          </button>
          <span className="hidden 2xl:block leading-tight text-left min-w-0" style={{ borderLeft: "1px solid rgba(255,255,255,.25)", paddingLeft: 14 }}>
            <span className="block text-[10px] font-semibold tracking-wide" style={{ color: "#F3B8C6" }}>Dakshin Maharashtra Shikshan Mandal&apos;s</span>
            <span className="block text-[13px] font-bold text-white leading-snug" style={{ maxWidth: 300 }}>
              College of Junior, Undergraduate &amp; Postgraduate Studies
            </span>
          </span>

          <nav className="hidden lg:flex items-center gap-5" aria-label="Primary">
            {NAV.map((n) => (
              <button
                key={n.key}
                type="button"
                onClick={n.action}
                aria-current={isActive(n.path) ? "page" : undefined}
                className={`nav-link whitespace-nowrap text-sm font-medium px-1 py-2 ${isActive(n.path) ? "is-active" : ""}`}
                style={{ color: isActive(n.path) ? "#E75B78" : "rgba(255,255,255,.85)" }}
              >
                {n.label}
              </button>
            ))}
          </nav>

          <span className="hidden lg:flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette (Ctrl+K)"
              className="gf-input inline-flex items-center gap-2 text-xs whitespace-nowrap"
              style={{ padding: ".5rem .8rem", minWidth: 150, color: "var(--muted)" }}
            >
              <Icon name="search" size={14} />
              <span className="flex-1 text-left">Search…</span>
              <kbd className="text-[10px] font-bold px-1.5 py-0.5 rounded border" style={{ borderColor: "var(--border)", background: "var(--brand-50)", color: "var(--brand)" }}>Ctrl K</kbd>
            </button>
            <button type="button" onClick={onSignIn} className="gf-btn-ghost whitespace-nowrap" style={{ borderColor: "rgba(255,255,255,.45)", color: "#fff", background: "transparent" }}>{t("nav.signIn")}</button>
            <button
              type="button"
              onClick={() => (onRegister ?? (() => navigate("/register")))()}
              className="gf-btn-primary nudge whitespace-nowrap"
              style={{ background: "#E75B78", color: "#fff", borderColor: "transparent" }}
            >
              {t("nav.register")} <span className="icon" aria-hidden="true">→</span>
            </button>
          </span>

          <span className="flex lg:hidden items-center gap-1.5">
            <button
              type="button"
              aria-label="Search (Ctrl+K)"
              className="gf-btn-ghost"
              style={{ padding: ".5rem .55rem", borderColor: "rgba(255,255,255,.4)", color: "#fff", background: "transparent" }}
              onClick={() => setPaletteOpen(true)}
            >
              <Icon name="search" size={18} />
            </button>
            <button
              type="button"
              aria-expanded={drawerOpen}
              aria-label={drawerOpen ? "Close menu" : "Open menu"}
              className={`gf-burger ${drawerOpen ? "is-open" : ""}`}
              style={{ border: "1px solid rgba(255,255,255,.4)", borderRadius: 10, background: "rgba(255,255,255,.08)", color: "#fff" }}
              onClick={() => setDrawerOpen(!drawerOpen)}
            >
              <span /> <span /> <span />
            </button>
          </span>
        </div>
      </div>

      {/* Mobile drawer (focus-trapped by kit Drawer) */}
      <Drawer open={drawerOpen} title="Menu" onClose={() => setDrawerOpen(false)}>
        <nav className="flex flex-col gap-1" aria-label="Mobile">
          {NAV.map((n) => (
            <button
              key={n.key}
              type="button"
              onClick={() => { setDrawerOpen(false); n.action(); }}
              aria-current={isActive(n.path) ? "page" : undefined}
              className={`side-link text-left text-sm px-3 py-2.5 rounded-lg font-medium ${isActive(n.path) ? "is-active" : ""}`}
              style={{ color: "var(--text)" }}
            >
              {n.label}
            </button>
          ))}
        </nav>
        <div className="flex gap-2 mt-5">
          <button type="button" className="gf-btn-ghost flex-1 justify-center" onClick={() => { setDrawerOpen(false); onSignIn(); }}>
            {t("nav.signIn")}
          </button>
          <button
            type="button"
            className="gf-btn-primary flex-1 justify-center"
            onClick={() => { setDrawerOpen(false); (onRegister ?? (() => navigate("/register")))(); }}
          >
            {t("nav.register")}
          </button>
        </div>
        <div className="flex items-center gap-3 mt-6 pt-4 border-t" style={{ borderColor: "var(--border)" }}>
          <LanguageSwitcher />
          <ThemeToggle />
          <span className="ml-auto"><LiveStatus label={online ? "System online" : "Degraded"} /></span>
        </div>
        <p className="text-xs mt-4 break-all" style={{ color: "var(--muted)" }}>
          Helpdesk: <a href={`mailto:${SITE.helpdeskEmail}`} className="gf-footer-link">{SITE.helpdeskEmail}</a>
        </p>
      </Drawer>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} items={paletteItems} />
    </header>
  );
}
