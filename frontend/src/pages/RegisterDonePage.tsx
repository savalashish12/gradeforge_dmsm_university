import { LogoLockup } from "../components/Logo";
import { Stepper } from "../components/ui";

/** P8: post-registration landing (student success / staff waiting-for-approval timeline). */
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
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-10" style={{ background: "#f7f8fc" }}>
      <button onClick={onHome} aria-label="Back to home" className="mb-6">
        <LogoLockup size={32} />
      </button>
      <div className={`w-full max-w-md bg-white border rounded-xl p-6 shadow-xs text-center ${pending ? "border-amber-300" : "border-green-300"}`}>
        <div className={`mx-auto w-14 h-14 rounded-full flex items-center justify-center text-2xl font-bold ${pending ? "bg-amber-100 text-amber-700" : "bg-green-100 text-green-700"}`}>
          {pending ? "◷" : "✓"}
        </div>
        <h1 className="text-lg font-bold text-gray-900 mt-3">
          {pending ? "Account awaiting approval" : "Account created"}
        </h1>
        <p className="text-xs text-gray-500 mt-1">
          {pending
            ? `Welcome, ${name}. Your staff account is pending verification by the admin office. You'll be able to sign in once it's approved.`
            : `Welcome, ${name}. Your student account is active — verify your email, then sign in.`}
        </p>
        <div className="mt-5 text-left">
          <Stepper
            steps={pending ? ["Submitted", "Admin approval", "Active"] : ["Registered", "Verify email", "Dashboard"]}
            current={pending ? 0 : 1}
          />
        </div>
        <div className="flex gap-2 justify-center mt-6">
          <button onClick={onLogin} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold">
            Go to sign in
          </button>
          <button onClick={onHome} className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-medium border">
            Back to home
          </button>
        </div>
      </div>
    </div>
  );
}
