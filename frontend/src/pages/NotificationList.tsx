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

export default function NotificationList({ token }: { token: string }) {
  const qc = useQueryClient();
  const q = useNotifications(token);
  const notifs: Notif[] = q.data?.notifications ?? [];

  async function del(id: string) {
    await api(`/notifications/${id}`, token, { method: "DELETE" });
    qc.invalidateQueries({ queryKey: ["/notifications"] });
  }

  if (notifs.length === 0) {
    return <p className="text-xs text-gray-400 py-6 text-center">No notifications yet.</p>;
  }

  return (
    <div className="space-y-2">
      {notifs.map((n) => (
        <div
          key={n.id}
          className={`bg-white border rounded-xl px-4 py-3 flex items-start justify-between gap-3 ${n.is_read ? "opacity-60" : ""}`}
        >
          <div>
            <span className={`text-[10px] font-bold px-1.5 py-px rounded border ${typeCls[n.type] ?? typeCls.INFO}`}>
              {n.type.replace("_", " ")}
            </span>
            <div className="text-xs font-medium text-gray-900 mt-1">{n.title}</div>
            {n.message && <div className="text-[11px] text-gray-500">{n.message}</div>}
            {n.created_at && (
              <div className="text-[10px] text-gray-400 mt-0.5">{n.created_at.slice(0, 16).replace("T", " ")}</div>
            )}
          </div>
          <button onClick={() => del(n.id)} className="text-[11px] text-gray-400 hover:text-red-600 underline shrink-0">
            delete
          </button>
        </div>
      ))}
    </div>
  );
}
