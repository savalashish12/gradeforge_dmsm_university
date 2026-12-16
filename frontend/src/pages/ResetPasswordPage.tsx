import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import StaticShell from "../components/StaticShell";
import { AlertBanner, PasswordMeter, Spinner } from "../components/ui";
import { Icon } from "../lib/icons";

const inputCls =
  "w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition";

/** UI-auth: reset password with PasswordMeter, rules checklist and expired-link state. */
export default function ResetPasswordPage({
  token,
  onBack,
  onDone,
}: {
  token: string;
  onBack: () => void;
  onDone: () => void;
}) {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [expired, setExpired] = useState(false);
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shaking, setShaking] = useState(false);

  function fail(msg: string, isExpired = false) {
    setError(msg);
    setExpired(isExpired);
    setShaking(true);
    window.setTimeout(() => setShaking(false), 420);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!token) return fail("Missing reset token.", true);
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return fail("Password must be at least 8 characters and include letters and numbers.");
    }
    if (password !== confirm) return fail("Passwords do not match.");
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
      if (msg.includes("400") || msg.toLowerCase().includes("invalid or expired")) {
        fail("This reset link is invalid or has expired. Request a new one below.", true);
      } else {
        fail(msg);
      }
    } finally {
      setBusy(false);
    }
  }

  const shellProps = {
    onHome: () => navigate("/"),
    onSignIn: onBack,
    onHelp: () => navigate("/help"),
    onLegal: (d: "terms" | "privacy" | "cookies" | "credits") => navigate(`/legal/${d}`),
  };

  if (!token) {
    return (
      <StaticShell {...shellProps} breadcrumbs={[{ label: "Home", onClick: () => navigate("/") }, { label: "Reset password" }]}>
        <div className="gf-container" style={{ maxWidth: 460, paddingBlock: "3rem" }}>
          <main className="gf-card text-center" style={{ padding: "2rem" }}>
            <span className="inline-flex w-14 h-14 rounded-full items-center justify-center mb-3 mx-auto" style={{ background: "color-mix(in srgb, var(--danger) 12%, transparent)", color: "var(--danger)" }} aria-hidden="true">
              <Icon name="xCircle" size={26} />
            </span>
            <h1 className="text-xl font-bold" style={{ color: "var(--text)" }}>Link expired</h1>
            <p className="text-sm mt-1.5" style={{ color: "var(--muted)" }}>
              This reset link is missing or has already been used. Request a fresh one from the sign-in page.
            </p>
            <button className="gf-btn-primary mt-5" onClick={onBack}>Request a new link</button>
          </main>
        </div>
      </StaticShell>
    );
  }

  if (success) {
    return (
      <StaticShell {...shellProps} breadcrumbs={[{ label: "Home", onClick: () => navigate("/") }, { label: "Reset password" }]}>
        <div className="gf-container" style={{ maxWidth: 460, paddingBlock: "3rem" }}>
          <main className="gf-card text-center gf-fade-in" style={{ padding: "2rem" }}>
            <span className="inline-flex w-14 h-14 rounded-full items-center justify-center mb-3 mx-auto" style={{ background: "color-mix(in srgb, var(--ok) 14%, transparent)", color: "var(--ok)" }} aria-hidden="true">
              <Icon name="ok" size={28} />
            </span>
            <h1 className="text-xl font-bold mt-1" style={{ color: "var(--text)" }}>Password updated</h1>
            <p className="text-sm mt-1" style={{ color: "var(--muted)" }}>Your password has been reset. Redirecting to sign in…</p>
          </main>
        </div>
      </StaticShell>
    );
  }

  return (
    <StaticShell {...shellProps} breadcrumbs={[{ label: "Home", onClick: () => navigate("/") }, { label: "Reset password" }]}>
      <div className="gf-container" style={{ maxWidth: 460, paddingBlock: "3rem" }}>
        <main className={`gf-card ${shaking ? "gf-shake" : ""}`} style={{ padding: "2rem" }}>
          <span className="inline-flex w-12 h-12 rounded-2xl items-center justify-center mb-4" style={{ background: "var(--brand-50)", color: "var(--brand)" }} aria-hidden="true">
            <Icon name="security" size={22} />
          </span>
          <h1 className="text-xl font-bold tracking-tight" style={{ color: "var(--text)" }}>Create new password</h1>
          <p className="text-sm mt-1 mb-5" style={{ color: "var(--muted)" }}>
            At least 8 characters with letters and numbers.
          </p>

          {expired && (
            <div className="mb-4">
              <AlertBanner
                tone="error"
                title="Link expired"
                message={error}
              />
              <button type="button" className="gf-btn-ghost mt-3" onClick={onBack}>Request a new link</button>
            </div>
          )}

          <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: "0.8rem" }} noValidate>
            <div>
              <label className="text-xs font-semibold block mb-1" htmlFor="newPw" style={{ color: "var(--text)" }}>New Password</label>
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
                  aria-pressed={showPw}
                  aria-label={showPw ? "Hide password" : "Show password"}
                  className="text-xs inline-flex items-center gap-1"
                  style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", color: "var(--brand)" }}
                >
                  <Icon name={showPw ? "eyeOff" : "eye"} size={14} /> {showPw ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold block mb-1" htmlFor="confirmPw" style={{ color: "var(--text)" }}>Confirm Password</label>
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

            <div style={{ background: "var(--bg)", borderRadius: "0.8rem", padding: "0.8rem 1rem" }}>
              <PasswordMeter password={password} />
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] mt-2" style={{ color: "var(--muted)" }}>
                {[
                  { ok: password.length >= 8, label: "8+ characters" },
                  { ok: /[A-Za-z]/.test(password), label: "Letter" },
                  { ok: /\d/.test(password), label: "Number" },
                  { ok: password === confirm && password.length > 0, label: "Passwords match" },
                ].map((r) => (
                  <span key={r.label} className="inline-flex items-center gap-1" style={{ color: r.ok ? "#15803d" : undefined }}>
                    {r.ok ? <Icon name="ok" size={13} /> : "○"} {r.label}
                  </span>
                ))}
              </div>
            </div>

            {error && !expired && (
              <AlertBanner tone="error" title="Could not reset password" message={error} />
            )}

            <button type="submit" disabled={busy} className="gf-btn-primary justify-center" style={{ width: "100%", opacity: busy ? 0.6 : 1 }}>
              {busy ? <Spinner size={15} /> : null} {busy ? "Resetting…" : "Reset password →"}
            </button>
          </form>

          <p className="text-sm text-center mt-5" style={{ color: "var(--muted)" }}>
            Back to{" "}
            <button className="text-sm font-semibold hover:underline" style={{ color: "var(--brand)" }} onClick={onBack}>
              Sign In
            </button>
          </p>
        </main>
      </div>
    </StaticShell>
  );
}
