import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Icon } from "../lib/icons";

/* P8 shared UI primitives — GradeForge design system (primary #1E2A78, accent #F5A524). */

export type StatTone = "tint" | "primary" | "accent" | "green" | "rose" | "violet";

const TONE_CLS: Record<StatTone, string> = {
  tint: "bg-white border-indigo-100 hover:border-indigo-300",
  primary: "text-white border-transparent shadow-md shadow-indigo-900/20",
  accent: "text-indigo-950 border-transparent shadow-md shadow-amber-500/25",
  green: "text-white border-transparent shadow-md shadow-emerald-600/25",
  rose: "text-white border-transparent shadow-md shadow-rose-600/25",
  violet: "text-white border-transparent shadow-md shadow-violet-600/25",
};

const TONE_BG: Record<StatTone, string> = {
  tint: "",
  primary: "linear-gradient(135deg,#1E2A78 0%,#31439f 55%,#4f46e5 130%)",
  accent: "linear-gradient(135deg,#F5A524 0%,#fbbf24 60%,#f59e0b 130%)",
  green: "linear-gradient(135deg,#059669 0%,#10b981 60%,#34d399 130%)",
  rose: "linear-gradient(135deg,#e11d48 0%,#f43f5e 60%,#fb7185 130%)",
  violet: "linear-gradient(135deg,#7c3aed 0%,#8b5cf6 60%,#a78bfa 130%)",
};

export function StatCard({
  label, value, hint, icon, tone = "tint", onClick,
}: {
  label: string; value: ReactNode; hint?: string; icon?: ReactNode; tone?: StatTone; onClick?: () => void;
}) {
  const inner = (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className={`text-[11px] font-semibold uppercase tracking-wide ${tone === "tint" ? "text-indigo-400" : "text-white/75"}`}>{label}</div>
        {icon && <span className="opacity-80 shrink-0" aria-hidden="true">{icon}</span>}
      </div>
      <div className={`text-2xl font-bold mt-1 ${tone === "tint" ? "text-gray-900" : ""}`}>{value}</div>
      {hint && <div className={`text-[11px] mt-0.5 ${tone === "tint" ? "text-gray-400" : "text-white/70"}`}>{hint}</div>}
    </>
  );
  const cls = `rounded-xl border p-4 shadow-xs transition duration-200 hover:-translate-y-0.5 hover:shadow-lg text-left w-full ${TONE_CLS[tone]}`;
  const style = TONE_BG[tone] ? { background: TONE_BG[tone] } : undefined;
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`${cls} cursor-pointer`} style={style}>
        {inner}
      </button>
    );
  }
  return (
    <div className={cls} style={style}>
      {inner}
    </div>
  );
}

export function EmptyState({ title, hint, icon, illustration, action }: { title: string; hint?: string; icon?: ReactNode; illustration?: ReactNode; action?: ReactNode }) {
  const art = illustration ?? icon;
  return (
    <div className="text-center py-10 px-4">
      {art && <div className="mb-3 flex justify-center" style={{ color: "var(--brand)" }} aria-hidden="true">{art}</div>}
      <div className="text-sm font-medium text-gray-500">{title}</div>
      {hint && <div className="text-xs text-gray-400 mt-1">{hint}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ title, message, onRetry, illustration }: { title: string; message?: string; onRetry?: () => void; illustration?: ReactNode }) {
  return (
    <div className="text-center py-10 px-4 rounded-xl border" style={{ background: "color-mix(in srgb, var(--danger) 6%, var(--surface))", borderColor: "var(--border)" }} role="alert">
      {illustration && <div className="mb-3 flex justify-center" aria-hidden="true">{illustration}</div>}
      <div className="text-sm font-semibold text-rose-700">{title}</div>
      {message && <div className="text-xs text-rose-500 mt-1">{message}</div>}
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-4 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold transition active:scale-[0.98]"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function Skeleton({ lines = 3, variant = "text" }: { lines?: number; variant?: "text" | "card" | "table" | "chart" }) {
  if (variant === "card") {
    return (
      <div className="gf-card p-4 space-y-3" aria-label="Loading">
        <div className="skeleton h-4 w-1/3" />
        <div className="skeleton h-8 w-2/3" />
        <div className="skeleton h-3 w-1/2" />
      </div>
    );
  }
  if (variant === "chart") {
    return (
      <div className="flex items-end gap-2 h-32 py-2" aria-label="Loading chart">
        {[42, 68, 30, 82, 54, 74, 38].map((h, i) => (
          <div key={i} className="skeleton flex-1" style={{ height: `${h}%` }} />
        ))}
      </div>
    );
  }
  if (variant === "table") {
    return (
      <div className="space-y-2 py-2" aria-label="Loading table">
        <div className="skeleton h-5 w-full" />
        {Array.from({ length: Math.max(1, lines) }).map((_, i) => (
          <div key={i} className="skeleton h-4 w-full" />
        ))}
      </div>
    );
  }
  return (
    <div className="space-y-2 py-2" aria-label="Loading">
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="skeleton h-4" style={{ width: `${100 - i * 12}%` }} />
      ))}
    </div>
  );
}

