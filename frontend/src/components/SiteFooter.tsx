import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api, API_BASE } from "../lib/api";
import { MAPS_URL, SITE, SOCIAL_LINKS } from "../lib/siteConfig";
import { LogoLockup } from "./Logo";
import { ScrollToTop, Spinner, useToast } from "./ui";
import { Icon } from "../lib/icons";
import type { LegalDoc } from "./StaticShell";

/**
 * UI-1 public footer. Props kept backward-compatible: the original
 * {onSignIn, onRegister} still work; onHome/onHelp/onLegal are optional
 * (StaticShell passes them, Home passes all). Missing callbacks fall back
 * to router navigation so no link is ever dead.
 */
export default function SiteFooter({
  onSignIn,
  onRegister,
  onHome,
  onHelp,
  onLegal,
}: {
  onSignIn?: () => void;
  onRegister?: () => void;
  onHome?: () => void;
  onHelp?: () => void;
  onLegal?: (doc: LegalDoc) => void;
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [unsubscribePath, setUnsubscribePath] = useState("");

  const health = useQuery({
    queryKey: ["health"],
    queryFn: () => api("/health"),
    refetchInterval: 30000,
  });
  const online = health.data?.status === "ok";

  const goHome = onHome ?? (() => navigate("/"));
  const goSignIn = onSignIn ?? (() => navigate("/login"));
  const goRegister = onRegister ?? (() => navigate("/register"));
  const goHelp = onHelp ?? (() => navigate("/help"));
  const goLegal = (d: LegalDoc) => (onLegal ? onLegal(d) : navigate(`/legal/${d}`));

  async function subscribe(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    if (!consent) {
      setError("Please confirm you would like to receive university updates.");
      return;
    }
    setBusy(true);
    try {
      const res = await api("/public/newsletter", undefined, {
        method: "POST",
        body: JSON.stringify({ email: email.trim() }),
      });
      setUnsubscribePath(res?.unsubscribe_path ?? "");
      toast.show("Subscribed — welcome to DMSM updates.", "success");
      setEmail("");
      setConsent(false);
    } catch {
      setError("Could not subscribe right now. Please try again shortly.");
    } finally {
      setBusy(false);
    }
  }

  const colTitle = "text-xs font-bold uppercase tracking-wider mb-3";
  const linkCls = "gf-footer-link text-sm block text-left py-0.5";

  return (
    <>
      <footer className="gf-print-hide" style={{ background: "var(--surface)", borderTop: "1px solid var(--border)", color: "var(--text)" }}>
        <div className="gf-container" style={{ paddingBlock: "3rem 1.5rem" }}>
          <div className="grid gap-10 lg:grid-cols-12 md:grid-cols-3 sm:grid-cols-2">
            {/* Brand */}
            <div className="lg:col-span-4 md:col-span-3">
              <LogoLockup size={32} />
              <p className="text-sm mt-4 leading-relaxed" style={{ color: "var(--muted)", maxWidth: 340 }}>
                AI-assisted evaluation, attendance and student services — every mark ships with its reason.
              </p>
              <p className="text-xs font-semibold mt-2" style={{ color: "var(--brand)" }}>Built for {SITE.university}</p>
              {SOCIAL_LINKS.length > 0 && (
                <div className="flex gap-2 mt-4">
                  {SOCIAL_LINKS.map((s) => (
                    <a
                      key={s.key}
                      href={s.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      aria-label={s.label}
                      className="gf-social"
                    >
                      <Icon name={s.key} size={17} />
                    </a>
                  ))}
                </div>
              )}
              <div className="flex gap-2 mt-5">
                <button type="button" onClick={goRegister} className="gf-btn-primary">Get started</button>
                <button type="button" onClick={goSignIn} className="gf-btn-ghost">Sign in</button>
              </div>
            </div>

            {/* Explore */}
            <nav aria-label="Explore" className="lg:col-span-2">
              <h3 className={colTitle} style={{ color: "var(--text)" }}>Explore</h3>
              <button type="button" className={linkCls} onClick={goHome}>Home</button>
              <button type="button" className={linkCls} onClick={() => navigate("/academics")}>Academics</button>
              <button type="button" className={linkCls} onClick={() => navigate("/features")}>Features</button>
              <button type="button" className={linkCls} onClick={() => navigate("/how-it-works")}>How it works</button>
            </nav>

            {/* Portals */}
            <nav aria-label="Portals" className="lg:col-span-2">
              <h3 className={colTitle} style={{ color: "var(--text)" }}>Portals</h3>
              {["Student portal", "Faculty portal", "HOD portal", "Admin portal", "T&P sign-in"].map((label) => (
                <button key={label} type="button" className={linkCls} onClick={goSignIn}>{label}</button>
              ))}
            </nav>

            {/* Support */}
            <nav aria-label="Support" className="lg:col-span-2">
              <h3 className={colTitle} style={{ color: "var(--text)" }}>Support</h3>
              <button type="button" className={linkCls} onClick={goHelp}>Help centre</button>
              <button type="button" className={linkCls} onClick={() => navigate("/contact")}>Contact</button>
              <button type="button" className={linkCls} onClick={() => navigate("/verify")}>Verify a document</button>
              <a href={`${API_BASE}/health`} target="_blank" rel="noreferrer noopener" className={linkCls}>System status</a>
            </nav>

            {/* Legal */}
            <nav aria-label="Legal" className="lg:col-span-2">
              <h3 className={colTitle} style={{ color: "var(--text)" }}>Legal</h3>
              <button type="button" className={linkCls} onClick={() => goLegal("terms")}>Terms</button>
              <button type="button" className={linkCls} onClick={() => goLegal("privacy")}>Privacy</button>
              <button type="button" className={linkCls} onClick={() => goLegal("cookies")}>Cookies</button>
              <button type="button" className={linkCls} onClick={() => goLegal("credits")}>Credits</button>
            </nav>
          </div>

          {/* Contact + newsletter */}
          <div className="grid gap-8 md:grid-cols-2 mt-10 pt-8 border-t" style={{ borderColor: "var(--border)" }}>
            <div>
              <h3 className={colTitle} style={{ color: "var(--text)" }}>Contact &amp; location</h3>
              <address className="not-italic text-sm space-y-1.5" style={{ color: "var(--muted)" }}>
                <p>{SITE.address}</p>
                <p>
                  Email:{" "}
                  <a href={`mailto:${SITE.helpdeskEmail}`} className="gf-footer-link font-medium">{SITE.helpdeskEmail}</a>
                </p>
                {SITE.helpdeskPhone && (
                  <p>
                    Phone:{" "}
                    <a href={`tel:${SITE.helpdeskPhone.replace(/\s/g, "")}`} className="gf-footer-link font-medium">{SITE.helpdeskPhone}</a>
                  </p>
                )}
                {SITE.officeHours && <p>Office hours: {SITE.officeHours}</p>}
              </address>
              <a href={MAPS_URL} target="_blank" rel="noreferrer noopener" className="gf-footer-link text-sm font-semibold inline-block mt-2">
                Open in Maps →
              </a>
            </div>

            <div>
              <h3 className={colTitle} style={{ color: "var(--text)" }}>Newsletter</h3>
              <p className="text-sm mb-3" style={{ color: "var(--muted)" }}>
                Occasional university updates — exams, results and new services. No spam.
              </p>
              <form onSubmit={subscribe} noValidate>
                <div className="flex flex-wrap gap-2">
                  <label className="sr-only" htmlFor="gf-newsletter-email">Email address</label>
                  <input
                    id="gf-newsletter-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@dmsm.edu"
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? "gf-newsletter-error" : undefined}
                    className={`gf-input flex-1 min-w-52 ${error ? "is-invalid" : ""}`}
                    style={{ padding: ".55rem .8rem", fontSize: 13 }}
                  />
                  <button type="submit" disabled={busy} className="gf-btn-primary nudge">
                    {busy ? <Spinner size={15} /> : null}
                    Subscribe <span className="icon" aria-hidden="true">→</span>
                  </button>
                </div>
                <label className="flex items-start gap-2 text-xs mt-3 cursor-pointer" style={{ color: "var(--muted)" }}>
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    style={{ accentColor: "var(--brand)", width: 15, height: 15, marginTop: 1 }}
                  />
                  I agree to receive occasional university updates by email.
                </label>
                {error && (
                  <p id="gf-newsletter-error" role="alert" className="text-xs font-medium mt-2" style={{ color: "var(--danger)" }}>
                    {error}
                  </p>
                )}
                {unsubscribePath && (
                  <p className="text-xs mt-2" style={{ color: "var(--muted)" }}>
                    Subscribed.{" "}
                    <a href={`${API_BASE}${unsubscribePath}`} target="_blank" rel="noreferrer noopener" className="gf-footer-link font-medium">
                      Unsubscribe anytime
                    </a>
                  </p>
                )}
              </form>
            </div>
          </div>

          {/* Bottom bar */}
          <div
            className="mt-10 pt-5 border-t flex flex-wrap items-center justify-between gap-3 text-xs"
            style={{ borderColor: "var(--border)", color: "var(--muted)" }}
          >
            <span>© {new Date().getFullYear()} {SITE.university} · GradeForge v{SITE.version}</span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="live-dot" style={{ background: online ? "var(--ok)" : "var(--danger)" }} aria-hidden="true" />
              {online ? "System online" : "Status unknown"}
            </span>
            <span className="flex items-center gap-3">
              <button type="button" className="gf-footer-link" onClick={() => goLegal("terms")}>Terms</button>
              <span aria-hidden="true">|</span>
              <button type="button" className="gf-footer-link" onClick={() => goLegal("privacy")}>Privacy</button>
              <span aria-hidden="true">|</span>
              <button type="button" className="gf-footer-link" onClick={() => goLegal("cookies")}>Cookies</button>
              <span aria-hidden="true">|</span>
              <button type="button" className="gf-footer-link" onClick={() => goLegal("credits")}>Credits</button>
            </span>
          </div>
        </div>
      </footer>
      <ScrollToTop />
      {toast.node}
    </>
  );
}
