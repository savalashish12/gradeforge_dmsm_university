export default function ServerErrorPage({
  detail,
  onRetry,
  onHome,
}: {
  detail?: string;
  onRetry: () => void;
  onHome: () => void;
}) {
  return (
    <div className="min-h-screen" style={{ background: "#faf8ff", display: "flex", alignItems: "center", justifyContent: "center", padding: "2rem" }}>
      <main className="gf-card" style={{ maxWidth: 480, width: "100%", padding: "2.5rem", textAlign: "center", boxShadow: "0 20px 50px rgba(15,23,42,0.08)" }}>
        <div style={{ fontSize: "4rem", fontWeight: 800, color: "#dc2626", letterSpacing: "-0.05em" }}>500</div>
        <h1 className="text-xl font-bold tracking-tight mt-2">Something broke on our side</h1>
        <p className="text-sm text-gray-500 mt-2" style={{ lineHeight: 1.6 }}>
          An unexpected error interrupted this view. Nothing was deleted — try again, or head home.
        </p>
        {detail && (
          <p className="text-xs mt-3 p-3" style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "0.6rem", color: "#991b1b", fontFamily: "monospace", wordBreak: "break-word" }}>
            {detail}
          </p>
        )}
        <div className="gf-row mt-6" style={{ justifyContent: "center" }}>
          <button onClick={onRetry} className="gf-btn-primary">Try again</button>
          <button onClick={onHome} className="gf-btn-ghost">Back to Home</button>
        </div>
      </main>
    </div>
  );
}
