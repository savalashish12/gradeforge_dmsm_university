import { Suspense, lazy, useEffect, useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api } from "./lib/api";
import { canAccess, homeForRole } from "./lib/guards";
import { Skeleton } from "./components/ui";
import AuthPage from "./pages/AuthPage.tsx";
import ForgotPasswordPage from "./pages/ForgotPasswordPage.tsx";
import ResetPasswordPage from "./pages/ResetPasswordPage.tsx";
import VerifyEmailPage from "./pages/VerifyEmailPage.tsx";
import DocVerifyPage, { VerifyEntryPage } from "./pages/DocVerifyPage.tsx";
import LegalPage from "./pages/LegalPage.tsx";
import HelpPage from "./pages/HelpPage.tsx";
import NotFoundPage from "./pages/NotFoundPage.tsx";
import MaintenancePage from "./pages/MaintenancePage.tsx";
import OnboardingWizard from "./pages/OnboardingWizard.tsx";
import RegisterDonePage from "./pages/RegisterDonePage";
import Home from "./pages/Home.tsx";
import { AcademicsPage, ContactPage, FeaturesPage, HowItWorksPage } from "./pages/PublicPages.tsx";
import ErrorBoundary from "./components/ErrorBoundary.tsx";
import { type LegalDoc } from "./components/StaticShell.tsx";
import { useStore } from "./store";

const StudentDashboard = lazy(() => import("./pages/StudentDashboard.tsx"));
const TeacherDashboard = lazy(() => import("./pages/TeacherDashboard.tsx"));
const HODDashboard = lazy(() => import("./pages/HODDashboard.tsx"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard.tsx"));
const TpOfficerDashboard = lazy(() => import("./pages/TpOfficerDashboard.tsx"));
// UI-0: dev-only kit gallery (never in production bundle routing).
const UiGallery = import.meta.env.DEV ? lazy(() => import("./pages/UiGallery")) : null;

const client = new QueryClient();

function LoadingScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center px-4" style={{ background: "#f7f8fc" }}>
      <div className="w-full max-w-md">
        <Skeleton lines={4} />
      </div>
    </div>
  );
}

function useMe() {
  const token = useStore((s) => s.token);
  const q = useQuery({
    queryKey: ["me", token],
    queryFn: () => api("/auth/me", token ?? ""),
    enabled: !!token,
    // Fail fast: a stale persisted token must redirect to login immediately,
    // not sit in React Query's retry backoff showing a blank loader.
    retry: false,
  });
  return { token, ...q };
}

function RequireRole({ allowed, base, children }: { allowed: string[]; base: string; children: ReactNode }) {
  const { token, data: me, isLoading, isError } = useMe();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const logout = useStore((s) => s.logout);
  const [onboardedDone, setOnboardedDone] = useState(false);

  useEffect(() => {
    if (!token) navigate("/login", { replace: true });
  }, [token, navigate]);

  // Stale persisted token (other browser / after reseed): /auth/me keeps
  // returning 401 — clear the session and go to login instead of spinning.
  useEffect(() => {
    if (isError) {
      logout();
      navigate("/login", { replace: true });
    }
  }, [isError, logout, navigate]);

  if (!token || isLoading) return <LoadingScreen />;
  if (isError || !me) return null;
  if (!canAccess(me.role, allowed)) return <Navigate to={homeForRole(me.role)} replace />;
  if (!me.onboarded_at && !onboardedDone) {
    return (
      <OnboardingWizard
        token={token}
        name={me.name ?? me.email}
        role={me.role}
        onDone={() => {
          setOnboardedDone(true);
          qc.invalidateQueries({ queryKey: ["me"] });
          navigate(base, { replace: true });
        }}
      />
    );
  }
  return <>{children}</>;
}

function RootRoute() {
  const { token, data: me, isLoading } = useMe();
  const navProps = usePublicNav();
  if (token) {
    if (isLoading || !me) return <LoadingScreen />;
    return <Navigate to={homeForRole(me.role)} replace />;
  }
  return <Home {...navProps} />;
}

function usePublicNav() {
  const navigate = useNavigate();
  return {
    onHome: () => navigate("/"),
    onSignIn: () => navigate("/login"),
    onRegister: () => navigate("/register"),
    onHelp: () => navigate("/help"),
    onLegal: (d: LegalDoc) => navigate(`/legal/${d}`),
  };
}

function AuthRoute({ mode }: { mode: "login" | "register" }) {
  const navigate = useNavigate();
  const token = useStore((s) => s.token);
  const { data: me } = useMe();
  useEffect(() => {
    if (token && me) navigate(homeForRole(me.role), { replace: true });
  }, [token, me, navigate]);
  return (
    <AuthPage
      mode={mode}
      onMode={(m) => navigate(m === "login" ? "/login" : "/register")}
      onHome={() => navigate("/")}
      onForgot={() => navigate("/forgot-password")}
    />
  );
}

