import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import SiteHeader from "./SiteHeader";
import SiteFooter from "./SiteFooter";
import { Breadcrumbs } from "./ui";

export type LegalDoc = "terms" | "privacy" | "cookies" | "credits";

/**
 * UI-1 public shell: new SiteHeader (top bar + glass nav) on top, new
 * SiteFooter at the bottom, with an optional breadcrumb slot under the bar
 * for inner pages. Props are the original shell callbacks (onRegister is
 * optional — pages that never had it fall back to router navigation).
 */
export default function StaticShell({
  onHome,
  onSignIn,
  onRegister,
  onHelp,
  onLegal,
  breadcrumbs,
  children,
}: {
  onHome: () => void;
  onSignIn: () => void;
  onRegister?: () => void;
  onHelp: () => void;
  onLegal: (doc: LegalDoc) => void;
  breadcrumbs?: { label: string; onClick?: () => void }[];
  children: React.ReactNode;
}) {
  const health = useQuery({
    queryKey: ["health"],
    queryFn: () => api("/health"),
    refetchInterval: 30000,
  });

  return (
    <div className="min-h-screen flex flex-col" style={{ background: "var(--bg)", color: "var(--text)" }}>
      <SiteHeader apiOnline={!!health.data} onSignIn={onSignIn} onRegister={onRegister} onHome={onHome} />

      {breadcrumbs && breadcrumbs.length > 0 && (
        <div className="gf-container pt-4 gf-print-hide">
          <Breadcrumbs items={breadcrumbs} />
        </div>
      )}

      <main className="flex-1">{children}</main>

      <SiteFooter onSignIn={onSignIn} onRegister={onRegister} onHome={onHome} onHelp={onHelp} onLegal={onLegal} />
    </div>
  );
}
