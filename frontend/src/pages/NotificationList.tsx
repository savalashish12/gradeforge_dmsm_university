import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useNotifications, type Notif } from "../hooks/useNotifications";
import { EmptyState, FilterChips, Skeleton } from "../components/ui";
import { Icon } from "../lib/icons";
import emptyNotifications from "../assets/maroon/empty-notifications.webp";

const TYPE_LABEL: Record<string, string> = {
  ASSIGNMENT: "Assignment",
  MARKS: "Marks",
  EVAL_PUBLISHED: "Evaluation",
  EVAL_FLAGGED: "Flagged",
  INFO: "Info",
};

function iconForType(type: string): string {
  switch (type) {
    case "EVAL_FLAGGED": return "alerts";
    case "EVAL_PUBLISHED": return "results";
    case "MARKS": return "marks";
    case "ASSIGNMENT": return "assignments";
    default: return "notifications";
  }
}

function dayLabel(iso: string | null): string {
  if (!iso) return "Earlier";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Earlier";
  const today = new Date();
  const yesterday = new Date(Date.now() - 86400000);
  const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay(d, today)) return "Today";
  if (sameDay(d, yesterday)) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

/** UI-shared: full notification list with All/Unread/type chips, grouped by day. */
export default function NotificationList({ token }: { token: string }) {
  const qc = useQueryClient();
  const q = useNotifications(token);
  const [chip, setChip] = useState<string[]>([]);
  const notifs: Notif[] = q.data?.notifications ?? [];
  const unread = q.data?.unread_count ?? 0;

  const typesPresent = [...new Set(notifs.map((n) => n.type))];
  const active = chip[0] ?? "all";
  const visible = notifs.filter((n) => {
    if (active === "unread") return !n.is_read;
    if (active !== "all") return n.type === active;
    return true;
  });

  const groups: { label: string; items: Notif[] }[] = [];
  for (const n of visible) {
    const label = dayLabel(n.created_at);
    const g = groups.find((x) => x.label === label);
    if (g) g.items.push(n);
    else groups.push({ label, items: [n] });
  }

  async function del(id: string) {
    await api(`/notifications/${id}`, token, { method: "DELETE" });
    qc.invalidateQueries({ queryKey: ["/notifications"] });
  }

  async function markRead(id: string) {
    await api(`/notifications/${id}/read`, token, { method: "PATCH" });
    qc.invalidateQueries({ queryKey: ["/notifications"] });
  }

  async function markAll() {
    await api("/notifications/read-all", token, { method: "PATCH" });
    qc.invalidateQueries({ queryKey: ["/notifications"] });
  }

  if (q.isLoading) return <Skeleton lines={4} />;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <FilterChips
          label="Filter notifications"
          options={[
            { value: "all", label: `All${unread ? ` (${unread} unread)` : ""}` },
            { value: "unread", label: "Unread" },
            ...typesPresent.map((t) => ({ value: t, label: TYPE_LABEL[t] ?? t.replace(/_/g, " ") })),
          ]}
          values={chip}
          onToggle={(v) => setChip(v === "all" ? [] : chip.includes(v) ? [] : [v])}
        />
        {unread > 0 && (
          <button type="button" onClick={markAll} className="gf-footer-link text-xs font-semibold ml-auto">
            Mark all read
          </button>
        )}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title={active === "unread" ? "No unread notifications" : "No notifications yet"}
          hint={active === "unread" ? "You are all caught up." : "Updates about marks, evaluations and assignments will appear here."}
          illustration={<img src={emptyNotifications} alt="" width={600} height={450} loading="lazy" style={{ height: 110, width: "auto", maxWidth: "100%", objectFit: "contain" }} />}
        />
      ) : (
        groups.map((g) => (
          <section key={g.label} aria-label={g.label}>
            <h2 className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: "var(--muted)" }}>{g.label}</h2>
            <div className="space-y-2">
              {g.items.map((n) => (
                <div
                  key={n.id}
                  className={`gf-card px-4 py-3 flex items-start justify-between gap-3 ${n.is_read ? "opacity-70" : ""}`}
                >
                  <button
                    type="button"
                    className="flex items-start gap-3 text-left flex-1 min-w-0"
                    onClick={() => !n.is_read && markRead(n.id)}
                    aria-label={n.is_read ? n.title : `${n.title} (unread, click to mark read)`}
                  >
                    <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: "var(--brand-50)", color: "var(--brand)" }} aria-hidden="true">
                      <Icon name={iconForType(n.type)} size={17} />
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-bold px-1.5 py-px rounded border" style={{ background: "var(--brand-50)", color: "var(--brand)", borderColor: "var(--border)" }}>
                          {TYPE_LABEL[n.type] ?? n.type.replace(/_/g, " ")}
                        </span>
                        {!n.is_read && <span className="w-2 h-2 rounded-full" style={{ background: "var(--brand)" }} aria-label="Unread" />}
                      </span>
                      <span className="block text-sm font-medium mt-1" style={{ color: "var(--text)" }}>{n.title}</span>
                      {n.message && <span className="block text-xs mt-0.5" style={{ color: "var(--muted)" }}>{n.message}</span>}
                      {n.created_at && (
                        <span className="block text-[10px] mt-1" style={{ color: "var(--muted)" }}>{n.created_at.slice(0, 16).replace("T", " ")}</span>
                      )}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => del(n.id)}
                    className="text-[11px] shrink-0 hover:underline"
                    style={{ color: "var(--danger)" }}
                    aria-label={`Delete notification: ${n.title}`}
                  >
                    delete
                  </button>
                </div>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
