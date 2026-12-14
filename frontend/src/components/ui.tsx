import { useEffect, useRef, useState, type ReactNode } from "react";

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

export function EmptyState({ title, hint, icon, action }: { title: string; hint?: string; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="text-center py-10 px-4">
      {icon && <div className="mb-3 flex justify-center text-indigo-300" aria-hidden="true">{icon}</div>}
      <div className="text-sm font-medium text-gray-500">{title}</div>
      {hint && <div className="text-xs text-gray-400 mt-1">{hint}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ title, message, onRetry }: { title: string; message?: string; onRetry?: () => void }) {
  return (
    <div className="text-center py-10 px-4 bg-rose-50/60 border border-rose-100 rounded-xl" role="alert">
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

export function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="space-y-2 py-2" aria-label="Loading">
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="h-4 rounded bg-indigo-100/70 animate-pulse" style={{ width: `${100 - i * 12}%` }} />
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
    <div role="status" className={`fixed bottom-16 md:bottom-6 left-1/2 -translate-x-1/2 z-50 ${cls} text-white text-xs font-medium px-4 py-2.5 rounded-full shadow-xl max-w-[90vw] animate-bounce`}>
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

export function ProfileMenu({ onProfile, onLogout, initials, email }: { onProfile: () => void; onLogout: () => void; initials?: string; email?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}
        className="w-9 h-9 rounded-full text-white font-bold text-xs shadow-md shadow-indigo-900/30 hover:scale-105 active:scale-95 transition flex items-center justify-center"
        style={{ background: "linear-gradient(135deg,#1E2A78,#4f46e5)" }}
        aria-label="Profile menu"
      >
        {initials ?? "GF"}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-12 w-52 bg-white border border-gray-100 rounded-xl shadow-2xl py-1.5 z-50 text-gray-700">
          {email && <div className="px-3 py-2 text-[11px] text-gray-400 border-b border-gray-50 truncate">{email}</div>}
          <button role="menuitem" className="w-full text-left px-3 py-2 text-xs hover:bg-indigo-50 transition" onClick={() => { setOpen(false); onProfile(); }}>Profile & settings</button>
          <button role="menuitem" className="w-full text-left px-3 py-2 text-xs text-rose-600 hover:bg-rose-50 transition" onClick={() => { setOpen(false); onLogout(); }}>Logout</button>
        </div>
      )}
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
