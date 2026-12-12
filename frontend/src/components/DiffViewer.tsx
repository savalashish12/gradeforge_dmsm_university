
export type RunItem = {
  criteria_id: string;
  criteria_name?: string;
  score: number;
  justification: string;
  rag_sources?: any[];
};

export type RunData = {
  id?: string;
  run_number: number;
  temperature: number;
  model: string;
  items: RunItem[];
};

type Criterion = {
  id: string;
  name: string;
  max_score: number;
  weight: number;
  description?: string;
};

interface DiffViewerProps {
  runs: RunData[];
  criteria: Criterion[];
}

export const DiffViewer: React.FC<DiffViewerProps> = ({ runs, criteria }) => {
  const run1 = runs.find((r) => r.run_number === 1) || runs[0];
  const run2 = runs.find((r) => r.run_number === 2) || runs[1];

  const run1Items = new Map((run1?.items || []).map((i) => [i.criteria_id, i]));
  const run2Items = new Map((run2?.items || []).map((i) => [i.criteria_id, i]));

  return (
    <div className="bg-white border rounded-xl p-4 shadow-sm space-y-4">
      <div className="flex items-center justify-between border-b pb-2">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-gray-800">Self-Consistency Diff</span>
          <span className="text-xs bg-amber-100 text-amber-800 font-medium px-2 py-0.5 rounded-full border border-amber-200">
            Threshold: |Δ| &gt; 8 pts
          </span>
        </div>
        <div className="text-xs text-gray-500">
          Run 1 (t=0.0) vs Run 2 (t=0.3)
        </div>
      </div>

      <div className="space-y-3">
        {criteria.map((c) => {
          const item1 = run1Items.get(c.id);
          const item2 = run2Items.get(c.id);
          const score1 = item1?.score ?? 0;
          const score2 = item2?.score ?? 0;
          const delta = Math.abs(score1 - score2);
          const isFlagged = delta > 8;

          return (
            <div
              key={c.id}
              className={`rounded-lg border p-3 text-xs transition-colors ${
                isFlagged
                  ? "bg-amber-50/70 border-amber-300 ring-1 ring-amber-300"
                  : "bg-gray-50/70 border-gray-200"
              }`}
            >
              <div className="flex items-center justify-between font-medium mb-2">
                <span className="text-gray-900 font-semibold">{c.name}</span>
                <div className="flex items-center gap-2">
                  <span className="text-gray-500">Max: {c.max_score} pts</span>
                  <span
                    className={`px-2 py-0.5 rounded font-mono font-bold ${
                      isFlagged
                        ? "bg-amber-200 text-amber-900"
                        : "bg-gray-200 text-gray-700"
                    }`}
                  >
                    Δ {delta.toFixed(1)} pts
                  </span>
                  {isFlagged && (
                    <span className="text-[11px] text-amber-700 font-semibold">
                      ⚠ Inconsistent
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="bg-white p-2.5 rounded border border-gray-200 space-y-1">
                  <div className="flex justify-between items-center text-gray-500 font-medium">
                    <span>Run 1 (t=0.0)</span>
                    <span className="font-bold text-blue-700 text-sm">{score1} pts</span>
                  </div>
                  <p className="text-gray-600 line-clamp-3 leading-relaxed">
                    {item1?.justification || "No justification recorded"}
                  </p>
                </div>

                <div className="bg-white p-2.5 rounded border border-gray-200 space-y-1">
                  <div className="flex justify-between items-center text-gray-500 font-medium">
                    <span>Run 2 (t=0.3)</span>
                    <span className="font-bold text-purple-700 text-sm">{score2} pts</span>
                  </div>
                  <p className="text-gray-600 line-clamp-3 leading-relaxed">
                    {item2?.justification || "No justification recorded"}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
