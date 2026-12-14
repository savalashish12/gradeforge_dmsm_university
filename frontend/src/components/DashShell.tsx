import { useState, type ComponentType } from "react";
import {
  Activity, AlertTriangle, Award, BarChart3, Bell, BookMarked, BookOpen, Briefcase,
  Building2, Calendar, CheckCircle2, ChevronLeft, ChevronRight, ClipboardCheck,
  Eye, FileText, GraduationCap, HeartHandshake, Home, Layers, LifeBuoy, ListChecks,
  Network, Rocket, ShieldCheck, Trophy, TrendingUp, UserCheck, UserCircle, Users,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useStore } from "../store";
import NotificationBell from "./NotificationBell";
import VerifyBanner from "./VerifyBanner";
import { ProfileBox, ProfileMenu, UtilityBar } from "./ui";

export type NavItem = { key: string; label: string; badge?: number };

const ICONS: Record<string, ComponentType<{ size?: number; className?: string }>> = {
  overview: Home,
  assignments: FileText,
  subjects: BookOpen,
  attendance: ClipboardCheck,
  "attendance-export": ClipboardCheck,
  marks: Award,
  results: Trophy,
  performance: TrendingUp,
  placement: Briefcase,
  services: HeartHandshake,
  helpdesk: LifeBuoy,
  notifications: Bell,
  profile: UserCircle,
  departments: Building2,
  courses: GraduationCap,
  years: Calendar,
  semesters: Layers,
  divisions: Users,
  teachers: UserCheck,
  students: GraduationCap,
  approvals: CheckCircle2,
  users: Users,
  alerts: AlertTriangle,
  structure: Network,
  security: ShieldCheck,
  health: Activity,
  companies: Building2,
  drives: Rocket,
  placements: Briefcase,
  review: Eye,
  rubrics: ListChecks,
  analytics: BarChart3,
  gradebook: BookMarked,
};

function NavIcon({ navKey }: { navKey: string }) {
  const Icon = ICONS[navKey] ?? FileText;
  return <Icon size={16} className="shrink-0" />;
}

const SIDEBAR_BG = "linear-gradient(180deg,#121a52 0%,#1E2A78 42%,#2b3a9e 100%)";

