import StaticShell, { type LegalDoc } from "../components/StaticShell";

export default function MaintenancePage({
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
        <div style={{ fontSize: 56 }}>🛠</div>
        <h1 className="text-xl font-bold tracking-tight mt-3">GradeForge is under maintenance</h1>
        <p className="text-sm text-gray-500 mt-2" style={{ maxWidth: 440, marginInline: "auto", lineHeight: 1.6 }}>
          We're applying an update — grading queues are paused and will resume automatically.
          No submissions or marks are lost during maintenance windows.
        </p>
        <div className="gf-row mt-6" style={{ justifyContent: "center" }}>
          <button onClick={onHome} className="gf-btn-primary">Check again</button>
        </div>
      </div>
    </StaticShell>
  );
}
