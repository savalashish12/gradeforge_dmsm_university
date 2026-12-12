import { useState, type FormEvent } from "react";
import { api } from "../lib/api";
import { LogoLockup } from "../components/Logo";

const inputCls =
  "w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition";

export default function ResetPasswordPage({
  token,
  onBack,
  onDone,
}: {
  token: string;
  onBack: () => void;
  onDone: () => void;
}) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  function pwScore(pw: string) {
    if (!pw) return { score: 0, label: "Minimum 8 chars", color: "#9ca3af" };
    let s = 0;
    if (pw.length >= 8) s++;
    if (/[A-Z]/.test(pw) && /[0-9]/.test(pw)) s++;
    if (/[^A-Za-z0-9]/.test(pw) && pw.length >= 10) s++;
    if (s === 1) return { score: 1, label: "Weak", color: "#dc2626" };
    if (s === 2) return { score: 2, label: "Moderate", color: "#7c3aed" };
    return { score: 3, label: "Strong", color: "#15803d" };
  }
  const pw = pwScore(password);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!token) return setError("Missing reset token.");
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    if (password !== confirm) return setError("Passwords do not match.");
    setError("");
    setBusy(true);
    try {
      await api("/auth/reset-password", undefined, {
        method: "POST",
        body: JSON.stringify({ token, new_password: password }),
      });
      setSuccess(true);
      setTimeout(() => onDone(), 1500);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Reset failed";
      setError(msg.includes("400") ? "Invalid or expired reset link." : msg);
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <div className="min-h-screen" style={{ display: "flex", flexDirection: "column", background: "#faf8ff", paddingBlock: "2rem" }}>
        <div style={{ width: "100%", maxWidth: 460, marginInline: "auto", paddingInline: "clamp(1rem, 4vw, 2rem)" }}>
          <button onClick={onBack} aria-label="Back to sign in" style={{ marginBottom: "1.5rem" }}>
            <LogoLockup size={34} />
          </button>
          <main className="gf-card" style={{ padding: "2rem", boxShadow: "0 20px 50px rgba(15,23,42,0.08)", textAlign: "center" }}>
            <p className="text-red-600">Invalid or missing reset token.</p>
            <button className="gf-btn-primary mt-4" onClick={onBack}>Back to Sign In</button>
          </main>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div className="min-h-screen" style={{ display: "flex", flexDirection: "column", background: "#faf8ff", paddingBlock: "2rem" }}>
        <div style={{ width: "100%", maxWidth: 460, marginInline: "auto", paddingInline: "clamp(1rem, 4vw, 2rem)" }}>
          <button onClick={onBack} aria-label="Back to sign in" style={{ marginBottom: "1.5rem" }}>
            <LogoLockup size={34} />
          </button>
          <main className="gf-card" style={{ padding: "2rem", boxShadow: "0 20px 50px rgba(15,23,42,0.08)", textAlign: "center" }}>
            <span style={{ fontSize: 48 }}>✓</span>
            <h1 className="text-xl font-bold mt-3">Password updated</h1>
            <p className="text-sm text-gray-500 mt-1">Your password has been reset. Redirecting to sign in…</p>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ display: "flex", flexDirection: "column", background: "#faf8ff", paddingBlock: "2rem" }}>
      <div style={{ width: "100%", maxWidth: 460, marginInline: "auto", paddingInline: "clamp(1rem, 4vw, 2rem)" }}>
        <button onClick={onBack} aria-label="Back to sign in" style={{ marginBottom: "1.5rem" }}>
          <LogoLockup size={34} />
        </button>

        <main className="gf-card" style={{ padding: "2rem", boxShadow: "0 20px 50px rgba(15,23,42,0.08)" }}>
          <h1 className="text-xl font-bold tracking-tight">Create new password</h1>
          <p className="text-sm text-gray-500 mt-1 mb-5">
            Your new password must be different from previous ones.
          </p>

          <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: "0.8rem" }}>
            <div>
              <label className="text-xs font-semibold text-gray-700 block mb-1" htmlFor="newPw">New Password</label>
              <div style={{ position: "relative" }}>
                <input
                  id="newPw"
                  className={inputCls}
                  style={{ paddingRight: "4rem" }}
                  placeholder="••••••••••••"
                  type={showPw ? "text" : "password"}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  className="text-xs text-gray-400 hover:text-gray-600"
                  style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)" }}
                >
                  {showPw ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-700 block mb-1" htmlFor="confirmPw">Confirm Password</label>
              <input
                id="confirmPw"
                className={inputCls}
                placeholder="••••••••••••"
                type={showPw ? "text" : "password"}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </div>

            {/* Strength meter */}
            <div style={{ background: "#f8fafc", borderRadius: "0.8rem", padding: "0.8rem 1rem" }}>
              <div className="gf-row" style={{ justifyContent: "space-between", marginBottom: "0.4rem" }}>
                <span className="text-[11px] text-gray-500">Password strength</span>
                <span className="text-[11px] font-bold" style={{ color: pw.color }}>{pw.label}</span>
              </div>
              <div className="gf-row" style={{ gap: 4 }}>
                {[1, 2, 3].map((b) => (
                  <div key={b} style={{ flex: 1, height: 4, borderRadius: 999, background: b <= pw.score ? pw.color : "#e5e7eb", transition: "background 0.2s" }} />
                ))}
              </div>
              <div className="gf-row text-[11px] text-gray-400 mt-2" style={{ gap: "1rem", flexWrap: "wrap" }}>
                <span style={{ color: password.length >= 8 ? "#15803d" : undefined }}>{password.length >= 8 ? "✓" : "○"} 8+ characters</span>
                <span style={{ color: /[A-Z]/.test(password) ? "#15803d" : undefined }}>{/[A-Z]/.test(password) ? "✓" : "○"} Uppercase</span>
                <span style={{ color: /[0-9]/.test(password) ? "#15803d" : undefined }}>{/[0-9]/.test(password) ? "✓" : "○"} Number</span>
                <span style={{ color: /[^A-Za-z0-9]/.test(password) ? "#15803d" : undefined }}>{/[^A-Za-z0-9]/.test(password) ? "✓" : "○"} Special char</span>
              </div>
            </div>

            {error && (
              <p className="text-xs text-red-600" style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "0.8rem", padding: "0.65rem 0.85rem" }}>
                {error}
              </p>
            )}

            <button type="submit" disabled={busy} className="gf-btn-primary" style={{ width: "100%", opacity: busy ? 0.6 : 1 }}>
              {busy ? "Resetting…" : "Reset password →"}
            </button>
          </form>

          <p className="text-sm text-gray-500 text-center mt-5">
            Back to{" "}
            <button className="text-sm font-semibold text-blue-600 hover:underline" onClick={onBack}>
              Sign In
            </button>
          </p>
        </main>

        <p className="text-xs text-gray-400 mt-5 text-center">Authorized users only · Unauthorized access is logged.</p>
      </div>
    </div>
  );
}