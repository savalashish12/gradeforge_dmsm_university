import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { useNotifications, type Notif } from "../hooks/useNotifications";
import { EmptyState, Skeleton, Tabs } from "./ui";
import { Icon } from "../lib/icons";
import emptyNotifications from "../assets/maroon/empty-notifications.webp";

function relativeTime(iso: string | null): string {
  if (!iso) return "";
  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs)) return "";
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function iconForType(type: string): string {
  switch (type) {
    case "EVAL_FLAGGED": return "alerts";
    case "EVAL_PUBLISHED": return "results";
    case "MARKS": return "marks";
    case "ASSIGNMENT": return "assignments";
    default: return "notifications";
  }
}

/**
 * UI-2 notification bell: unread badge, last-10 dropdown with All/Unread
 * tabs, mark-all-read, per-item navigation, empty state, keyboard
 * operable (button + Escape), aria-live announcement for new items,
 * and a one-time shake when the unread count rises (reduced-motion safe
 * via the global CSS rule).
 */
export default function NotificationBell({ token }: { token: string }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"all" | "unread">("all");
  const [announcement, setAnnouncement] = useState("");
  const [shaking, setShaking] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const prevUnread = useRef<number | null>(null);

  const q = useNotifications(token);
  const notifs: Notif[] = q.data?.notifications ?? [];
  const unread: number = q.data?.unread_count ?? 0;

  useEffect(() => {
    if (prevUnread.current !== null && unread > prevUnread.current) {
      setAnnouncement(`${unread - prevUnread.current} new notification${unread - prevUnread.current > 1 ? "s" : ""}`);
      setShaking(true);
      const t = window.setTimeout(() => setShaking(false), 600);
      return () => window.clearTimeout(t);
    }
    prevUnread.current = unread;
    return undefined;
  }, [unread]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function markRead(id: string) {
    try {
      await api(`/notifications/${id}/read`, token, { method: "PATCH" });
      qc.invalidateQueries({ queryKey: ["/notifications"] });
    } catch {
      /* stale item — list refreshes below anyway */
    }
  }

  async function markAll() {
    await api("/notifications/read-all", token, { method: "PATCH" });
    qc.invalidateQueries({ queryKey: ["/notifications"] });
  }

  function basePath(): string {
    const seg = location.pathname.split("/")[1] ?? "";
    return ["student", "teacher", "hod", "admin", "tp-officer"].includes(seg) ? `/${seg}` : "/student";
  }

  function openItem(n: Notif) {
    markRead(n.id);
    setOpen(false);
    const base = basePath();
    const link = n.link ?? "";
    if (link.startsWith("evaluation:")) {
      const id = link.slice("evaluation:".length);
      navigate(base === "/teacher" || base === "/admin" ? `/teacher/eval/${id}` : `${base}/assignments`);
      return;
    }
    if (link.startsWith("helpdesk")) { navigate(`${base}/helpdesk`); return; }
    navigate(`${base}/notifications`);
  }

  const visible = (tab === "unread" ? notifs.filter((n) => !n.is_read) : notifs).slice(0, 10);

  return (
    <div className="relative">
      <span className="sr-only" role="status" aria-live="polite">{announcement}</span>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        title="Notifications"
        className="relative inline-flex items-center justify-center w-9 h-9 rounded-xl border transition hover:border-indigo-300 active:scale-95"
        style={{ borderColor: "var(--border)", background: "var(--surface)", color: "var(--muted)" }}
      >
        <span className={shaking ? "gf-shake inline-flex" : "inline-flex"} aria-hidden="true">
          <Icon name="notifications" size={18} />
        </span>
        {unread > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-4 h-4 px-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center" aria-hidden="true">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        <>
          <div className="fixed inset-0" style={{ zIndex: 40 }} onClick={() => setOpen(false)} aria-hidden="true" />
          <div
            role="menu"
            aria-label="Notifications"
            className="gf-card absolute right-0 mt-2 p-2 shadow-2xl"
            style={{ zIndex: 50, width: 340, maxWidth: "90vw" }}
          >
            <div className="flex items-center justify-between gap-2 px-1.5 pb-2">
              <Tabs
                tabs={[{ key: "all", label: "All" }, { key: "unread", label: "Unread" }]}
                active={tab}
                onChange={(k) => setTab(k as "all" | "unread")}
              />
              {unread > 0 && (
                <button type="button" onClick={markAll} className="text-[11px] font-semibold shrink-0 hover:underline" style={{ color: "var(--brand)" }}>
                  Mark all read
                </button>
              )}
            </div>
            {q.isLoading ? (
              <div className="px-2 py-2"><Skeleton lines={4} /></div>
            ) : visible.length === 0 ? (
              <EmptyState
                title={tab === "unread" ? "No unread notifications" : "You're all caught up"}
                hint={tab === "unread" ? "Everything has been read." : "New updates will appear here."}
                illustration={<img src={emptyNotifications} alt="" width={600} height={450} loading="lazy" style={{ height: 110, width: "auto", maxWidth: "100%", objectFit: "contain" }} />}
              />
            ) : (
              <ul className="max-h-96 overflow-y-auto space-y-0.5" aria-label="Recent notifications">
                {visible.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => openItem(n)}
                      className="w-full text-left px-2.5 py-2 rounded-xl transition hover:bg-indigo-50/70 focus-visible:outline-none"
                      style={{ opacity: n.is_read ? 0.65 : 1 }}
                    >
                      <span className="flex items-start gap-2.5">
                        <span
                          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                          style={{ background: "var(--brand-50)", color: "var(--brand)" }}
                          aria-hidden="true"
                        >
                          <Icon name={iconForType(n.type)} size={15} />
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold truncate" style={{ color: "var(--text)" }}>{n.title}</span>
                            {!n.is_read && <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: "var(--brand)" }} aria-label="Unread" />}
                          </span>
                          {n.message && <span className="block text-[11px] truncate" style={{ color: "var(--muted)" }}>{n.message}</span>}
                          <span className="block text-[10px] mt-0.5" style={{ color: "var(--muted)" }}>{relativeTime(n.created_at)}</span>
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
