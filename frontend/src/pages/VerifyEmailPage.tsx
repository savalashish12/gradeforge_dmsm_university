import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import StaticShell from "../components/StaticShell";
import { AlertBanner, Spinner } from "../components/ui";
import { Icon } from "../lib/icons";
import authVerify from "../assets/maroon/auth-verify-email.webp";
import authSuccess from "../assets/maroon/auth-register-success.webp";

/**
 * Two modes:
 * - token provided (email-link flow, public): auto-verifies on mount.
 * - no token (logged-in user): "check your inbox" + send/resend + dev verify.
 */
export default function VerifyEmailPage({
  token: initialToken,
  authToken,
  onBack,
  onDone,
}: {
  token: string;
  authToken?: string;
  onBack: () => void;
  onDone: () => void;
}) {
  const [token, setToken] = useState(initialToken);
  const [phase, setPhase] = useState<"idle" | "sending" | "sent" | "verifying" | "ok" | "fail">(
    initialToken ? "verifying" : "idle"
  );
  const [devToken, setDevToken] = useState<string | null>(null);
  const [already, setAlready] = useState(false);
  const [maskedEmail, setMaskedEmail] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const [cooldown, setCooldown] = useState(0);
  const ran = useRef(false);

  async function verify(t: string) {
    setPhase("verifying");
    setError("");
    try {
      await api(`/auth/verify-email/${encodeURIComponent(t)}`);
      setPhase("ok");
      setTimeout(onDone, 1800);
    } catch {
      setPhase("fail");
      setError("This link is invalid or has expired. Request a fresh one below.");
    }
  }

  // Auto-verify exactly once when opened with a token (email-link flow).
  useEffect(() => {
    if (initialToken && !ran.current) {
      ran.current = true;
      verify(initialToken);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialToken]);

  // Masked email for the inbox-mode hint (signed-in flow only).
  useEffect(() => {
    if (!authToken) return;
    let live = true;
    api("/auth/me", authToken)
      .then((me) => {
        if (!live || !me?.email) return;
        const [local, domain] = String(me.email).split("@");
        setMaskedEmail(`${local.slice(0, 1)}***@${domain ?? ""}`);
      })
      .catch(() => {});
    return () => { live = false; };
  }, [authToken]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  async function send() {
    if (!authToken) {
      setError("Sign in first, then request a verification link.");
      return;
    }
    setPhase("sending");
    setError("");
    try {
      const res = await api("/auth/send-verification", authToken, { method: "POST" });
      if (res.already_verified) {
        setAlready(true);
        setPhase("idle");
        setTimeout(onDone, 1500);
        return;
      }
      setDevToken(res.dev_token ?? null);
      setPhase("sent");
      setCooldown(30);
    } catch {
      setPhase("idle");
      setError("Couldn't send the email. Check the API is running and try again.");
    }
  }

  return (
    <StaticShell
      onHome={() => navigate("/")}
      onSignIn={onBack}
      onHelp={() => navigate("/help")}
      onLegal={(d) => navigate(`/legal/${d}`)}
      breadcrumbs={[{ label: "Home", onClick: () => navigate("/") }, { label: "Verify email" }]}
    >
      <div className="gf-container" style={{ maxWidth: 460, paddingBlock: "3rem" }}>
        <main className="gf-card gf-fade-in" style={{ padding: "2rem", textAlign: "center" }}>
          {phase === "verifying" && (
            <>
              <span className="flex justify-center" role="status" aria-label="Verifying"><Spinner size={34} /></span>
              <h1 className="text-xl font-bold mt-3">Verifying your email…</h1>
              <p className="text-sm text-gray-500 mt-1">One moment while we confirm your link.</p>
            </>
          )}

          {phase === "ok" && (
            <>
              <img src={authSuccess} alt="" width={600} height={450} className="mx-auto" style={{ height: 110, width: "auto", maxWidth: "100%", objectFit: "contain" }} />
              <h1 className="text-xl font-bold mt-3">Email verified</h1>
              <p className="text-sm text-gray-500 mt-1">Your address is confirmed. Taking you back…</p>
            </>
          )}

          {phase === "fail" && (
            <>
              <span className="inline-flex w-16 h-16 rounded-full items-center justify-center" style={{ background: "color-mix(in srgb, var(--warn) 16%, transparent)", color: "var(--warn)" }} aria-hidden="true"><Icon name="triangleAlert" size={28} /></span>
              <h1 className="text-xl font-bold mt-3">Link didn&apos;t work</h1>
              <div className="mt-3 text-left"><AlertBanner tone="error" title="We could not verify this link" message={error} /></div>
              {authToken ? (
                <button onClick={send} className="gf-btn-primary mt-4" style={{ width: "100%" }}>
                  Send a fresh link →
                </button>
              ) : (
                <button onClick={onBack} className="gf-btn-primary mt-4" style={{ width: "100%" }}>
                  Back to Sign In
                </button>
              )}
            </>
          )}

          {(phase === "idle" || phase === "sending" || phase === "sent") && (
            <>
              <img src={authVerify} alt="" width={600} height={450} loading="lazy" className="mx-auto mb-2" style={{ height: 110, width: "auto", maxWidth: "100%", objectFit: "contain" }} />
              <h1 className="text-xl font-bold mt-3">Check your inbox</h1>
              <p className="text-sm mt-1 mb-5" style={{ lineHeight: 1.6, color: "var(--muted)" }}>
                {maskedEmail
                  ? <>We sent a verification link to <strong style={{ color: "var(--text)" }}>{maskedEmail}</strong>. It expires in 24 hours.</>
                  : "We sent a verification link to your email. It expires in 24 hours."}
                {already ? "" : " Can't find it? Resend below."}
              </p>
              {already && (
                <p className="text-sm font-semibold" style={{ color: "#15803d" }}>
                  Already verified — taking you back…
                </p>
              )}
              {!already && (
                <button
                  onClick={send}
                  disabled={phase === "sending" || cooldown > 0}
                  className="gf-btn-primary"
                  style={{ width: "100%", opacity: phase === "sending" || cooldown > 0 ? 0.6 : 1 }}
                >
                  {phase === "sending" ? "Sending…" : cooldown > 0 ? `Resend in ${cooldown}s` : phase === "sent" ? "Resend link ↻" : "Send verification link →"}
                </button>
              )}
              {error && (
                <div className="mt-3 text-left">
                  <AlertBanner tone="error" title="Something went wrong" message={error} />
                </div>
              )}
              {devToken && (
                <div className="mt-4 p-3 text-[11px]" style={{ background: "#fef3c7", border: "1px solid #fde68a", borderRadius: "0.6rem", color: "#92400e", fontFamily: "monospace", wordBreak: "break-all" }}>
                  <strong>Dev token (remove in prod):</strong> {devToken}
                  <button
                    type="button"
                    onClick={() => { setToken(devToken); verify(devToken); }}
                    className="gf-btn-primary mt-3"
                    style={{ width: "100%" }}
                  >
                    Verify now →
                  </button>
                </div>
              )}
              <div style={{ display: token ? "none" : "block" }}>
                <p className="text-sm text-gray-500 text-center mt-5">
                  Have a link?{" "}
                  <span className="text-sm font-semibold text-blue-600">Paste the token:</span>
                </p>
                <div className="gf-row mt-2" style={{ gap: "0.5rem" }}>
                  <input
                    className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="verification token"
                    value={token}
                    onChange={(e) => setToken(e.target.value.trim())}
                  />
                  <button onClick={() => token && verify(token)} disabled={!token} className="gf-btn-primary" style={{ whiteSpace: "nowrap", opacity: token ? 1 : 0.6 }}>
                    Verify
                  </button>
                </div>
              </div>
            </>
          )}

          <p className="text-sm text-center mt-5">
            <button className="text-sm font-semibold hover:underline" style={{ color: "var(--brand)" }} onClick={onBack}>
              ← Back
            </button>
          </p>
        </main>
      </div>
    </StaticShell>
  );
}