export default function DashShell({
  roleLabel,
  nav,
  active,
  onNav,
  children,
  footer,
}: {
  roleLabel: string;
  nav: NavItem[];
  active: string;
  onNav: (key: string) => void;
  children: React.ReactNode;
  footer: string;
}) {
  const { token, email, logout } = useStore();
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const initials = (email ?? "GF").split("@")[0].slice(0, 2).toUpperCase();

  const me = useQuery({
    queryKey: ["me", token],
    queryFn: () => api("/auth/me", token ?? ""),
    enabled: !!token,
  });
  const profileMeta: string[] = me.data
    ? [
        me.data.role === "student" && me.data.roll_number ? `Roll ${me.data.roll_number}` : "",
        me.data.role === "student"
          ? [me.data.programme_name, me.data.division_name].filter(Boolean).join(" · ")
          : me.data.department_name ?? "",
      ].filter(Boolean)
    : [];

  const navButton = (t: NavItem, iconOnly: boolean) => (
    <button
      key={t.key}
      title={iconOnly ? t.label : undefined}
      aria-current={active === t.key ? "page" : undefined}
      onClick={() => { onNav(t.key); setDrawer(false); }}
      className={`w-full px-3 py-2 rounded-xl text-xs transition duration-200 flex items-center gap-2.5 ${
        iconOnly ? "justify-center" : "justify-between"
      } ${
        active === t.key
          ? "text-indigo-950 font-bold shadow-lg shadow-black/25 hover:brightness-110"
          : "text-indigo-100/85 hover:bg-white/10 hover:text-white hover:translate-x-0.5"
      }`}
      style={active === t.key ? { background: "linear-gradient(120deg,#F5A524,#fbbf24)" } : undefined}
    >
      <span className="flex items-center gap-2.5 min-w-0">
        <NavIcon navKey={t.key} />
        {!iconOnly && <span className="truncate">{t.label}</span>}
      </span>
      {!!t.badge && (
        <span
          className={`min-w-5 h-5 px-1 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
            active === t.key ? "bg-indigo-950 text-amber-300" : "bg-amber-400 text-indigo-950 animate-pulse"
          }`}
          aria-label={`${t.badge} pending`}
        >
          {t.badge > 99 ? "99+" : t.badge}
        </span>
      )}
    </button>
  );

  const navList = (iconOnly: boolean) => (
    <nav className="space-y-1" aria-label={`${roleLabel} sections`}>
      {nav.map((t) => navButton(t, iconOnly))}
    </nav>
  );

  const isStudent = roleLabel === "Student";
  const bottomTabs = ["overview", "attendance", "assignments", "marks", "profile"].filter((k) =>
    nav.some((n) => n.key === k),
  );

  return (
    <div className="flex h-screen text-sm" style={{ background: "#f7f8fc" }}>
      {/* Desktop sidebar */}
      <aside
        className={`border-r border-indigo-950/40 text-white hidden md:flex flex-col justify-between shrink-0 transition-all duration-300 ${collapsed ? "w-20 p-3" : "w-64 p-4"}`}
        style={{ background: SIDEBAR_BG }}
      >
        <div className="min-h-0 overflow-y-auto">
          <div className={`flex items-center mb-3 ${collapsed ? "justify-center" : "justify-between"}`}>
            {!collapsed && (
              <div className="flex items-center gap-2">
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs text-indigo-950 shadow-md"
                  style={{ background: "linear-gradient(135deg,#F5A524,#fbbf24)" }}
                >
                  GF
                </div>
                <div>
                  <h2 className="font-bold text-white leading-tight">GradeForge</h2>
                  <p className="text-[10px] text-indigo-200/80 leading-tight">DMSM University</p>
                </div>
              </div>
            )}
            <ProfileMenu onProfile={() => onNav("profile")} onLogout={logout} initials={initials} email={email ?? undefined} />
          </div>
          {!collapsed && (
            <div className="mb-4 pb-3 border-b border-white/10 text-white">
              <ProfileBox email={email ?? ""} roleLabel={roleLabel} name={me.data?.name} meta={profileMeta.length ? profileMeta : undefined} verified={me.data?.email_verified} totpEnabled={me.data?.totp_enabled} />
            </div>
          )}
          {navList(collapsed)}
        </div>
        <div className="pt-3 border-t border-white/10">
          <div className="flex items-center justify-between gap-2">
            {!collapsed && <span className="text-[11px] text-indigo-200/70">{footer}</span>}
            <button
              onClick={() => setCollapsed(!collapsed)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="ml-auto w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition"
            >
              {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setDrawer(false)} />
          <aside className="absolute left-0 top-0 bottom-0 w-64 p-4 overflow-y-auto text-white shadow-2xl" style={{ background: SIDEBAR_BG }}>
            <div className="flex justify-between items-center mb-3">
              <span className="font-bold">GradeForge</span>
              <button onClick={() => setDrawer(false)} aria-label="Close menu" className="text-indigo-100 text-lg leading-none w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 transition">✕</button>
            </div>
            <div className="mb-4 pb-2 border-b border-white/10 text-white">
              <ProfileBox email={email ?? ""} roleLabel={roleLabel} name={me.data?.name} meta={profileMeta.length ? profileMeta : undefined} verified={me.data?.email_verified} totpEnabled={me.data?.totp_enabled} />
            </div>
            {navList(false)}
            <button onClick={logout} className="mt-4 text-xs text-rose-200 underline">logout</button>
          </aside>
        </div>
      )}

      <main className="flex-1 overflow-y-auto p-4 md:p-6 pb-20 md:pb-6 min-w-0">
        <div className="md:hidden mb-3">
          <UtilityBar title={roleLabel}>
            <NotificationBell token={token ?? ""} />
            <button onClick={() => setDrawer(true)} aria-label="Open menu" className="px-2.5 py-1.5 border border-indigo-200 rounded-lg text-xs font-semibold bg-white hover:border-indigo-400 transition">Menu</button>
          </UtilityBar>
        </div>
        <div className="hidden md:block">
          <UtilityBar title={roleLabel}>
            <NotificationBell token={token ?? ""} />
          </UtilityBar>
        </div>
        <div className="w-full max-w-[1440px] mx-auto space-y-6 gf-main-content">
          <VerifyBanner token={token ?? ""} />
          <div key={active} className="gf-page-enter space-y-6">
            {children}
          </div>
        </div>
      </main>

      {/* Student bottom tab bar (mobile) */}
      {isStudent && (
        <nav aria-label="Student sections" className="fixed bottom-0 left-0 right-0 z-30 text-white border-t border-indigo-950/40 flex md:hidden shadow-2xl" style={{ background: SIDEBAR_BG }}>
          {bottomTabs.map((k) => {
            const item = nav.find((n) => n.key === k)!;
            return (
              <button
                key={k}
                onClick={() => onNav(k)}
                aria-current={active === k ? "page" : undefined}
                className={`flex-1 min-w-14 py-2 text-[10px] font-semibold flex flex-col items-center gap-1 transition ${
                  active === k ? "text-amber-300" : "text-indigo-100/75 hover:text-white"
                }`}
              >
                <NavIcon navKey={k} />
                {k === "profile" ? "More" : item.label}
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