export function Tabs({ tabs, active, onChange }: { tabs: { key: string; label: string }[]; active: string; onChange: (k: string) => void }) {
  return (
    <div className="flex gap-1 flex-wrap" role="tablist" aria-label="Sections">
      {tabs.map((t) => (
        <button
          key={t.key}
          role="tab"
          aria-selected={active === t.key}
          onClick={() => onChange(t.key)}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition active:scale-[0.98] ${
            active === t.key
              ? "text-white border-transparent shadow-md shadow-indigo-900/25"
              : "bg-white text-gray-600 border-gray-200 hover:border-indigo-300 hover:text-indigo-700"
          }`}
          style={active === t.key ? { background: "linear-gradient(135deg,#1E2A78,#31439f)" } : undefined}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="flex items-start gap-1 flex-wrap" aria-label="Progress">
      {steps.map((s, i) => {
        const done = i < current;
        const now = i === current;
        return (
          <li key={s} className="flex items-center gap-1">
            <span
              className={`flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border transition ${
                done
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : now
                    ? "text-white border-transparent shadow-md shadow-indigo-900/25"
                    : "bg-gray-50 text-gray-400 border-gray-200"
              }`}
              style={now ? { background: "linear-gradient(135deg,#1E2A78,#31439f)" } : undefined}
              aria-current={now ? "step" : undefined}
            >
              <span className="w-4 h-4 rounded-full bg-white/25 flex items-center justify-center text-[9px] font-bold" aria-hidden="true">
                {done ? "✓" : i + 1}
              </span>
              {s}
            </span>
            {i < steps.length - 1 && <span className="text-gray-300" aria-hidden="true">→</span>}
          </li>
        );
      })}
    </ol>
  );
}

export function ProgressBar({ value, label }: { value: number; label?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  const barBg =
    pct >= 75
      ? "linear-gradient(90deg,#059669,#34d399)"
      : pct >= 50
        ? "linear-gradient(90deg,#1E2A78,#4f46e5)"
        : pct >= 35
          ? "linear-gradient(90deg,#F5A524,#fbbf24)"
          : "linear-gradient(90deg,#e11d48,#fb7185)";
  return (
    <div>
      {label && <div className="text-[11px] text-gray-500 mb-1">{label} · {Math.round(pct * 100) / 100}%</div>}
      <div className="h-2 rounded-full bg-gray-100 overflow-hidden" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? "Progress"}>
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: barBg }} />
      </div>
    </div>
  );
}

export function Countdown({ to }: { to: string | Date }) {
  const target = useRef(typeof to === "string" ? new Date(to).getTime() : to.getTime());
  const [left, setLeft] = useState(() => Math.max(0, (typeof to === "string" ? new Date(to).getTime() : to.getTime()) - Date.now()));
  useEffect(() => { target.current = typeof to === "string" ? new Date(to).getTime() : to.getTime(); }, [to]);
  useEffect(() => {
    const id = setInterval(() => setLeft(Math.max(0, target.current - Date.now())), 1000);
    return () => clearInterval(id);
  }, []);
  const s = Math.floor(left / 1000);
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  const urgent = left > 0 && left <= 30000;
  return (
    <span className={`font-mono font-bold ${urgent ? "text-rose-600 animate-pulse" : ""}`} aria-label="Time remaining">
      {mm}:{ss}
    </span>
  );
}

export function Toast({ msg, tone = "dark" }: { msg: string; tone?: "dark" | "success" | "error" }) {
  if (!msg) return null;
  const cls =
    tone === "success"
      ? "bg-emerald-600"
      : tone === "error"
        ? "bg-rose-600"
        : "bg-gray-900";
  return (
    <div role="status" aria-live="polite" className={`toast fixed bottom-16 md:bottom-6 left-1/2 -translate-x-1/2 z-50 ${cls} text-white text-xs font-medium px-4 py-2.5 rounded-full shadow-xl max-w-[90vw]`}>
      {msg}
    </div>
  );
}

export function ConfirmModal({
  open, title, message, confirmLabel = "Confirm", onConfirm, onCancel, danger = false,
}: {
  open: boolean; title: string; message: string; confirmLabel?: string;
  onConfirm: () => void; onCancel: () => void; danger?: boolean;
}) {
  const btnRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    btnRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4" onClick={onCancel}>
      <div
        role="dialog" aria-modal="true" aria-label={title}
        className="bg-white rounded-xl p-5 w-full max-w-sm shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="font-semibold text-gray-900">{title}</h3>
        <p className="text-xs text-gray-600 mt-2">{message}</p>
        <div className="flex justify-end gap-2 mt-5">
          <button onClick={onCancel} className="px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-medium border transition active:scale-[0.98]">Cancel</button>
          <button
            ref={btnRef}
            onClick={onConfirm}
            className={`px-3 py-2 text-white rounded-lg text-xs font-semibold transition active:scale-[0.98] ${
              danger ? "bg-rose-600 hover:bg-rose-700 shadow-md shadow-rose-600/25" : "hover:opacity-90 shadow-md shadow-indigo-900/25"
            }`}
            style={danger ? undefined : { background: "linear-gradient(135deg,#1E2A78,#31439f)" }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

const WING_CLS: Record<string, string> = {
  junior: "bg-violet-50 text-violet-700 border-violet-200",
  ug: "bg-indigo-50 text-indigo-700 border-indigo-200",
  pg: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

export function WingBadge({ wing }: { wing?: string | null }) {
  if (!wing) return null;
  const label = wing === "junior" ? "Junior (HSC)" : wing === "ug" ? "UG" : wing === "pg" ? "PG" : wing.toUpperCase();
  return <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${WING_CLS[wing] ?? "bg-indigo-50 text-indigo-700 border-indigo-200"}`}>{label}</span>;
}

function initialsOf(text: string): string {
  const parts = (text || "").trim().split(/[\s@.]+/).filter(Boolean);
  if (parts.length === 0) return "GF";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}

export function ProfileBox({
  email, roleLabel, name, meta, verified, totpEnabled,
}: {
  email: string; roleLabel: string; name?: string; meta?: string[]; verified?: boolean; totpEnabled?: boolean;
}) {
  const display = name || email;
  return (
    <div className="flex items-start gap-2.5 min-w-0">
      <span
        className="w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-white text-xs font-bold shadow-md shadow-indigo-900/30"
        style={{ background: "linear-gradient(135deg,#F5A524,#f59e0b)" }}
        aria-hidden="true"
      >
        {initialsOf(display)}
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 flex-wrap">
          <span className="truncate text-xs font-semibold text-inherit max-w-36">{display}</span>
          <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full bg-amber-400 text-indigo-950">{roleLabel}</span>
        </span>
        <span className="flex items-center gap-1.5 flex-wrap mt-0.5">
          {verified && <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200">Email verified</span>}
          {totpEnabled && <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700 border border-indigo-200">2FA on</span>}
        </span>
        {meta?.map((m) => (
          <span key={m} className="block text-[10px] opacity-70 truncate max-w-44">{m}</span>
        ))}
        {!meta && <span className="block text-[10px] opacity-70 truncate max-w-44">{email}</span>}
      </span>
    </div>
  );
}

export function ProfileMenu({
  onProfile, onLogout, initials, email, name, roleLabel, verified, totpEnabled,
  onSecurity, onNotifications, onHelp,
}: {
  onProfile: () => void; onLogout: () => void; initials?: string; email?: string;
  name?: string; roleLabel?: string; verified?: boolean; totpEnabled?: boolean;
  onSecurity?: () => void; onNotifications?: () => void; onHelp?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [confirmOut, setConfirmOut] = useState(false);
  const displayName = name ?? email ?? initials ?? "GradeForge user";
  const menuItemCls = "w-full text-left px-3 py-2 text-xs rounded-lg transition hover:bg-indigo-50 flex items-center gap-2";
  return (
    <div className="relative">
      <button
        aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}
        className="hover:scale-105 active:scale-95 transition rounded-full"
        aria-label="Profile menu"
      >
        <Avatar name={displayName} size={36} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0" style={{ zIndex: 60 }} onClick={() => setOpen(false)} aria-hidden="true" />
          <div
            role="menu"
            aria-label="Profile"
            className="gf-card absolute right-0 top-12 w-64 shadow-2xl p-2 z-[61]"
            style={{ color: "var(--text)" }}
          >
            <div className="flex items-start gap-2.5 px-2 py-2 border-b" style={{ borderColor: "var(--border)" }}>
              <Avatar name={displayName} size={38} />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-semibold truncate max-w-36">{name ?? email}</span>
                  {roleLabel && (
                    <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full" style={{ background: "var(--accent)", color: "#1E2A78" }}>
                      {roleLabel}
                    </span>
                  )}
                </span>
                {email && <span className="block text-[11px] truncate max-w-44" style={{ color: "var(--muted)" }}>{email}</span>}
                <span className="flex gap-1 mt-1 flex-wrap">
                  {verified && <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full border" style={{ background: "color-mix(in srgb, var(--ok) 12%, transparent)", color: "var(--ok)", borderColor: "var(--border)" }}>Email verified</span>}
                  {totpEnabled && <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full border" style={{ background: "var(--brand-50)", color: "var(--brand)", borderColor: "var(--border)" }}>2FA on</span>}
                </span>
              </span>
            </div>
            <div className="py-1.5 space-y-0.5">
              <button role="menuitem" className={menuItemCls} onClick={() => { setOpen(false); onProfile(); }}>
                <Icon name="profile" size={15} /> My Profile
              </button>
              <button role="menuitem" className={menuItemCls} onClick={() => { setOpen(false); (onSecurity ?? onProfile)(); }}>
                <Icon name="security" size={15} /> Security and 2FA
              </button>
              {onNotifications && (
                <button role="menuitem" className={menuItemCls} onClick={() => { setOpen(false); onNotifications(); }}>
                  <Icon name="notifications" size={15} /> Notification settings
                </button>
              )}
              {onHelp && (
                <button role="menuitem" className={menuItemCls} onClick={() => { setOpen(false); onHelp(); }}>
                  <Icon name="helpdesk" size={15} /> Help
                </button>
              )}
              <button
                role="menuitem"
                className={`${menuItemCls} font-semibold`}
                style={{ color: "var(--danger)" }}
                onClick={() => { setOpen(false); setConfirmOut(true); }}
              >
                <Icon name="close" size={15} /> Sign out
              </button>
            </div>
          </div>
        </>
      )}
      <ConfirmDialog
        open={confirmOut}
        title="Sign out?"
        message="You will need to sign in again to access your dashboard."
        confirmLabel="Sign out"
        danger
        onCancel={() => setConfirmOut(false)}
        onConfirm={() => { setConfirmOut(false); onLogout(); }}
      />
    </div>
  );
}

export function UtilityBar({ title, children }: { title?: string; children?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 mb-4 pb-3 border-b border-indigo-100/70">
      <span className="flex items-center gap-2 min-w-0 flex-wrap">
        <span className="text-[11px] font-bold uppercase tracking-widest text-indigo-900">DMSM University</span>
        {title && <span className="text-[11px] font-semibold uppercase tracking-widest text-gray-400">· {title}</span>}
        <span className="hidden sm:inline-flex text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">AY 2026-27</span>
        <span className="hidden lg:inline-flex items-center gap-1 text-[10px] font-medium text-emerald-600">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" /> System online
        </span>
      </span>
      <span className="flex items-center gap-2 shrink-0">{children}</span>
    </div>
  );
}

export function DataTable<T extends Record<string, unknown>>({
  columns, rows, searchKey, pageSize = 10, emptyTitle = "No rows.",
}: {
  columns: { key: keyof T & string; label: string; render?: (row: T) => ReactNode }[];
  rows: T[];
  searchKey?: keyof T & string;
  pageSize?: number;
  emptyTitle?: string;
}) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [sortKey, setSortKey] = useState<string>("");
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  const filtered = searchKey
    ? rows.filter((r) => String(r[searchKey] ?? "").toLowerCase().includes(q.toLowerCase()))
    : rows;
  const sorted = sortKey
    ? [...filtered].sort((a, b) => {
        const av = a[sortKey] ?? "";
        const bv = b[sortKey] ?? "";
        const an = Number(av);
        const bn = Number(bv);
        const cmp = !Number.isNaN(an) && !Number.isNaN(bn) && av !== "" && bv !== ""
          ? an - bn
          : String(av).localeCompare(String(bv));
        return cmp * sortDir;
      })
    : filtered;
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pages - 1);
  const view = sorted.slice(safePage * pageSize, safePage * pageSize + pageSize);

  function toggleSort(key: string) {
    if (sortKey === key) {
      setSortDir(sortDir === 1 ? -1 : 1);
    } else {
      setSortKey(key);
      setSortDir(1);
    }
  }

  return (
    <div className="space-y-2">
      {searchKey && (
        <input aria-label={`Search ${String(searchKey)}`} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Search…" className="border border-gray-200 rounded-lg px-3 py-2 text-xs w-56 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white transition" />
      )}
      {view.length === 0 ? <EmptyState title={emptyTitle} /> : (
        <div className="overflow-x-auto rounded-xl border border-gray-100">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-gray-400 border-b bg-indigo-50/50">
                {columns.map((c) => (
                  <th key={String(c.key)} className="p-2.5 font-semibold" aria-sort={sortKey === String(c.key) ? (sortDir === 1 ? "ascending" : "descending") : undefined}>
                    <button
                      type="button"
                      onClick={() => toggleSort(String(c.key))}
                      className="inline-flex items-center gap-1 hover:text-indigo-700 transition font-semibold"
                      aria-label={`Sort by ${c.label}`}
                    >
                      {c.label}
                      <span aria-hidden="true" className="text-[9px]">{sortKey === String(c.key) ? (sortDir === 1 ? "▲" : "▼") : "↕"}</span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {view.map((r, i) => (
                <tr key={i} className="border-b last:border-0 hover:bg-indigo-50/60 transition">
                  {columns.map((c) => <td key={String(c.key)} className="p-2.5">{c.render ? c.render(r) : String(r[c.key] ?? "—")}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <div className="flex items-center gap-2 text-xs text-gray-500">
          <button disabled={safePage === 0} onClick={() => setPage(safePage - 1)} className="px-2 py-1 border rounded-lg disabled:opacity-40 hover:border-indigo-300 transition">Prev</button>
          <span>Page {safePage + 1} / {pages}</span>
          <button disabled={safePage >= pages - 1} onClick={() => setPage(safePage + 1)} className="px-2 py-1 border rounded-lg disabled:opacity-40 hover:border-indigo-300 transition">Next</button>
        </div>
      )}
    </div>
  );
}

/* ================= UI-0 kit additions =================
   New shared components. Styling via tokens/classes from
   src/styles/ui-effects.css; existing exports above are unchanged. */

export function PageHeader({
  title, subtitle, actions, breadcrumbs,
}: {
  title: string; subtitle?: string; actions?: ReactNode;
  breadcrumbs?: { label: string; onClick?: () => void }[];
}) {
  return (
    <header className="space-y-2">
      {breadcrumbs && breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} />}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold" style={{ color: "var(--text)" }}>{title}</h1>
          {subtitle && <p className="text-sm mt-1" style={{ color: "var(--muted)" }}>{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
      </div>
    </header>
  );
}

export function Breadcrumbs({ items }: { items: { label: string; onClick?: () => void }[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex items-center gap-1.5 flex-wrap text-xs" style={{ color: "var(--muted)" }}>
        {items.map((item, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${item.label}-${i}`} className="flex items-center gap-1.5">
              {i > 0 && <span aria-hidden="true">›</span>}
              {item.onClick && !last ? (
                <button type="button" onClick={item.onClick} className="hover:underline font-medium" style={{ color: "var(--brand)" }}>
                  {item.label}
                </button>
              ) : (
                <span aria-current={last ? "page" : undefined} className={last ? "font-semibold" : undefined} style={last ? { color: "var(--text)" } : undefined}>
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function KpiCard({
  label, value, trend, icon, tone = "tint", desc, href, linkLabel,
}: {
  label: string; value: ReactNode; trend?: { value: string; up: boolean }; icon?: ReactNode; tone?: StatTone;
  desc?: string; href?: string; linkLabel?: string;
}) {
  return (
    <div className="gf-card p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: "var(--muted)" }}>{label}</span>
        {icon && <span aria-hidden="true" style={{ color: "var(--brand)" }}>{icon}</span>}
      </div>
      <div className="text-2xl font-bold mt-1 flex items-center gap-2" style={{ color: "var(--text)" }}>
        {value}
        {trend && (
          <span
            className="text-[11px] font-bold px-1.5 py-0.5 rounded-full"
            style={
              trend.up
                ? { background: "color-mix(in srgb, var(--ok) 14%, transparent)", color: "var(--ok)" }
                : { background: "color-mix(in srgb, var(--danger) 12%, transparent)", color: "var(--danger)" }
            }
          >
            {trend.up ? "▲" : "▼"} {trend.value}
          </span>
        )}
      </div>
      {tone === "tint" ? null : null}
      {desc && <p className="text-xs mt-1.5 leading-relaxed" style={{ color: "var(--muted)" }}>{desc}</p>}
      {href && (
        <a href={href} className="gf-footer-link text-[11px] font-semibold inline-flex items-center gap-1 mt-2.5">
          {linkLabel ?? "Learn more"} <Icon name="arrowRight" size={12} />
        </a>
      )}
    </div>
  );
}

export function FeatureCard({ icon, title, desc }: { icon: ReactNode; title: string; desc: string }) {
  return (
    <article className="gf-card is-interactive p-5">
      <span
        className="inline-flex w-10 h-10 rounded-xl items-center justify-center mb-3"
        style={{ background: "var(--brand-50)", color: "var(--brand)" }}
        aria-hidden="true"
      >
        {icon}
      </span>
      <h3 className="font-semibold" style={{ color: "var(--text)" }}>{title}</h3>
      <p className="text-sm mt-1" style={{ color: "var(--muted)" }}>{desc}</p>
    </article>
  );
}

export function WingCard({ wing, title, desc, meta }: { wing: string; title: string; desc: string; meta?: string }) {
  return (
    <article className="gf-card is-interactive p-5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold" style={{ color: "var(--text)" }}>{title}</h3>
        <WingBadge wing={wing} />
      </div>
      <p className="text-sm" style={{ color: "var(--muted)" }}>{desc}</p>
      {meta && <p className="text-xs font-medium" style={{ color: "var(--brand)" }}>{meta}</p>}
    </article>
  );
}

export function SegmentedControl<T extends string>({
  options, value, onChange, label,
}: {
  options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label?: string;
}) {
  return (
    <div className="inline-flex gap-1 p-1 rounded-xl flex-wrap" role="radiogroup" aria-label={label ?? "Options"} style={{ background: "var(--brand-50)" }}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold transition active:scale-[0.98]"
          style={
            value === o.value
              ? { background: "var(--brand)", color: "#fff", boxShadow: "var(--shadow-1)" }
              : { color: "var(--muted)", background: "transparent" }
          }
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Accordion({ items, defaultOpen = 0 }: { items: { title: string; content: ReactNode }[]; defaultOpen?: number }) {
  const [open, setOpen] = useState<number | null>(defaultOpen);
  return (
    <div className="space-y-2">
      {items.map((item, i) => {
        const isOpen = open === i;
        return (
          <div key={i} className="gf-card overflow-hidden">
            <h3>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : i)}
                className="w-full flex items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-left"
                style={{ color: "var(--text)" }}
              >
                {item.title}
                <span aria-hidden="true" style={{ transform: isOpen ? "rotate(180deg)" : "none", transition: "transform var(--t)" }}>▾</span>
              </button>
            </h3>
            {isOpen && (
              <div className="px-4 pb-4 text-sm" style={{ color: "var(--muted)" }} role="region">
                {item.content}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function Modal({
  open, title, onClose, children, footer,
}: {
  open: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="overlay flex items-center justify-center p-4" style={{ zIndex: 80 }} onClick={onClose}>
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="modal-panel gf-card w-full max-w-md p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id={titleId} className="font-semibold" style={{ color: "var(--text)" }}>{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="gf-btn-ghost" style={{ padding: ".3rem .5rem" }}>
            <Icon name="close" size={16} />
          </button>
        </div>
        <div className="mt-3 text-sm" style={{ color: "var(--muted)" }}>{children}</div>
        {footer && <div className="flex justify-end gap-2 mt-5">{footer}</div>}
      </div>
    </div>
  );
}

/** UI-0 name for the existing ConfirmModal (same behaviour). */
export function ConfirmDialog(props: Parameters<typeof ConfirmModal>[0]) {
  return <ConfirmModal {...props} />;
}

export function Drawer({
  open, title, onClose, children, side = "left",
}: {
  open: boolean; title: string; onClose: () => void; children: ReactNode; side?: "left" | "right";
}) {
  const panelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusables = () =>
      Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );
    const firstFocusable = focusables()[0];
    if (firstFocusable) firstFocusable.focus();
    else panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { onClose(); return; }
      if (e.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0" style={{ zIndex: 80 }} role="presentation">
      <div className="overlay" onClick={onClose} aria-hidden="true" />
      <aside
        ref={panelRef}
        tabIndex={-1}
        className={`drawer is-open fixed top-0 h-full w-72 shadow-2xl p-5 overflow-y-auto ${side === "right" ? "from-right right-0" : "left-0"}`}
        style={{ background: "var(--surface)", color: "var(--text)", zIndex: 81 }}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close panel" className="gf-btn-ghost" style={{ padding: ".3rem .5rem" }}>
            <Icon name="close" size={16} />
          </button>
        </div>
        {children}
      </aside>
    </div>
  );
}

export function Tooltip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="gf-tip-wrap" tabIndex={0} aria-label={label}>
      {children}
      <span className="tooltip" role="tooltip" aria-hidden="true">{label}</span>
    </span>
  );
}

// oxlint-disable-next-line react/only-export-components -- hook lives with Toast by design (UI-0 kit)
export function useToast() {
  const [state, setState] = useState<{ msg: string; tone: "dark" | "success" | "error" }>({ msg: "", tone: "dark" });
  const timer = useRef<number | undefined>(undefined);
  const show = useCallback((msg: string, tone: "dark" | "success" | "error" = "dark") => {
    setState({ msg, tone });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState({ msg: "", tone: "dark" }), 3500);
  }, []);
  return { node: state.msg ? <Toast msg={state.msg} tone={state.tone} /> : null, show };
}

export function AlertBanner({
  tone = "info", title, message, onClose,
}: {
  tone?: "info" | "success" | "warn" | "error"; title: string; message?: ReactNode; onClose?: () => void;
}) {
  const color = tone === "success" ? "var(--ok)" : tone === "warn" ? "var(--warn)" : tone === "error" ? "var(--danger)" : "var(--info)";
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className="flex items-start gap-3 rounded-xl border p-3.5"
      style={{
        borderColor: "var(--border)",
        borderLeft: `4px solid ${color}`,
        background: `color-mix(in srgb, ${color} 7%, var(--surface))`,
        color: "var(--text)",
      }}
    >
      <span style={{ color }} aria-hidden="true"><Icon name={tone === "info" ? "info" : tone === "success" ? "ok" : "warn"} size={18} /></span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold">{title}</p>
        {message && <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>{message}</p>}
      </div>
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Dismiss" className="shrink-0">
          <Icon name="close" size={15} />
        </button>
      )}
    </div>
  );
}

export function Spinner({ size = 18, label = "Loading" }: { size?: number; label?: string }) {
  return <span className="spinner inline-block" style={{ width: size, height: size }} role="status" aria-label={label} />;
}

const PILL_STYLES: Record<string, { bg: string; fg: string }> = {
  green: { bg: "color-mix(in srgb, var(--ok) 14%, transparent)", fg: "var(--ok)" },
  amber: { bg: "color-mix(in srgb, var(--accent) 22%, transparent)", fg: "var(--warn)" },
  red: { bg: "color-mix(in srgb, var(--danger) 12%, transparent)", fg: "var(--danger)" },
  gray: { bg: "color-mix(in srgb, var(--muted) 16%, transparent)", fg: "var(--muted)" },
  blue: { bg: "color-mix(in srgb, var(--info) 14%, transparent)", fg: "var(--info)" },
};

export function StatusPill({ status, label }: { status: string; label?: string }) {
  const s = (status || "").toLowerCase();
  const tone =
    ["present", "done", "published", "approved", "active", "valid", "success"].includes(s) ? "green"
    : ["flagged", "pending", "warn", "warning", "flag", "due_soon"].includes(s) ? "amber"
    : ["failed", "absent", "overdue", "error", "rejected", "revoked"].includes(s) ? "red"
    : ["queued", "draft"].includes(s) ? "gray"
    : "blue";
  const st = PILL_STYLES[tone];
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full capitalize" style={{ background: st.bg, color: st.fg }}>
      {label ?? status}
    </span>
  );
}

export function Tag({ children, onRemove }: { children: ReactNode; onRemove?: () => void }) {
  return (
    <span
      className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full border"
      style={{ background: "var(--brand-50)", color: "var(--brand)", borderColor: "var(--border)" }}
    >
      {children}
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label="Remove tag" className="font-bold leading-none">×</button>
      )}
    </span>
  );
}

export function FilterChips({
  options, values, onToggle, label,
}: {
  options: { value: string; label: string }[]; values: string[]; onToggle: (v: string) => void; label?: string;
}) {
  return (
    <div className="flex gap-1.5 flex-wrap" role="group" aria-label={label ?? "Filters"}>
      {options.map((o) => {
        const active = values.includes(o.value);
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onToggle(o.value)}
            className="px-2.5 py-1 rounded-full text-xs font-semibold border transition active:scale-[0.97]"
            style={
              active
                ? { background: "var(--brand)", color: "#fff", borderColor: "transparent" }
                : { background: "var(--surface)", color: "var(--muted)", borderColor: "var(--border)" }
            }
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function SearchInput({
  value, onChange, placeholder = "Search…", label = "Search",
}: {
  value: string; onChange: (v: string) => void; placeholder?: string; label?: string;
}) {
  return (
    <span className="relative inline-flex items-center">
      <span className="absolute left-2.5 pointer-events-none" style={{ color: "var(--muted)" }} aria-hidden="true">
        <Icon name="search" size={15} />
      </span>
      <input
        type="search"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="gf-input"
        style={{ padding: ".5rem .75rem .5rem 2rem", fontSize: 12 }}
      />
    </span>
  );
}

export function Select({
  label, value, onChange, options, className,
}: {
  label: string; value: string; onChange: (v: string) => void;
  options: { value: string; label: string }[]; className?: string;
}) {
  return (
    <label className={`inline-flex flex-col gap-1 text-xs font-medium ${className ?? ""}`} style={{ color: "var(--muted)" }}>
      <span>{label}</span>
      <select aria-label={label} className="gf-input" style={{ padding: ".5rem .75rem", fontSize: 12 }} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function Checkbox({
  label, checked, onChange, disabled,
}: {
  label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean;
}) {
  return (
    <label className="inline-flex items-center gap-2 text-sm cursor-pointer" style={{ color: "var(--text)", opacity: disabled ? 0.5 : 1 }}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} style={{ accentColor: "var(--brand)", width: 16, height: 16 }} />
      {label}
    </label>
  );
}

export function Radio({
  label, name, value, checked, onChange,
}: {
  label: string; name: string; value: string; checked: boolean; onChange: (v: string) => void;
}) {
  return (
    <label className="inline-flex items-center gap-2 text-sm cursor-pointer" style={{ color: "var(--text)" }}>
      <input type="radio" name={name} value={value} checked={checked} onChange={() => onChange(value)} style={{ accentColor: "var(--brand)", width: 16, height: 16 }} />
      {label}
    </label>
  );
}

export function Switch({
  label, checked, onChange, disabled,
}: {
  label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2 text-sm disabled:opacity-50"
      style={{ color: "var(--text)" }}
    >
      <span className="gf-switch" aria-hidden="true" />
      {label}
    </button>
  );
}

export function DatePicker({
  label, value, onChange,
}: {
  label: string; value: string; onChange: (v: string) => void;
}) {
  return (
    <label className="inline-flex flex-col gap-1 text-xs font-medium" style={{ color: "var(--muted)" }}>
      <span>{label}</span>
      <input type="date" aria-label={label} className="gf-input" style={{ padding: ".5rem .75rem", fontSize: 12 }} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function FileDropzone({
  onFile, accept = ".pdf,.docx", maxMB = 10, label = "Drop a file here, or click to browse",
}: {
  onFile: (f: File) => void; accept?: string; maxMB?: number; label?: string;
}) {
  const [over, setOver] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<number | undefined>(undefined);

  const validate = (file: File) => {
    setError("");
    const exts = accept.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    const ext = `.${file.name.split(".").pop()?.toLowerCase() ?? ""}`;
    if (exts.length > 0 && !exts.includes(ext)) {
      setError(`Only ${accept} files are accepted.`);
      return;
    }
    if (file.size > maxMB * 1024 * 1024) {
      setError(`File is larger than ${maxMB} MB.`);
      return;
    }
    setProgress(0);
    window.clearInterval(timer.current);
    timer.current = window.setInterval(() => {
      setProgress((p) => {
        const next = (p ?? 0) + 25;
        if (next >= 100) {
          window.clearInterval(timer.current);
          return 100;
        }
        return next;
      });
    }, 120);
    onFile(file);
  };

  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        aria-label={label}
        className={`dropzone p-6 text-center cursor-pointer ${over ? "is-over" : ""}`}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); inputRef.current?.click(); } }}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const f = e.dataTransfer.files[0];
          if (f) validate(f);
        }}
        style={{ color: "var(--muted)" }}
      >
        <span className="flex justify-center mb-2" aria-hidden="true"><Icon name="upload" size={22} /></span>
        <span className="text-sm font-medium" style={{ color: "var(--text)" }}>{label}</span>
        <span className="block text-xs mt-1">Accepted: {accept} · Max {maxMB} MB</span>
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          aria-label="Choose file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) validate(f);
            e.target.value = "";
          }}
        />
      </div>
      {progress !== null && (
        <div className="progress mt-2" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Upload progress">
          <i style={{ width: `${progress}%` }} />
        </div>
      )}
      {error && <p className="text-xs mt-2 font-medium" style={{ color: "var(--danger)" }} role="alert">{error}</p>}
    </div>
  );
}

export function OtpInput({
  value, onChange, length = 6, label = "One-time code", numeric = true,
}: {
  value: string; onChange: (v: string) => void; length?: number; label?: string; numeric?: boolean;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const chars = Array.from({ length }, (_, i) => value[i] ?? "");
  const clean = (s: string) => (numeric ? s.replace(/\D/g, "") : s.replace(/[^A-Za-z0-9]/g, "").toUpperCase());

  const setChar = (i: number, ch: string) => {
    const next = [...chars];
    next[i] = clean(ch).slice(-1);
    onChange(next.join("").trim());
    if (ch && i < length - 1) refs.current[i + 1]?.focus();
  };

  return (
    <div className="flex gap-2" role="group" aria-label={label}>
      {chars.map((ch, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el; }}
          aria-label={`${label} digit ${i + 1}`}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={1}
          value={ch}
          className="gf-input text-center font-bold"
          style={{ width: 44, height: 48, fontSize: 18 }}
          onChange={(e) => setChar(i, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !chars[i] && i > 0) refs.current[i - 1]?.focus();
          }}
          onPaste={(e) => {
            e.preventDefault();
            const text = clean(e.clipboardData.getData("text")).slice(0, length);
            if (text) {
              onChange(text);
              refs.current[Math.min(text.length, length - 1)]?.focus();
            }
          }}
        />
      ))}
    </div>
  );
}

export function PasswordMeter({ password }: { password: string }) {
  const score = [
    password.length >= 8,
    /[A-Za-z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length;
  const labels = ["Too short", "Weak", "Fair", "Good", "Strong"];
  const color = score <= 1 ? "var(--danger)" : score === 2 ? "var(--accent)" : "var(--ok)";
  return (
    <div aria-live="polite">
      <div className="flex gap-1" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="h-1.5 flex-1 rounded-full" style={{ background: i < score ? color : "var(--border)" }} />
        ))}
      </div>
      <p className="text-[11px] mt-1 font-medium" style={{ color: "var(--muted)" }}>
        {password ? labels[score] : "8+ characters with letters and numbers"}
      </p>
    </div>
  );
}

export function Pagination({ page, pages, onChange }: { page: number; pages: number; onChange: (p: number) => void }) {
  return (
    <nav aria-label="Pagination" className="flex items-center gap-2 text-xs" style={{ color: "var(--muted)" }}>
      <button type="button" disabled={page <= 0} onClick={() => onChange(page - 1)} className="gf-btn-ghost" style={{ padding: ".35rem .7rem" }} aria-label="Previous page">← Prev</button>
      <span aria-current="page">Page {page + 1} / {Math.max(1, pages)}</span>
      <button type="button" disabled={page >= pages - 1} onClick={() => onChange(page + 1)} className="gf-btn-ghost" style={{ padding: ".35rem .7rem" }} aria-label="Next page">Next →</button>
    </nav>
  );
}

export function SortHeader({
  label, dir, onSort,
}: {
  label: string; dir?: "asc" | "desc" | null; onSort: () => void;
}) {
  return (
    <button type="button" onClick={onSort} className="inline-flex items-center gap-1 font-semibold hover:underline" aria-label={`Sort by ${label}`}>
      {label}
      <span aria-hidden="true" className="text-[9px]">{dir === "asc" ? "▲" : dir === "desc" ? "▼" : "↕"}</span>
    </button>
  );
}

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  return (
    <span
      className="rounded-full inline-flex items-center justify-center text-white font-bold shrink-0"
      style={{ width: size, height: size, fontSize: Math.max(10, size * 0.38), background: "linear-gradient(135deg, var(--brand), var(--brand-600))" }}
      role="img"
      aria-label={name}
      title={name}
    >
      {initialsOf(name)}
    </span>
  );
}

export function Dropdown({
  button, children, align = "right", label,
}: {
  button: ReactNode; children: ReactNode; align?: "left" | "right"; label?: string;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, [open]);
  return (
    <div ref={wrapRef} className="relative inline-block">
      <button type="button" aria-haspopup="menu" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)} className="inline-flex">
        {button}
      </button>
      {open && (
        <div
          role="menu"
          className="gf-card absolute mt-2 p-1.5 shadow-2xl"
          style={{ zIndex: 70, minWidth: 180, ...(align === "right" ? { right: 0 } : { left: 0 }) }}
          onClick={() => setOpen(false)}
        >
          {children}
        </div>
      )}
    </div>
  );
}

export function LiveStatus({ label = "Live" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color: "var(--ok)" }} role="status">
      <span className="live-dot" aria-hidden="true" />
      {label}
    </span>
  );
}

export function CountdownRing({ to, totalMs = 120000, size = 76 }: { to: string | Date; totalMs?: number; size?: number }) {
  const targetMs = typeof to === "string" ? new Date(to).getTime() : to.getTime();
  const targetRef = useRef(targetMs);
  const [left, setLeft] = useState(() => Math.max(0, targetMs - Date.now()));
  useEffect(() => {
    targetRef.current = typeof to === "string" ? new Date(to).getTime() : to.getTime();
  }, [to]);
  useEffect(() => {
    const id = setInterval(() => setLeft(Math.max(0, targetRef.current - Date.now())), 250);
    return () => clearInterval(id);
  }, []);
  const pct = totalMs > 0 ? Math.max(0, Math.min(1, left / totalMs)) : 0;
  const r = 30;
  const c = 2 * Math.PI * r;
  const s = Math.floor(left / 1000);
  const text = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  return (
    <span className="relative inline-flex items-center justify-center" style={{ width: size, height: size }} role="timer" aria-label={`Time remaining ${text}`}>
      <svg width={size} height={size} viewBox="0 0 72 72" aria-hidden="true">
        <circle cx="36" cy="36" r={r} fill="none" stroke="var(--border)" strokeWidth="6" />
        <circle
          cx="36" cy="36" r={r} fill="none"
          stroke={left <= 30000 && left > 0 ? "var(--danger)" : "var(--brand)"}
          strokeWidth="6" strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          transform="rotate(-90 36 36)"
          style={{ transition: "stroke-dashoffset .25s linear" }}
        />
      </svg>
      <span className="absolute font-mono font-bold" style={{ fontSize: size * 0.22, color: "var(--text)" }}>{text}</span>
    </span>
  );
}

export function Heatmap({ data, max }: { data: { label: string; value: number }[]; max?: number }) {
  const top = max ?? Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="flex flex-wrap gap-1" role="img" aria-label="Activity heatmap">
      {data.map((d, i) => {
        const pct = Math.round((Math.max(0, Math.min(top, d.value)) / top) * 100);
        return (
          <span
            key={`${d.label}-${i}`}
            title={`${d.label}: ${d.value}`}
            aria-label={`${d.label}: ${d.value}`}
            className="inline-block rounded"
            style={{
              width: 16, height: 16,
              background: `color-mix(in srgb, var(--brand) ${pct}%, var(--border))`,
            }}
          />
        );
      })}
    </div>
  );
}

export function ChartCard({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className="gf-card p-4" aria-label={title}>
      <h3 className="font-semibold" style={{ color: "var(--text)" }}>{title}</h3>
      {subtitle && <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>{subtitle}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function Watermark({ text = "GradeForge" }: { text?: string }) {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 flex items-center justify-center pointer-events-none select-none"
      style={{ zIndex: 0 }}
    >
      <span className="font-bold" style={{ fontSize: "18vw", color: "var(--brand)", opacity: 0.045, transform: "rotate(-24deg)", whiteSpace: "nowrap" }}>
        {text}
      </span>
    </div>
  );
}

export function ScrollToTop({ label = "Back to top" }: { label?: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > 400);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  if (!show) return null;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="gf-btn-primary fixed bottom-6 right-6 shadow-2xl"
      style={{ zIndex: 70, padding: ".6rem .7rem" }}
      onClick={() => {
        const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
      }}
    >
      ↑
    </button>
  );
}

export type CommandItem = { id: string; label: string; hint?: string; onSelect: () => void };

function CommandPaletteInner({ items, onClose }: { items: CommandItem[]; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const filtered = items.filter((it) => it.label.toLowerCase().includes(q.toLowerCase()));
  const safeActive = Math.min(active, Math.max(0, filtered.length - 1));
  return (
    <div className="overlay flex items-start justify-center p-4 pt-24" style={{ zIndex: 90 }} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="modal-panel gf-card w-full max-w-lg p-3 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          autoFocus
          aria-label="Search commands"
          value={q}
          onChange={(e) => { setQ(e.target.value); setActive(0); }}
          onKeyDown={(e) => {
            if (e.key === "Escape") onClose();
            if (e.key === "ArrowDown") { e.preventDefault(); setActive(Math.min(safeActive + 1, filtered.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setActive(Math.max(safeActive - 1, 0)); }
            if (e.key === "Enter" && filtered[safeActive]) {
              filtered[safeActive].onSelect();
              onClose();
            }
          }}
          placeholder="Search commands…"
          className="gf-input w-full"
          style={{ padding: ".6rem .8rem", fontSize: 13 }}
        />
        <ul className="mt-2 max-h-72 overflow-y-auto" role="listbox" aria-label="Commands">
          {filtered.map((it, i) => (
            <li key={it.id}>
              <button
                type="button"
                role="option"
                aria-selected={i === safeActive}
                onMouseEnter={() => setActive(i)}
                onClick={() => { it.onSelect(); onClose(); }}
                className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-sm text-left"
                style={{
                  background: i === safeActive ? "var(--brand-50)" : "transparent",
                  color: "var(--text)",
                }}
              >
                <span>{it.label}</span>
                {it.hint && <span className="text-xs" style={{ color: "var(--muted)" }}>{it.hint}</span>}
              </button>
            </li>
          ))}
          {filtered.length === 0 && <li className="px-3 py-4 text-sm" style={{ color: "var(--muted)" }}>No commands match.</li>}
        </ul>
      </div>
    </div>
  );
}

export function CommandPalette({ open, onClose, items }: { open: boolean; onClose: () => void; items: CommandItem[] }) {
  // Remount inner on open so query/active reset without an effect.
  return open ? <CommandPaletteInner key="palette-open" items={items} onClose={onClose} /> : null;
}
