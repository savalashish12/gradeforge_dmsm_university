import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import StaticShell from "../components/StaticShell";
import { AlertBanner, Countdown, Spinner } from "../components/ui";
import { Icon } from "../lib/icons";

const inputCls =
  "w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition";

/** UI-auth: forgot password with neutral confirmation + 60s resend cooldown. */
export default function ForgotPasswordPage({
  onBack,
  onNext,
}: {
  onBack: () => void;
  onNext: (devToken?: string) => void;
}) {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [devToken, setDevToken] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [cooldownEndsAt, setCooldownEndsAt] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [shaking, setShaking] = useState(false);

  // Tick once per second while the resend cooldown runs (re-renders Countdown).
  useEffect(() => {
    if (!cooldownEndsAt) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [cooldownEndsAt]);

  function fail(msg: string) {
    setError(msg);
    setShaking(true);
    window.setTimeout(() => setShaking(false), 420);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!email.includes("@")) {
      fail("Enter a valid email address.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const res = await api("/auth/forgot-password", undefined, {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      if (res.dev_token) setDevToken(res.dev_token);
      setSent(true);
      setCooldownEndsAt(Date.now() + 60000);
    } catch {
      fail("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const cooldownActive = cooldownEndsAt !== null && cooldownEndsAt > nowMs;

  return (
    <StaticShell
      onHome={() => navigate("/")}
      onSignIn={onBack}
      onHelp={() => navigate("/help")}
      onLegal={(d) => navigate(`/legal/${d}`)}
      breadcrumbs={[{ label: "Home", onClick: () => navigate("/") }, { label: "Forgot password" }]}
    >
      <div className="gf-container" style={{ maxWidth: 460, paddingBlock: "3rem" }}>
        <main className={`gf-card ${shaking ? "gf-shake" : ""}`} style={{ padding: "2rem" }}>
          <span className="inline-flex w-12 h-12 rounded-2xl items-center justify-center mb-4" style={{ background: "var(--brand-50)", color: "var(--brand)" }} aria-hidden="true">
            <Icon name="mail" size={22} />
          </span>
          <h1 className="text-xl font-bold tracking-tight" style={{ color: "var(--text)" }}>Forgot password?</h1>

          {sent ? (
            <div className="mt-3">
              <AlertBanner
                tone="success"
                title="Check your inbox"
                message={`If an account exists for ${email}, a password reset link is on its way. It expires in 60 minutes.`}
              />
              <button
                type="button"
                className="gf-btn-ghost w-full justify-center mt-4"
                disabled={cooldownActive}
                onClick={(e) => {
                  const ev = new Event("submit", { cancelable: true });
                  e.preventDefault();
                  void submit(ev as unknown as FormEvent);
                }}
              >
                {cooldownActive && cooldownEndsAt ? (
                  <>Resend in <Countdown to={new Date(cooldownEndsAt).toISOString()} /></>
                ) : (
                  "Resend link"
                )}
              </button>
            </div>
          ) : (
            <>
              <p className="text-sm mt-1 mb-5" style={{ color: "var(--muted)" }}>
                Enter your email and we&apos;ll send you a secure link to reset your password.
              </p>
              <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: "0.8rem" }} noValidate>
                <div>
                  <label className="text-xs font-semibold block mb-1" htmlFor="email" style={{ color: "var(--text)" }}>Email address</label>
                  <input
                    id="email"
                    className={`${inputCls} ${error ? "is-invalid" : ""}`}
                    placeholder="you@dmsm.edu"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    aria-invalid={Boolean(error)}
                  />
                </div>
                {error && <AlertBanner tone="error" title="Could not send the reset link" message={error} />}
                <button type="submit" disabled={busy} className="gf-btn-primary justify-center" style={{ width: "100%", opacity: busy ? 0.6 : 1 }}>
                  {busy ? <Spinner size={15} /> : null} {busy ? "Sending…" : "Send reset link →"}
                </button>
              </form>
            </>
          )}

          {devToken && (
            <div className="mt-4 p-3 text-[11px]" style={{ background: "#fef3c7", border: "1px solid #fde68a", borderRadius: "0.6rem", color: "#92400e", fontFamily: "monospace", wordBreak: "break-all" }}>
              <strong>Dev token (remove in prod):</strong> {devToken}
              <button
                type="button"
                onClick={() => onNext(devToken)}
                className="gf-btn-primary mt-3"
                style={{ width: "100%" }}
              >
                Continue to reset password →
              </button>
            </div>
          )}

          <p className="text-sm text-center mt-5" style={{ color: "var(--muted)" }}>
            Remember your password?{" "}
            <button className="text-sm font-semibold hover:underline" style={{ color: "var(--brand)" }} onClick={onBack}>
              Back to Sign In
            </button>
          </p>
        </main>
      </div>
    </StaticShell>
  );
}
