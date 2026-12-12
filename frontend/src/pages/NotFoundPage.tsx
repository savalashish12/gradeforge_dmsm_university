import StaticShell, { type LegalDoc } from "../components/StaticShell";

export default function NotFoundPage({
  onHome,
  onSignIn,
  onHelp,
  onLegal,
}: {
  onHome: () => void;
  onSignIn: () => void;
  onHelp: () => void;
  onLegal: (doc: LegalDoc) => void;
}) {
  return (
    <StaticShell onHome={onHome} onSignIn={onSignIn} onHelp={onHelp} onLegal={onLegal}>
      <div className="gf-container" style={{ paddingBlock: "4rem", textAlign: "center" }}>
        <div style={{ fontSize: "4rem", fontWeight: 800, color: "#0058bd", letterSpacing: "-0.05em" }}>404</div>
        <h1 className="text-xl font-bold tracking-tight mt-2">This page slipped out of the register</h1>
        <p className="text-sm text-gray-500 mt-2" style={{ maxWidth: 440, marginInline: "auto", lineHeight: 1.6 }}>
          The link you followed doesn't exist or was moved. Your data is safe — pick a way back below.
        </p>
        <div className="gf-row mt-6" style={{ justifyContent: "center" }}>
          <button onClick={onHome} className="gf-btn-primary">Back to Home</button>
          <button onClick={onSignIn} className="gf-btn-ghost">Sign In</button>
        </div>
      </div>
    </StaticShell>
  );
}
