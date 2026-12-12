import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useNotifications, type Notif } from "../hooks/useNotifications";

const typeCls: Record<string, string> = {
  ASSIGNMENT: "bg-blue-100 text-blue-700 border-blue-200",
  MARKS: "bg-green-100 text-green-700 border-green-200",
  EVAL_PUBLISHED: "bg-purple-100 text-purple-700 border-purple-200",
  EVAL_FLAGGED: "bg-amber-100 text-amber-800 border-amber-200",
  INFO: "bg-gray-100 text-gray-600 border-gray-200",
};

export default function NotificationBell({ token }: { token: string }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const q = useNotifications(token);
  const notifs: Notif[] = q.data?.notifications ?? [];
  const unread: number = q.data?.unread_count ?? 0;

  async function markRead(id: string) {
    await api(`/notifications/${id}/read`, token, { method: "PATCH" });
    qc.invalidateQueries({ queryKey: ["/notifications"] });
  }

  async function markAll() {
    await api("/notifications/read-all", token, { method: "PATCH" });
    qc.invalidateQueries({ queryKey: ["/notifications"] });
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="relative text-gray-500 hover:text-gray-800 text-lg leading-none"
        title="Notifications"
      >
        🔔
        {unread > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-4 h-4 px-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-2 w-80 max-h-96 overflow-y-auto bg-white border rounded-2xl shadow-lg z-20 p-2">
            <div className="flex items-center justify-between px-2 py-1">
              <span className="text-xs font-semibold text-gray-700">Notifications</span>
              {unread > 0 && (
                <button onClick={markAll} className="text-[11px] text-blue-600 underline">mark all read</button>
              )}
            </div>
            {notifs.length === 0 && (
              <p className="text-[11px] text-gray-400 text-center py-6">You&apos;re all caught up.</p>
            )}
            {notifs.slice(0, 15).map((n) => (
              <button
                key={n.id}
                onClick={() => markRead(n.id)}
                className={`w-full text-left px-2 py-2 rounded-xl hover:bg-gray-50 ${n.is_read ? "opacity-60" : ""}`}
              >
                <div className="flex items-center gap-1.5 mb-0.5">
                  <span className={`text-[10px] font-bold px-1.5 py-px rounded border ${typeCls[n.type] ?? typeCls.INFO}`}>
                    {n.type.replace("_", " ")}
                  </span>
                  {!n.is_read && <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />}
                </div>
                <div className="text-xs font-medium text-gray-900">{n.title}</div>
                {n.message && <div className="text-[11px] text-gray-500 truncate">{n.message}</div>}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
