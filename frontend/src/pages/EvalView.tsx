import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useStore } from "../store";
import { StatusBadge } from "../components/StatusBadge";
import { DiffViewer } from "../components/DiffViewer";
import { FeedbackPanel } from "../components/FeedbackPanel";
import { PDFViewer } from "../components/PDFViewer";

interface EvalViewProps {
  evaluationId: string;
  onBack: () => void;
}

export default function EvalView({ evaluationId, onBack }: EvalViewProps) {
  const { token } = useStore();
  const queryClient = useQueryClient();
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [publishing, setPublishing] = useState(false);
  const [message, setMessage] = useState("");

  const evalQuery = useQuery({
    queryKey: ["evaluation", evaluationId, token],
    queryFn: () => api(`/evaluations/${evaluationId}`, token ?? ""),
    enabled: !!token && !!evaluationId,
  });

  const evaluation = evalQuery.data;
  const criteria = useMemo(() => evaluation?.rubric?.criteria ?? [], [evaluation]);
  const feedback = useMemo(() => evaluation?.final_feedback ?? [], [evaluation]);
  const reviews = evaluation?.reviews ?? [];
  const runs = evaluation?.runs ?? [];
  const isFlagged = evaluation?.consistency_flag;
  const allReviewed = evaluation?.all_reviewed ?? false;

  const handleReviewAction = useCallback(async (
    criteriaId: string,
    action: "ACCEPT" | "EDIT" | "REJECT",
    editedScore?: number,
    notes?: string
  ) => {
    setMessage("");
    try {
      await api(`/evaluations/${evaluationId}/review`, token ?? "", {
        method: "PATCH",
        body: JSON.stringify({
          criteria_id: criteriaId,
          action,
          edited_score: editedScore,
          notes,
          publish: false,
        }),
      });
      queryClient.invalidateQueries({ queryKey: ["evaluation", evaluationId] });
      // Advance to next criterion automatically for high-throughput grading
      if (selectedIndex < criteria.length - 1) {
        setSelectedIndex((prev) => prev + 1);
      }
    } catch (err) {
      setMessage(`Review update failed: ${err instanceof Error ? err.message : err}`);
    }
  }, [evaluationId, token, queryClient, selectedIndex, criteria.length]);

  async function handlePublish() {
    if (!allReviewed) return;
    setPublishing(true);
    setMessage("");
    try {
      await api(`/evaluations/${evaluationId}/publish`, token ?? "", {
        method: "POST",
      });
      setMessage("Evaluation successfully PUBLISHED to student!");
      queryClient.invalidateQueries({ queryKey: ["evaluation", evaluationId] });
      queryClient.invalidateQueries({ queryKey: ["assignments"] });
    } catch (err) {
      setMessage(`Publish failed: ${err instanceof Error ? err.message : err}`);
    } finally {
      setPublishing(false);
    }
  }

  // Keyboard shortcuts: A (Accept), E (Edit), N (Next)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      // Don't intercept when typing in input or textarea
      if (["INPUT", "TEXTAREA"].includes((e.target as HTMLElement).tagName)) {
        return;
      }
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % (criteria.length || 1));
      } else if (e.key === "a" || e.key === "A") {
        const c = criteria[selectedIndex];
        if (c) {
          const fb = feedback.find((f: any) => f.criteria_id === c.id);
          const score = fb?.score ?? c.max_score;
          handleReviewAction(c.id, "ACCEPT", score);
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedIndex, criteria, feedback, handleReviewAction]);

  if (evalQuery.isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-gray-500">
        Loading evaluation review...
      </div>
    );
  }

  if (evalQuery.isError || !evaluation) {
    return (
      <div className="p-8 text-center space-y-4">
        <p className="text-red-600 font-semibold">Failed to load evaluation.</p>
        <button onClick={onBack} className="text-blue-600 underline text-sm">
          ← Back to Dashboard
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen text-sm bg-gray-50">
      {/* Top Navigation Bar */}
      <header className="bg-white border-b px-6 py-3 flex items-center justify-between shadow-xs">
        <div className="flex items-center gap-4">
          <button
            onClick={onBack}
            className="text-xs px-2.5 py-1 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-medium transition"
          >
            ← Back
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-bold text-gray-900 text-base">
                {evaluation.assignment_name}
              </h1>
              <StatusBadge status={evaluation.status} />
              {isFlagged && (
                <span className="text-xs bg-amber-100 text-amber-900 border border-amber-300 font-semibold px-2 py-0.5 rounded-full">
                  ⚠ Consistency Flagged
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500">
              Student: {evaluation.student_name} ({evaluation.student_email}) · File: {evaluation.file_name}
            </p>
          </div>
        </div>

        {/* Action button & score */}
        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="text-xs text-gray-400">Current Score</div>
            <div className="text-xl font-bold text-blue-600">
              {evaluation.final_score !== null ? `${evaluation.final_score}%` : "Pending"}
            </div>
          </div>

          <button
            onClick={handlePublish}
            disabled={!allReviewed || publishing || evaluation.status === "PUBLISHED"}
            className="px-5 py-2.5 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white rounded-xl font-semibold text-xs shadow-sm transition"
          >
            {evaluation.status === "PUBLISHED"
              ? "✓ Published"
              : publishing
              ? "Publishing..."
              : allReviewed
              ? "Publish to Student"
              : `Publish (${criteria.length - reviews.length} unreviewed)`}
          </button>
        </div>
      </header>

      {/* Main Split Layout */}
      <div className="flex-1 flex overflow-hidden p-4 gap-4">
        {/* Left Column: PDF Viewer */}
        <div className="w-1/2 h-full flex flex-col">
          <PDFViewer
            submissionId={evaluation.submission_id}
            fileName={evaluation.file_name}
            token={token ?? ""}
          />
        </div>

        {/* Right Column: DiffViewer & FeedbackPanel */}
        <div className="w-1/2 h-full overflow-y-auto space-y-4 pr-2">
          {message && (
            <div className="p-3 bg-blue-50 border border-blue-200 text-blue-800 text-xs rounded-xl font-medium">
              {message}
            </div>
          )}

          {/* Keyboard Shortcuts Helper */}
          <div className="bg-gray-100 border border-gray-200 rounded-lg px-3 py-1.5 text-[11px] text-gray-600 flex items-center justify-between">
            <span className="font-semibold text-gray-700">Keyboard Shortcuts:</span>
            <div className="flex gap-3">
              <span><kbd className="bg-white border rounded px-1 font-mono">A</kbd> Accept AI</span>
              <span><kbd className="bg-white border rounded px-1 font-mono">E</kbd> Edit Score</span>
              <span><kbd className="bg-white border rounded px-1 font-mono">N</kbd> Next Criterion</span>
            </div>
          </div>

          {/* DiffViewer (Amber if delta > 8) */}
          {runs.length >= 2 && (
            <DiffViewer runs={runs} criteria={criteria} />
          )}

          {/* Per-Criterion Feedback Panel */}
          <FeedbackPanel
            criteria={criteria}
            feedback={feedback}
            reviews={reviews}
            selectedIndex={selectedIndex}
            onSelectIndex={setSelectedIndex}
            onReviewAction={handleReviewAction}
          />
        </div>
      </div>
    </div>
  );
}
