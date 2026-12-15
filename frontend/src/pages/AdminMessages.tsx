import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { DataTable, EmptyState, ErrorState, PageHeader, Skeleton, StatusPill, useToast } from "../components/ui";
import { Icon } from "../lib/icons";

/** UI-1: admin inbox for public contact-form messages. */
export default function AdminMessages({ token }: { token: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({
    queryKey: ["/admin/contact-messages", token],
    queryFn: () => api("/admin/contact-messages", token ?? ""),
    enabled: !!token,
  });
  const rows: any[] = q.data ?? [];

  async function markHandled(id: string) {
    try {
      await api(`/admin/contact-messages/${id}/handled`, token, { method: "PATCH" });
      toast.show("Message marked as handled.", "success");
      qc.invalidateQueries({ queryKey: ["/admin/contact-messages"] });
    } catch (err) {
      toast.show(err instanceof Error ? err.message : "Could not update the message", "error");
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Contact Messages"
        subtitle="Messages sent through the public contact form. Mark each one handled once replied."
      />
      {q.isLoading && <Skeleton variant="table" lines={4} />}
      {q.isError && (
        <ErrorState title="Could not load messages" message="Check your connection and try again." onRetry={() => q.refetch()} />
      )}
      {!q.isLoading && !q.isError && rows.length === 0 && (
        <EmptyState title="Inbox zero" hint="New public contact messages will appear here." icon={<Icon name="mail" size={34} />} />
      )}
      {rows.length > 0 && (
        <section className="gf-card p-3" aria-label="Contact messages">
          <DataTable
            columns={[
              {
                key: "name", label: "From", render: (m: any) => (
                  <span>
                    <span className="block font-medium" style={{ color: "var(--text)" }}>{m.name}</span>
                    <span className="block text-[11px]" style={{ color: "var(--muted)" }}>{m.email}</span>
                  </span>
                ),
              },
              { key: "role", label: "Role", render: (m: any) => m.role ?? "—" },
              { key: "subject", label: "Subject", render: (m: any) => <span className="font-medium">{m.subject}</span> },
              {
                key: "message", label: "Message", render: (m: any) => (
                  <span className="block max-w-72 truncate" title={m.message} style={{ color: "var(--muted)" }}>{m.message}</span>
                ),
              },
              { key: "created_at", label: "Received", render: (m: any) => String(m.created_at ?? "").slice(0, 16).replace("T", " ") || "—" },
              {
                key: "status", label: "Status", render: (m: any) => (
                  <StatusPill status={m.status === "handled" ? "published" : "flagged"} label={m.status === "handled" ? "Handled" : "New"} />
                ),
              },
              {
                key: "id", label: "Action", render: (m: any) => (
                  m.status === "handled" ? (
                    <span className="text-xs" style={{ color: "var(--muted)" }}>—</span>
                  ) : (
                    <button
                      type="button"
                      className="gf-btn-ghost text-xs"
                      style={{ padding: ".4rem .7rem" }}
                      onClick={() => markHandled(m.id)}
                    >
                      Mark handled
                    </button>
                  )
                ),
              },
            ]}
            rows={rows as any}
            searchKey="email"
            emptyTitle="No messages match your search."
          />
        </section>
      )}
      {toast.node}
    </div>
  );
}
