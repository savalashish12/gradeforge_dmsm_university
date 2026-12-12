import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { api } from "./lib/api";
import AuthPage from "./pages/AuthPage.tsx";
import ForgotPasswordPage from "./pages/ForgotPasswordPage.tsx";
import ResetPasswordPage from "./pages/ResetPasswordPage.tsx";
import VerifyEmailPage from "./pages/VerifyEmailPage.tsx";
import LegalPage from "./pages/LegalPage.tsx";
import HelpPage from "./pages/HelpPage.tsx";
import NotFoundPage from "./pages/NotFoundPage.tsx";
import MaintenancePage from "./pages/MaintenancePage.tsx";
import OnboardingWizard from "./pages/OnboardingWizard.tsx";
import Home from "./pages/Home.tsx";
import StudentDashboard from "./pages/StudentDashboard.tsx";
import TeacherDashboard from "./pages/TeacherDashboard.tsx";
import HODDashboard from "./pages/HODDashboard.tsx";
import AdminDashboard from "./pages/AdminDashboard.tsx";
import ErrorBoundary from "./components/ErrorBoundary.tsx";
import { type LegalDoc } from "./components/StaticShell.tsx";
import { useStore } from "./store";

const client = new QueryClient();

// Flip to true during deploys to show the maintenance page to logged-out users.
const MAINTENANCE_MODE = false;

type Page = "home" | "auth" | "forgot" | "reset" | "verify" | "legal" | "help" | "notfound";

function Shell() {
  const token = useStore((s) => s.token);
  const [page, setPage] = useState<Page>("home");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [resetToken, setResetToken] = useState("");
  const [verifyToken, setVerifyToken] = useState("");
  const [legalDoc, setLegalDoc] = useState<LegalDoc>("terms");
  const [onboardedDone, setOnboardedDone] = useState(false);

  // Role decides the landing (Phase 14 dashboards).
  const me = useQuery({
    queryKey: ["me", token],
    queryFn: () => api("/auth/me", token ?? ""),
    enabled: !!token,
  });

  // Logged out (or fresh visit) -> landing page.
  useEffect(() => {
    if (!token) {
      setPage("home");
      setOnboardedDone(false);
    }
  }, [token]);

  // Email-link flow: /?verify=TOKEN lands on the verify page even when logged out.
  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get("verify");
    if (v) {
      setVerifyToken(v);
      setPage("verify");
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  const goHome = () => setPage("home");
  const goAuth = (m: "login" | "register") => {
    setMode(m);
    setPage("auth");
  };
  const goLegal = (d: LegalDoc) => {
    setLegalDoc(d);
    setPage("legal");
  };
  const goHelp = () => setPage("help");

  if (MAINTENANCE_MODE && !token) {
    return (
      <MaintenancePage onHome={goHome} onSignIn={() => goAuth("login")} onHelp={goHelp} onLegal={goLegal} />
    );
  }

  let content: React.ReactNode;
  if (token) {
    if (!me.data) {
      content = <div className="min-h-screen flex items-center justify-center text-sm text-gray-500">Loading…</div>;
    } else if (!me.data.onboarded_at && !onboardedDone) {
      // Phase 15E: first login goes through the onboarding wizard.
      content = (
        <OnboardingWizard
          token={token}
          name={me.data.name ?? me.data.email}
          role={me.data.role}
          onDone={() => setOnboardedDone(true)}
        />
      );
    } else {
      // Role-based dashboards (Phase 14): one home per role.
      const role = me.data.role;
      if (role === "admin") content = <AdminDashboard />;
      else if (role === "hod") content = <HODDashboard />;
      else if (role === "student") content = <StudentDashboard />;
      else content = <TeacherDashboard />;
    }
  } else if (page === "forgot") {
    content = (
      <ForgotPasswordPage
        onBack={() => goAuth("login")}
        onNext={(devToken) => {
          setResetToken(devToken ?? "");
          setPage("reset");
        }}
      />
    );
  } else if (page === "reset") {
    content = (
      <ResetPasswordPage
        token={resetToken}
        onBack={() => goAuth("login")}
        onDone={() => {
          setResetToken("");
          goAuth("login");
        }}
      />
    );
  } else if (page === "verify") {
    content = (
      <VerifyEmailPage
        token={verifyToken}
        authToken={token ?? undefined}
        onBack={() => goAuth("login")}
        onDone={() => goAuth("login")}
      />
    );
  } else if (page === "legal") {
    content = (
      <LegalPage
        doc={legalDoc}
        onDoc={setLegalDoc}
        onHome={goHome}
        onSignIn={() => goAuth("login")}
        onHelp={goHelp}
      />
    );
  } else if (page === "help") {
    content = (
      <HelpPage onHome={goHome} onSignIn={() => goAuth("login")} onHelp={goHelp} onLegal={goLegal} />
    );
  } else if (page === "auth") {
    content = (
      <AuthPage
        mode={mode}
        onMode={setMode}
        onHome={goHome}
        onForgot={() => setPage("forgot")}
      />
    );
  } else if (page === "notfound") {
    content = (
      <NotFoundPage onHome={goHome} onSignIn={() => goAuth("login")} onHelp={goHelp} onLegal={goLegal} />
    );
  } else {
    content = (
      <Home
        onSignIn={() => goAuth("login")}
        onRegister={() => goAuth("register")}
        onHome={goHome}
        onLegal={goLegal}
        onHelp={goHelp}
      />
    );
  }

  return <ErrorBoundary onHome={goHome}>{content}</ErrorBoundary>;
}

export default function App() {
  return (
    <QueryClientProvider client={client}>
      <Shell />
    </QueryClientProvider>
  );
}
