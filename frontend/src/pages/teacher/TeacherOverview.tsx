import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { Avatar, StatCard, StatusPill, type StatTone } from "../../components/ui";
import { Icon } from "../../lib/icons";

export default function TeacherOverview({ token, onNav }: { token: string; onNav: (t: "review" | "performance" | "assignments" | "notifications" | "subjects") => void }) {
  const flagged = useQuery({
    queryKey: ["/evaluations/flagged?status=pending", token],
    queryFn: () => api("/evaluations/flagged?status=pending", token ?? ""),
    enabled: !!token,
  });
  const atRisk = useQuery({
    queryKey: ["/analytics/performance/flagged", token],
    queryFn: () => api("/analytics/performance/flagged", token ?? ""),
    enabled: !!token,
  });
  const pairs = useQuery({
    queryKey: ["/institute/teacher-subjects", token],
    queryFn: () => api("/institute/teacher-subjects", token ?? ""),
    enabled: !!token,
  });
  const notifs = useQuery({
    queryKey: ["/notifications", token],
    queryFn: () => api("/notifications", token ?? ""),
    enabled: !!token,
  });
  const me = useQuery({
    queryKey: ["me", token],
    queryFn: () => api("/auth/me", token ?? ""),
    enabled: !!token,
  });
  const myOwn = useQuery({
    queryKey: ["/attendance/my-own", token],
    queryFn: () => api("/attendance/my-own", token ?? ""),
    enabled: !!token,
  });
  const myOwnRows: any[] = myOwn.data ?? [];
  const myOwnPct = myOwnRows.length
    ? Math.round((myOwnRows.filter((r) => String(r.status).toUpperCase() === "PRESENT").length / myOwnRows.length) * 100)
    : null;

  const subjects = new Set(((pairs.data ?? []) as any[]).map((p: any) => p.subject_id)).size;
  const cards: { label: string; value: React.ReactNode; go: () => void; tone: StatTone; hint: string }[] = [
    { label: "Pending reviews", value: (flagged.data ?? []).length, go: () => onNav("review"), tone: (flagged.data ?? []).length > 0 ? "accent" : "tint", hint: "Tap to review flagged evaluations" },
    { label: "Flagged students", value: (atRisk.data ?? []).length, go: () => onNav("performance"), tone: (atRisk.data ?? []).length > 0 ? "rose" : "tint", hint: "Students needing support" },
    { label: "My subjects", value: subjects, go: () => onNav("subjects"), tone: "primary", hint: "Classes you teach" },
    { label: "Unread notifications", value: notifs.data?.unread_count ?? "…", go: () => onNav("notifications"), tone: "violet", hint: "Inbox messages" },
  ];
  const recent = ((notifs.data?.notifications ?? []) as any[]).slice(0, 5);
  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div
        className="rounded-2xl p-5 text-white shadow-lg shadow-indigo-900/25 transition hover:shadow-xl hover:-translate-y-0.5 duration-200"
        style={{ background: "linear-gradient(120deg,#1E2A78 0%,#31439f 55%,#4f46e5 110%)" }}
      >
        <h1 className="text-xl font-bold">Overview</h1>
        <p className="text-xs text-indigo-100/85 mt-1">Reviews waiting, students to support, and your classes at a glance.</p>
      </div>
      <div className="grid md:grid-cols-2 gap-3">
        <section className="gf-card p-4 flex items-center gap-3" aria-label="My profile">
          <Avatar name={me.data?.name ?? me.data?.email ?? "Teacher"} size={44} />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold truncate">{me.data?.name ?? "…"}</p>
            <p className="text-xs truncate" style={{ color: "var(--muted)" }}>
              {me.data?.department_name ?? "Instructor"} · {me.data?.email ?? ""}
            </p>
            <p className="text-[11px] mt-0.5" style={{ color: "var(--muted)" }}>{subjects} subject{subjects === 1 ? "" : "s"} assigned</p>
          </div>
        </section>
        <section className="gf-card p-4 flex items-center gap-3" aria-label="My own attendance">
          <span className="inline-flex w-11 h-11 rounded-xl items-center justify-center shrink-0" style={{ background: "var(--brand-50)", color: "var(--brand)" }} aria-hidden="true">
            <Icon name="attendance" size={20} />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold">My attendance</p>
            <p className="text-xs" style={{ color: "var(--muted)" }}>
              {myOwnPct === null ? "No sessions marked yet" : `${myOwnPct}% present (${myOwnRows.length} sessions)`}
            </p>
          </div>
          {myOwnPct !== null && <StatusPill status={myOwnPct >= 75 ? "published" : "flagged"} label={myOwnPct >= 75 ? "On track" : "Below 75%"} />}
        </section>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {cards.map((c) => (
          <StatCard key={c.label} label={c.label} value={c.value} hint={c.hint} tone={c.tone} onClick={c.go} />
        ))}
      </div>
      <section className="bg-white border rounded-2xl p-5 shadow-xs">
        <h2 className="text-sm font-bold text-gray-900 mb-3">Recent activity</h2>
        {recent.length === 0 ? (
          <p className="text-xs text-gray-400">Nothing yet — activity appears as assignments publish and students submit.</p>
        ) : (
          <div className="space-y-2">
            {recent.map((n: any) => (
              <div key={n.id} className="text-xs text-gray-600" style={{ background: "var(--bg)", borderRadius: "0.7rem", padding: "0.6rem 0.8rem" }}>
                <span className="font-semibold text-gray-900">{n.title}</span>
                <span className="text-gray-400"> · {n.created_at?.slice(0, 16).replace("T", " ") ?? ""}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

