import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useStore } from "../store";
import { StatusBadge } from "../components/StatusBadge";
import { AlertBanner, ConfirmDialog, Skeleton, Spinner, Tag, Tooltip } from "../components/ui";
import { Icon } from "../lib/icons";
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
  const [confirmPublish, setConfirmPublish] = useState(false);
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
      <div className="min-h-screen flex items-center justify-center p-6" style={{ background: "var(--bg)" }}>
        <div className="w-full max-w-3xl space-y-4" role="status" aria-label="Loading evaluation review">
          <Skeleton variant="card" />
          <Skeleton lines={5} />
          <Skeleton variant="table" lines={3} />
        </div>
      </div>
    );
  }

  if (evalQuery.isError || !evaluation) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" style={{ background: "var(--bg)" }}>
        <div className="w-full max-w-md space-y-4 text-center">
          <AlertBanner tone="error" title="Failed to load evaluation" message="The evaluation could not be loaded. Check your connection and try again." />
          <div className="flex justify-center gap-2 flex-wrap">
            <button onClick={() => evalQuery.refetch()} className="gf-btn-ghost">Retry</button>
            <button onClick={onBack} className="gf-btn-primary">Back to Dashboard</button>
          </div>
        </div>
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
                <span className="inline-flex items-center gap-1 text-xs bg-amber-100 text-amber-900 border border-amber-300 font-semibold px-2 py-0.5 rounded-full">
                  <Icon name="triangleAlert" size={13} /> Consistency Flagged
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500">
              Student: {evaluation.student_name} ({evaluation.student_email}) · File: {evaluation.file_name}
            </p>
          </div>
        </div>

        {/* Progress, prev/next & score */}
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium" style={{ color: "var(--muted)" }} aria-live="polite">
            Criterion {Math.min(selectedIndex + 1, criteria.length)} of {criteria.length}
          </span>
          <button
            type="button"
            onClick={() => setSelectedIndex((i) => (i - 1 + criteria.length) % Math.max(1, criteria.length))}
            className="gf-btn-ghost"
            style={{ padding: ".35rem .6rem" }}
            aria-label="Previous criterion"
          >
            ← Prev
          </button>
          <button
            type="button"
            onClick={() => setSelectedIndex((i) => (i + 1) % Math.max(1, criteria.length))}
            className="gf-btn-ghost"
            style={{ padding: ".35rem .6rem" }}
            aria-label="Next criterion"
          >
            Next →
          </button>
          <div className="text-right">
            <div className="text-xs text-gray-400">Current Score</div>
            <div className="text-xl font-bold" style={{ color: "var(--brand)" }}>
              {evaluation.final_score !== null ? `${evaluation.final_score}%` : "Pending"}
            </div>
          </div>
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
            <AlertBanner
              tone={message.toLowerCase().includes("fail") ? "error" : "success"}
              title={message.toLowerCase().includes("fail") ? "Action failed" : "Done"}
              message={message}
            />
          )}

          {/* Keyboard Shortcuts Helper */}
          <div className="rounded-lg px-3 py-1.5 text-[11px] flex items-center justify-between flex-wrap gap-2 border" style={{ background: "var(--brand-50)", borderColor: "var(--border)", color: "var(--muted)" }}>
            <span className="font-semibold" style={{ color: "var(--text)" }}>Keyboard shortcuts</span>
            <div className="flex gap-3 items-center">
              <span className="inline-flex items-center gap-1"><Tag>A</Tag> Accept AI</span>
              <span className="inline-flex items-center gap-1"><Tag>E</Tag> Edit Score</span>
              <span className="inline-flex items-center gap-1"><Tag>N</Tag> Next Criterion</span>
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

      {/* Sticky publish bar */}
      <div className="sticky bottom-0 border-t px-6 py-3 flex items-center justify-between gap-3 flex-wrap" style={{ background: "var(--surface)", borderColor: "var(--border)", boxShadow: "0 -6px 20px rgba(30,42,120,.08)" }}>
        <span className="text-xs" style={{ color: "var(--muted)" }} aria-live="polite">
          {evaluation.status === "PUBLISHED"
            ? "Published to the student."
            : `${reviews.length} of ${criteria.length} criteria reviewed`}
        </span>
        <Tooltip label={allReviewed ? "Publish this evaluation to the student" : "Review every criterion before publishing"}>
          <span>
            <button
              type="button"
              onClick={() => setConfirmPublish(true)}
              disabled={!allReviewed || publishing || evaluation.status === "PUBLISHED"}
              className="gf-btn-primary nudge disabled:opacity-50"
              style={evaluation.status === "PUBLISHED" ? { background: "var(--ok)" } : undefined}
            >
              {evaluation.status === "PUBLISHED" ? (
                <><Icon name="ok" size={15} /> Published</>
              ) : publishing ? (
                <><Spinner size={14} /> Publishing…</>
              ) : allReviewed ? (
                <>Publish to Student <span className="icon" aria-hidden="true">→</span></>
              ) : (
                `Publish (${criteria.length - reviews.length} unreviewed)`
              )}
            </button>
          </span>
        </Tooltip>
      </div>

      <ConfirmDialog
        open={confirmPublish}
        title="Publish to student?"
        message="The final score and per-criterion feedback will become visible to the student immediately. This cannot be unpublished from here."
        confirmLabel="Publish results"
        onCancel={() => setConfirmPublish(false)}
        onConfirm={() => { setConfirmPublish(false); handlePublish(); }}
      />
    </div>
  );
}
