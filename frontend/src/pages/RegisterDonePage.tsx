import { useNavigate } from "react-router-dom";
import StaticShell from "../components/StaticShell";
import { Stepper } from "../components/ui";
import authSuccess from "../assets/maroon/auth-register-success.webp";
import authPending from "../assets/maroon/auth-pending-approval.webp";

/** UI-auth: post-registration landing (student success / staff approval timeline). */
export default function RegisterDonePage({
  pending,
  name,
  onLogin,
  onHome,
}: {
  pending: boolean;
  name: string;
  onLogin: () => void;
  onHome: () => void;
}) {
  const navigate = useNavigate();
  return (
    <StaticShell
      onHome={onHome}
      onSignIn={onLogin}
      onHelp={() => navigate("/help")}
      onLegal={(d) => navigate(`/legal/${d}`)}
    >
      <div className="gf-container flex flex-col items-center justify-center px-4" style={{ paddingBlock: "4rem 5rem" }}>
        <div
          className="gf-card gf-fade-in w-full max-w-md p-7 text-center"
          style={{ borderColor: pending ? "var(--accent)" : "var(--ok)" }}
        >
<img src={pending ? authPending : authSuccess} alt="" width={600} height={450} className="mx-auto" style={{ height: 130, width: "auto", maxWidth: "100%", objectFit: "contain" }} />
          <h1 className="text-xl font-bold mt-4" style={{ color: "var(--text)" }}>
            {pending ? "Account awaiting approval" : "Account created"}
          </h1>
          <p className="text-sm mt-2" style={{ color: "var(--muted)", lineHeight: 1.65 }}>
            {pending
              ? `Welcome, ${name}. Your staff account is pending verification by the admin office. You'll be able to sign in once it's approved.`
              : `Welcome, ${name}. Your student account is active — verify your email, then sign in.`}
          </p>
          <div className="mt-6 text-left flex justify-center">
            <Stepper
              steps={pending ? ["Submitted", "Under review", "You can sign in"] : ["Registered", "Verify email", "Dashboard"]}
              current={pending ? 0 : 1}
            />
          </div>
          <div className="flex gap-2 justify-center mt-7 flex-wrap">
            <button onClick={onLogin} className="gf-btn-primary nudge">
              Go to sign in <span className="icon" aria-hidden="true">→</span>
            </button>
            <button onClick={onHome} className="gf-btn-ghost">
              Back to home
            </button>
          </div>
        </div>
      </div>
    </StaticShell>
  );
}
