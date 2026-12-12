import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import VerifyEmailPage from "../pages/VerifyEmailPage";

/** Amber nudge on top of every dashboard until the user verifies their email. */
export default function VerifyBanner({ token }: { token: string }) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const me = useQuery({
    queryKey: ["me", token],
    queryFn: () => api("/auth/me", token ?? ""),
    enabled: !!token,
  });

  if (!me.data || me.data.email_verified) return null;

  return (
    <>
      <div
        className="gf-row text-sm"
        style={{
          background: "#fffbeb",
          border: "1px solid #fde68a",
          borderRadius: "0.9rem",
          padding: "0.8rem 1rem",
          gap: "0.75rem",
          justifyContent: "space-between",
        }}
      >
        <span style={{ color: "#92400e" }}>
          ✉️ <strong>Verify your email</strong> to unlock account recovery and notifications.
        </span>
        <button
          onClick={() => setOpen(true)}
          className="text-sm font-semibold"
          style={{ background: "#0058bd", color: "#fff", borderRadius: "0.6rem", padding: "0.45rem 1rem", whiteSpace: "nowrap" }}
        >
          Verify now →
        </button>
      </div>

      {open && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.5)", zIndex: 50, display: "flex", alignItems: "flex-start", justifyContent: "center", overflowY: "auto", padding: "2rem 1rem" }}
          onClick={() => setOpen(false)}
        >
          <div style={{ width: "100%", maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
            <VerifyEmailPage
              token=""
              authToken={token}
              onBack={() => setOpen(false)}
              onDone={() => {
                setOpen(false);
                queryClient.invalidateQueries({ queryKey: ["me", token] });
              }}
            />
          </div>
        </div>
      )}
    </>
  );
}
