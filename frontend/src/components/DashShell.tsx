import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useStore } from "../store";
import NotificationBell from "./NotificationBell";
import VerifyBanner from "./VerifyBanner";
import ThemeToggle from "./ThemeToggle";
import LanguageSwitcher from "./LanguageSwitcher";
import { LogoLockup } from "./Logo";
import { Icon } from "../lib/icons";
import { SIDEBAR_ICONS } from "../lib/sidebarIcons";
import {
  AlertBanner, Breadcrumbs, CommandPalette, Drawer, Modal, ProfileBox, ProfileMenu,
  ScrollToTop, Tooltip, type CommandItem,
} from "./ui";

export type NavItem = { key: string; label: string; badge?: number; group?: string };

const SIDEBAR_BG = "linear-gradient(180deg,#121a52 0%,#1E2A78 42%,#2b3a9e 100%)";
const COLLAPSE_KEY = "gf-sidebar-collapsed";

/**
 * UI-2 dashboard chrome. Props unchanged ({roleLabel, nav, active, onNav,
 * children, footer}); nav items may carry an optional `group` for section
 * headings in the sidebar.
 */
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
  const navigate = useNavigate();
  const [drawer, setDrawer] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try { return localStorage.getItem(COLLAPSE_KEY) === "1"; } catch { return false; }
  });

  useEffect(() => {
    try { localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0"); } catch { /* ignore */ }
  }, [collapsed]);

  const me = useQuery({
    queryKey: ["me", token],
    queryFn: () => api("/auth/me", token ?? ""),
    enabled: !!token,
  });
  const health = useQuery({
    queryKey: ["health"],
    queryFn: () => api("/health"),
    refetchInterval: 30000,
  });
  const online = health.data ? health.data.status === "ok" : true;
  const healthSettled = health.dataUpdatedAt > 0;
  const lastChecked = health.dataUpdatedAt
    ? new Date(health.dataUpdatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
    : null;

  const profileMeta: string[] = me.data
    ? [
        me.data.role === "student" && me.data.roll_number ? `Roll ${me.data.roll_number}` : "",
        me.data.role === "student"
          ? [me.data.programme_name, me.data.division_name].filter(Boolean).join(" · ")
          : me.data.department_name ?? "",
      ].filter(Boolean)
    : [];

  const activeItem = nav.find((n) => n.key === active);
  const activeLabel = activeItem?.label ?? roleLabel;
  const hasNav = (key: string) => nav.some((n) => n.key === key);
  const firstKey = nav[0]?.key ?? "overview";
  const helpKey = hasNav("helpdesk") ? "helpdesk" : hasNav("profile") ? "profile" : firstKey;
  const profileKey = hasNav("profile") ? "profile" : firstKey;
  const notificationsKey = hasNav("notifications") ? "notifications" : profileKey;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    const onUnauthorized = () => setSessionExpired(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("gf:unauthorized", onUnauthorized);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("gf:unauthorized", onUnauthorized);
    };
  }, []);

  const paletteItems: CommandItem[] = nav.map((n) => ({
    id: `nav-${n.key}`,
    label: n.label,
    hint: n.group ?? roleLabel,
    onSelect: () => onNav(n.key),
  }));

  const renderNav = (iconOnly: boolean, closeDrawer?: () => void) => {
    let lastGroup: string | undefined;
    return (
      <nav className="space-y-1" aria-label={`${roleLabel} sections`}>
        {nav.map((t) => {
          const showGroup = Boolean(t.group && t.group !== lastGroup);
          lastGroup = t.group;
          return (
            <div key={t.key}>
              {showGroup && (iconOnly
                ? <div className="border-t border-white/10 my-2 mx-2" aria-hidden="true" />
                : <div className="px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-widest text-indigo-200/60">{t.group}</div>)}
              <button
                type="button"
                title={iconOnly ? t.label : undefined}
                aria-current={active === t.key ? "page" : undefined}
                onClick={() => { onNav(t.key); closeDrawer?.(); }}
                className={`side-link w-full px-3 py-2 rounded-xl text-xs flex items-center gap-2.5 transition ${
                  iconOnly ? "justify-center" : "justify-between"
                } ${active === t.key ? "is-active" : ""}`}
                style={active === t.key ? undefined : { color: "#E0E7FF" }}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon name={SIDEBAR_ICONS[t.key] ?? "overview"} size={17} className="icon shrink-0" />
                  {!iconOnly && <span className="truncate">{t.label}</span>}
                </span>
                {!!t.badge && (
                  <>
                    {!iconOnly && (
                      <span className="nav-badge min-w-5 h-5 px-1 rounded-full bg-amber-400 text-indigo-950 text-[10px] font-bold flex items-center justify-center shrink-0" aria-label={`${t.badge} pending`}>
                        {t.badge > 99 ? "99+" : t.badge}
                      </span>
                    )}
                    {iconOnly && (
                      <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-400" aria-label={`${t.badge} pending`} />
                    )}
                  </>
                )}
              </button>
            </div>
          );
        })}
      </nav>
    );
  };

  const isStudent = roleLabel === "Student";
  const bottomTabs = ["overview", "attendance", "assignments", "marks", "profile"].filter((k) =>
    nav.some((n) => n.key === k),
  );

  const statusPill = (
    <span
      className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap"
      style={{
        background: online ? "color-mix(in srgb, var(--ok) 12%, var(--surface))" : "color-mix(in srgb, var(--danger) 10%, var(--surface))",
        color: online ? "var(--ok)" : "var(--danger)",
        borderColor: "var(--border)",
      }}
    >
      <span className="live-dot" style={{ background: online ? "var(--ok)" : "var(--danger)" }} aria-hidden="true" />
      {online ? "System online" : "Degraded"}
    </span>
  );

  return (
    <div className="flex h-screen text-sm" style={{ background: "var(--bg)", color: "var(--text)" }}>
      <a href="#gf-main" className="skip-link">Skip to content</a>

      {/* Desktop sidebar */}
      <aside
        className={`border-r text-white hidden lg:flex flex-col justify-between shrink-0 transition-all duration-300 relative ${collapsed ? "w-[72px] p-3" : "w-[264px] p-4"}`}
        style={{ background: SIDEBAR_BG }}
        aria-label={`${roleLabel} sidebar`}
      >
        <div className="min-h-0 overflow-y-auto overflow-x-hidden">
          <div className={`flex items-center mb-4 ${collapsed ? "justify-center" : "justify-between"}`}>
            {!collapsed && (
              <div className="flex items-center gap-2.5 min-w-0">
                <LogoLockup light size={30} />
                <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full bg-amber-400 text-indigo-950 shrink-0">
                  {roleLabel}
                </span>
              </div>
            )}
            {collapsed && <LogoLockup light size={30} />}
          </div>
          {renderNav(collapsed)}
        </div>

        <div className="pt-3 border-t border-white/10 space-y-1.5">
          <button
            type="button"
            title={collapsed ? "Help" : undefined}
            onClick={() => onNav(helpKey)}
            className={`side-link w-full px-3 py-2 rounded-xl text-xs flex items-center gap-2.5 ${collapsed ? "justify-center" : ""}`}
            style={{ color: "#E0E7FF" }}
          >
            <Icon name="helpdesk" size={17} className="icon shrink-0" />
            {!collapsed && <span>Help</span>}
          </button>
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={`side-link w-full px-3 py-2 rounded-xl text-xs flex items-center gap-2.5 ${collapsed ? "justify-center" : ""}`}
            style={{ color: "#E0E7FF" }}
          >
            <Icon name={collapsed ? "chevronRight" : "chevronLeft"} size={17} className="icon shrink-0" />
            {!collapsed && <span>Collapse</span>}
          </button>
          {/* Mini profile row */}
          <div className={`flex items-center gap-2 px-1 ${collapsed ? "justify-center" : ""}`}>
            {collapsed ? (
              <span title={me.data?.name ?? email ?? ""}>
                <ProfileMenu
                  onProfile={() => onNav(profileKey)}
                  onLogout={logout}
                  email={email ?? undefined}
                  name={me.data?.name}
                  roleLabel={roleLabel}
                  verified={me.data?.email_verified}
                  totpEnabled={me.data?.totp_enabled}
                  onSecurity={() => onNav(profileKey)}
                  onNotifications={() => onNav(notificationsKey)}
                  onHelp={() => onNav(helpKey)}
                />
              </span>
            ) : (
              <>
                <span className="flex-1 min-w-0 text-white">
                  <ProfileBox
                    email={email ?? ""}
                    roleLabel={roleLabel}
                    name={me.data?.name}
                    meta={profileMeta.length ? profileMeta : undefined}
                    verified={me.data?.email_verified}
                    totpEnabled={me.data?.totp_enabled}
                  />
                </span>
                <button
                  type="button"
                  onClick={logout}
                  aria-label="Sign out"
                  title="Sign out"
                  className="shrink-0 w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition"
                >
                  <Icon name="close" size={15} />
                </button>
              </>
            )}
          </div>
          {!collapsed && <p className="text-[10px] text-indigo-200/60 px-1">{footer}</p>}
        </div>
      </aside>

      {/* Mobile drawer (kit Drawer: focus trap + scroll lock) */}
      <Drawer open={drawer} title={`${roleLabel} menu`} onClose={() => setDrawer(false)}>
        <div className="text-white rounded-2xl p-4 mb-4" style={{ background: SIDEBAR_BG }}>
          <ProfileBox
            email={email ?? ""}
            roleLabel={roleLabel}
            name={me.data?.name}
            meta={profileMeta.length ? profileMeta : undefined}
            verified={me.data?.email_verified}
            totpEnabled={me.data?.totp_enabled}
          />
        </div>
        {renderNav(false, () => setDrawer(false))}
        <button
          type="button"
          onClick={() => { setDrawer(false); logout(); }}
          className="mt-5 text-xs font-semibold underline"
          style={{ color: "var(--danger)" }}
        >
          Sign out
        </button>
      </Drawer>

      <main id="gf-main" tabIndex={-1} className="flex-1 overflow-y-auto min-w-0 flex flex-col">
        {/* Topbar */}
        <div className="glass-header">
          <div className="flex items-center gap-2.5 px-4 md:px-6" style={{ minHeight: 60 }}>
            <button
              type="button"
              onClick={() => setDrawer(true)}
              aria-label="Open menu"
              className="lg:hidden gf-btn-ghost"
              style={{ padding: ".45rem .55rem" }}
            >
              <Icon name="menu" size={18} />
            </button>
            <div className="hidden md:flex flex-col min-w-0 flex-1">
              <Breadcrumbs
                items={[
                  { label: roleLabel, onClick: () => onNav(firstKey) },
                  { label: activeLabel },
                ]}
              />
              <span className="text-base font-bold leading-tight truncate" style={{ color: "var(--text)" }} aria-hidden="true">
                {activeLabel}
              </span>
            </div>
            <span className="md:hidden text-base font-bold truncate flex-1" style={{ color: "var(--text)" }}>
              {activeLabel}
            </span>
            <span className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                aria-label="Search pages (Ctrl+K)"
                className="gf-input hidden sm:inline-flex items-center gap-2 text-xs"
                style={{ padding: ".5rem .8rem", minWidth: 150, color: "var(--muted)" }}
              >
                <Icon name="search" size={14} />
                <span className="flex-1 text-left">Search…</span>
                <kbd className="text-[10px] font-bold px-1.5 py-0.5 rounded border" style={{ borderColor: "var(--border)", background: "var(--brand-50)", color: "var(--brand)" }}>Ctrl K</kbd>
              </button>
              <button
                type="button"
                aria-label="Search pages (Ctrl+K)"
                className="sm:hidden gf-btn-ghost"
                style={{ padding: ".45rem .55rem" }}
                onClick={() => setPaletteOpen(true)}
              >
                <Icon name="search" size={17} />
              </button>
              <span className="hidden xl:inline-flex text-[11px] font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap" style={{ borderColor: "var(--border)", color: "var(--muted)", background: "var(--surface)" }}>
                AY 2026-27
              </span>
              <span className="hidden md:inline-flex">
                {lastChecked ? <Tooltip label={`Last checked ${lastChecked}`}>{statusPill}</Tooltip> : statusPill}
              </span>
              <span className="hidden md:inline-flex"><LanguageSwitcher /></span>
              <ThemeToggle />
              <NotificationBell token={token ?? ""} />
              <ProfileMenu
                onProfile={() => onNav(profileKey)}
                onLogout={logout}
                email={email ?? undefined}
                name={me.data?.name}
                roleLabel={roleLabel}
                verified={me.data?.email_verified}
                totpEnabled={me.data?.totp_enabled}
                onSecurity={() => onNav(profileKey)}
                onNotifications={() => onNav(notificationsKey)}
                onHelp={() => onNav(helpKey)}
              />
            </span>
          </div>
        </div>

        <div className="flex-1 w-full max-w-[1440px] mx-auto px-4 md:px-6 py-5 pb-24 lg:pb-8 space-y-5 gf-main-content">
          {healthSettled && !online && (
            <AlertBanner
              tone="error"
              title="Connection issue"
              message="The API could not be reached. You are seeing the last loaded data — please retry shortly."
            />
          )}
          <VerifyBanner token={token ?? ""} />
          <div key={active} className="gf-page-enter space-y-6">
            {children}
          </div>
        </div>

        {/* Slim footer */}
        <footer className="border-t mt-auto" style={{ borderColor: "var(--border)", color: "var(--muted)" }}>
          <div className="max-w-[1440px] mx-auto px-4 md:px-6 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
            <span>{footer}</span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="live-dot" style={{ background: online ? "var(--ok)" : "var(--danger)" }} aria-hidden="true" />
              {online ? "System online" : "Degraded"}
            </span>
            <span className="ml-auto flex items-center gap-3">
              <button type="button" className="gf-footer-link font-semibold" onClick={() => onNav(helpKey)}>Help</button>
              <span aria-hidden="true">|</span>
              <button type="button" className="gf-footer-link font-semibold" onClick={() => navigate("/legal/terms")}>Terms</button>
            </span>
          </div>
        </footer>
      </main>

      {/* Student bottom tab bar (mobile) */}
      {isStudent && (
        <nav aria-label="Student sections" className="fixed bottom-0 left-0 right-0 z-30 text-white border-t border-indigo-950/40 flex lg:hidden shadow-2xl" style={{ background: SIDEBAR_BG }}>
          {bottomTabs.map((k) => {
            const item = nav.find((n) => n.key === k)!;
            return (
              <button
                key={k}
                type="button"
                onClick={() => onNav(k)}
                aria-current={active === k ? "page" : undefined}
                className={`flex-1 min-w-14 py-2 text-[10px] font-semibold flex flex-col items-center gap-1 transition ${
                  active === k ? "text-amber-300" : "text-indigo-100/75 hover:text-white"
                }`}
              >
                <Icon name={SIDEBAR_ICONS[k] ?? "overview"} size={18} />
                {k === "profile" ? "More" : item.label}
              </button>
            );
          })}
        </nav>
      )}

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} items={paletteItems} />
      <ScrollToTop />

      <Modal
        open={sessionExpired}
        title="Session expired"
        onClose={() => {}}
        footer={
          <button
            type="button"
            className="gf-btn-primary"
            onClick={() => { setSessionExpired(false); logout(); navigate("/login", { replace: true }); }}
          >
            Sign in again
          </button>
        }
      >
        <p>For your security, this session has ended. Please sign in again to continue.</p>
      </Modal>
    </div>
  );
}
