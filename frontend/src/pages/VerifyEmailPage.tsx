import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { LogoLockup } from "../components/Logo";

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
  const [error, setError] = useState("");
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
    <div className="min-h-screen" style={{ display: "flex", flexDirection: "column", background: "#faf8ff", paddingBlock: "2rem" }}>
      <div style={{ width: "100%", maxWidth: 460, marginInline: "auto", paddingInline: "clamp(1rem, 4vw, 2rem)" }}>
        <button onClick={onBack} aria-label="Back" style={{ marginBottom: "1.5rem" }}>
          <LogoLockup size={34} />
        </button>

        <main className="gf-card" style={{ padding: "2rem", boxShadow: "0 20px 50px rgba(15,23,42,0.08)", textAlign: "center" }}>
          {phase === "verifying" && (
            <>
              <span style={{ fontSize: 44 }}>✉️</span>
              <h1 className="text-xl font-bold mt-3">Verifying your email…</h1>
              <p className="text-sm text-gray-500 mt-1">One moment while we confirm your link.</p>
            </>
          )}

          {phase === "ok" && (
            <>
              <span style={{ fontSize: 48 }}>✓</span>
              <h1 className="text-xl font-bold mt-3">Email verified</h1>
              <p className="text-sm text-gray-500 mt-1">Your address is confirmed. Taking you back…</p>
            </>
          )}

          {phase === "fail" && (
            <>
              <span style={{ fontSize: 44 }}>⚠️</span>
              <h1 className="text-xl font-bold mt-3">Link didn't work</h1>
              <p className="text-sm text-red-600 mt-2">{error}</p>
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
              <span style={{ fontSize: 44 }}>📬</span>
              <h1 className="text-xl font-bold mt-3">Check your inbox</h1>
              <p className="text-sm text-gray-500 mt-1 mb-5" style={{ lineHeight: 1.6 }}>
                We sent a verification link to your email. It expires in 24 hours.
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
                <p className="text-xs text-red-600 mt-3" style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "0.8rem", padding: "0.65rem 0.85rem" }}>
                  {error}
                </p>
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

          <p className="text-sm text-gray-500 text-center mt-5">
            <button className="text-sm font-semibold text-blue-600 hover:underline" onClick={onBack}>
              ← Back
            </button>
          </p>
        </main>

        <p className="text-xs text-gray-400 mt-5 text-center">Authorized users only · Unauthorized access is logged.</p>
      </div>
    </div>
  );
}