function Shell() {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const pub = usePublicNav();
  const token = useStore((s) => s.token);
  // UI-2: gf:unauthorized (401) is handled by DashShell's session-expired modal.

  // Legacy deep links: /?verify=TOKEN and /?doc=CODE
  useEffect(() => {
    const verify = params.get("verify");
    const doc = params.get("doc");
    if (verify && location.pathname === "/") navigate(`/verify-email?token=${encodeURIComponent(verify)}`, { replace: true });
    if (doc && location.pathname === "/") navigate(`/verify/${encodeURIComponent(doc)}`, { replace: true });
  }, [params, location.pathname, navigate]);

  const fallback = (
    <Suspense fallback={<LoadingScreen />}>
      <Routes>
        <Route path="/" element={<RootRoute />} />
        <Route path="/academics/*" element={<AcademicsPage {...pub} onNavigate={(p) => navigate(p === "how" ? "/how-it-works" : `/${p}`)} />} />
        <Route path="/features" element={<FeaturesPage {...pub} onNavigate={(p) => navigate(p === "how" ? "/how-it-works" : `/${p}`)} />} />
        <Route path="/how-it-works" element={<HowItWorksPage {...pub} onNavigate={(p) => navigate(p === "how" ? "/how-it-works" : `/${p}`)} />} />
        <Route path="/contact" element={<ContactPage {...pub} onNavigate={(p) => navigate(p === "how" ? "/how-it-works" : `/${p}`)} />} />
        <Route path="/login" element={<AuthRoute mode="login" />} />
        <Route path="/register" element={<AuthRoute mode="register" />} />
        <Route
          path="/register/done"
          element={
            <RegisterDoneRoute
              onLogin={() => navigate("/login")}
              onHome={() => navigate("/")}
            />
          }
        />
        <Route
          path="/forgot-password"
          element={
            <ForgotPasswordPage
              onBack={() => navigate("/login")}
              onNext={(devToken) => navigate(`/reset-password${devToken ? `?token=${encodeURIComponent(devToken)}` : ""}`)}
            />
          }
        />
        <Route
          path="/reset-password"
          element={
            <ResetPasswordPage
              token={params.get("token") ?? ""}
              onBack={() => navigate("/login")}
              onDone={() => navigate("/login")}
            />
          }
        />
        <Route
          path="/verify-email"
          element={
            <VerifyEmailPage
              token={params.get("token") ?? params.get("verify") ?? ""}
              authToken={token ?? undefined}
              onBack={() => navigate("/login")}
              onDone={() => navigate("/login")}
            />
          }
        />
        <Route path="/verify" element={<VerifyEntryPage onHome={() => navigate("/")} onSignIn={() => navigate("/login")} onHelp={() => navigate("/help")} onLegal={(d) => navigate(`/legal/${d}`)} />} />
        <Route path="/verify/:code" element={<DocVerifyRoute onHome={() => navigate("/")} />} />
        <Route path="/legal" element={<Navigate to="/legal/terms" replace />} />
        <Route path="/legal/:doc" element={<LegalRoute {...pub} />} />
        <Route path="/help/*" element={<HelpPage {...pub} />} />
        <Route path="/maintenance" element={<MaintenancePage {...pub} />} />
        <Route
          path="/student/*"
          element={
            <RequireRole allowed={["student"]} base="/student">
              <StudentDashboard />
            </RequireRole>
          }
        />
        <Route
          path="/teacher/*"
          element={
            <RequireRole allowed={["instructor"]} base="/teacher">
              <TeacherDashboard />
            </RequireRole>
          }
        />
        <Route
          path="/hod/*"
          element={
            <RequireRole allowed={["hod"]} base="/hod">
              <HODDashboard />
            </RequireRole>
          }
        />
        <Route
          path="/admin/*"
          element={
            <RequireRole allowed={["admin"]} base="/admin">
              <AdminDashboard />
            </RequireRole>
          }
        />
        <Route
          path="/tp-officer/*"
          element={
            <RequireRole allowed={["tp_officer"]} base="/tp-officer">
              <TpOfficerDashboard />
            </RequireRole>
          }
        />
        {import.meta.env.DEV && UiGallery && (
          <Route path="/ui-gallery" element={<UiGallery />} />
        )}
        <Route path="*" element={<NotFoundPage {...pub} />} />
      </Routes>
    </Suspense>
  );

  return <ErrorBoundary onHome={() => navigate("/")}>{fallback}</ErrorBoundary>;
}

function LegalRoute({ onHome, onSignIn, onHelp }: ReturnType<typeof usePublicNav>) {
  const { doc } = useParams();
  const navigate = useNavigate();
  const valid: LegalDoc[] = ["terms", "privacy", "cookies", "credits"];
  const current = (valid.includes(doc as LegalDoc) ? doc : "terms") as LegalDoc;
  return (
    <LegalPage
      doc={current}
      onDoc={(d) => navigate(`/legal/${d}`)}
      onHome={onHome}
      onSignIn={onSignIn}
      onHelp={onHelp}
    />
  );
}

function DocVerifyRoute({ onHome }: { onHome: () => void }) {
  const { code } = useParams();
  return <DocVerifyPage code={code ?? ""} onHome={onHome} />;
}

function RegisterDoneRoute({ onLogin, onHome }: { onLogin: () => void; onHome: () => void }) {
  const [params] = useSearchParams();
  const pending = params.get("pending") === "1" || params.get("pending") === "true";
  return <RegisterDonePage pending={pending} name={params.get("name") ?? ""} onLogin={onLogin} onHome={onHome} />;
}

export default function App() {
  return (
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <Shell />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
