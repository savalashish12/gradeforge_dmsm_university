import { useState, type FormEvent } from "react";
import { api } from "../lib/api";
import { LogoLockup } from "../components/Logo";

const inputCls =
  "w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition";

export default function ForgotPasswordPage({
  onBack,
  onNext,
}: {
  onBack: () => void;
  onNext: (devToken?: string) => void;
}) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [devToken, setDevToken] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!email.includes("@")) {
      setError("Enter a valid email address.");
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
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen" style={{ display: "flex", flexDirection: "column", background: "#faf8ff", paddingBlock: "2rem" }}>
      <div style={{ width: "100%", maxWidth: 460, marginInline: "auto", paddingInline: "clamp(1rem, 4vw, 2rem)" }}>
        <button onClick={onBack} aria-label="Back to sign in" style={{ marginBottom: "1.5rem" }}>
          <LogoLockup size={34} />
        </button>

        <main className="gf-card" style={{ padding: "2rem", boxShadow: "0 20px 50px rgba(15,23,42,0.08)" }}>
          <h1 className="text-xl font-bold tracking-tight">Forgot password?</h1>
          <p className="text-sm text-gray-500 mt-1 mb-5">
            Enter your email and we'll send you a secure link to reset your password.
          </p>

          <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: "0.8rem" }}>
            <div>
              <label className="text-xs font-semibold text-gray-700 block mb-1" htmlFor="email">Email address</label>
              <input
                id="email"
                className={inputCls}
                placeholder="you@institute.edu"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            {error && (
              <p className="text-xs text-red-600" style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "0.8rem", padding: "0.65rem 0.85rem" }}>
                {error}
              </p>
            )}

            <button type="submit" disabled={busy} className="gf-btn-primary" style={{ width: "100%", opacity: busy ? 0.6 : 1 }}>
              {busy ? "Sending…" : "Send reset link →"}
            </button>
          </form>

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

          <p className="text-sm text-gray-500 text-center mt-5">
            Remember your password?{" "}
            <button className="text-sm font-semibold text-blue-600 hover:underline" onClick={onBack}>
              Back to Sign In
            </button>
          </p>
        </main>

        <p className="text-xs text-gray-400 mt-5 text-center">Authorized users only · Unauthorized access is logged.</p>
      </div>
    </div>
  );
}