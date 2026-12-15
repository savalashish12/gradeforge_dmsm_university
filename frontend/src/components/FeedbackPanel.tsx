import { useState } from "react";
import { Tag } from "./ui";
import { Icon } from "../lib/icons";

export type CriterionFeedback = {
  criteria_id: string;
  score: number;
  justification: string;
  rag_sources?: any[];
};

export type HumanReviewItem = {
  criteria_id: string;
  action: "ACCEPT" | "EDIT" | "REJECT";
  edited_score: number | null;
  notes: string | null;
};

type Criterion = {
  id: string;
  name: string;
  max_score: number;
  weight: number;
  description?: string;
};

interface FeedbackPanelProps {
  criteria: Criterion[];
  feedback: CriterionFeedback[];
  reviews: HumanReviewItem[];
  selectedIndex: number;
  onSelectIndex: (idx: number) => void;
  onReviewAction: (
    criteriaId: string,
    action: "ACCEPT" | "EDIT" | "REJECT",
    editedScore?: number,
    notes?: string
  ) => void;
}

export const FeedbackPanel: React.FC<FeedbackPanelProps> = ({
  criteria,
  feedback,
  reviews,
  selectedIndex,
  onSelectIndex,
  onReviewAction,
}) => {
  const [editScore, setEditScore] = useState<Record<string, string>>({});
  const [editNotes, setEditNotes] = useState<Record<string, string>>({});

  const feedbackMap = new Map(feedback.map((f) => [f.criteria_id, f]));
  const reviewMap = new Map(reviews.map((r) => [r.criteria_id, r]));

  return (
    <div className="bg-white border rounded-xl p-4 shadow-sm space-y-4">
      <div className="flex items-center justify-between border-b pb-2">
        <div>
          <h3 className="font-semibold text-gray-800">Rubric Feedback & Review</h3>
          <p className="text-xs text-gray-500">
            Review each criterion: Accept AI score, Edit score, or Reject with notes
          </p>
        </div>
        <div className="text-xs font-medium text-gray-600 bg-gray-100 px-2.5 py-1 rounded-lg">
          {reviews.length} of {criteria.length} reviewed
        </div>
      </div>

      <div className="space-y-3">
        {criteria.map((c, idx) => {
          const isSelected = idx === selectedIndex;
          const fb = feedbackMap.get(c.id);
          const rev = reviewMap.get(c.id);
          const aiScore = fb?.score ?? 0;

          const currentEditScore =
            editScore[c.id] ?? (rev?.edited_score !== null && rev?.edited_score !== undefined
              ? String(rev.edited_score)
              : String(aiScore));
          const currentNotes = editNotes[c.id] ?? (rev?.notes ?? "");

          return (
            <div
              key={c.id}
              onClick={() => onSelectIndex(idx)}
              className={`rounded-xl border p-4 transition-all cursor-pointer ${
                isSelected
                  ? "border-blue-500 ring-2 ring-blue-100 shadow-sm"
                  : "border-gray-200 hover:border-gray-300"
              }`}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-2 mb-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-gray-900 text-sm">
                      {idx + 1}. {c.name}
                    </span>
                    <span className="text-xs text-gray-400">
                      ({c.weight}% weight · max {c.max_score} pts)
                    </span>
                  </div>
                  {c.description && (
                    <p className="text-xs text-gray-500 mt-0.5">{c.description}</p>
                  )}
                </div>

                {/* Status badge */}
                <div>
                  {rev ? (
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                        rev.action === "ACCEPT"
                          ? "bg-green-100 text-green-800 border border-green-200"
                          : rev.action === "EDIT"
                          ? "bg-blue-100 text-blue-800 border border-blue-200"
                          : "bg-red-100 text-red-800 border border-red-200"
                      }`}
                    >
                      {rev.action === "EDIT"
                        ? `Edited (${rev.edited_score} pts)`
                        : rev.action === "ACCEPT"
                        ? `Accepted (${aiScore} pts)`
                        : "Rejected"}
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                      Needs Review
                    </span>
                  )}
                </div>
              </div>

              {/* AI Justification */}
              <div className="bg-gray-50 p-3 rounded-lg text-xs space-y-1 my-3 border border-gray-100">
                <div className="flex justify-between font-medium text-gray-700">
                  <span>AI Suggested Score:</span>
                  <span className="font-bold text-blue-600">
                    {aiScore} / {c.max_score} pts
                  </span>
                </div>
                <p className="text-gray-600 leading-relaxed">
                  {fb?.justification || "No justification provided."}
                </p>
              </div>

              {/* Action Controls (Expanded when selected) */}
              {isSelected && (
                <div
                  className="mt-3 pt-3 border-t border-gray-100 space-y-3 text-xs"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onReviewAction(c.id, "ACCEPT", aiScore, currentNotes)}
                      className={`px-3 py-1.5 rounded-lg font-medium transition ${
                        rev?.action === "ACCEPT"
                          ? "bg-green-600 text-white"
                          : "bg-green-50 text-green-700 border border-green-300 hover:bg-green-100"
                      }`}
                    >
                      <span className="inline-flex items-center gap-1"><Icon name="ok" size={13} /> Accept AI ({aiScore} pts)</span>
                    </button>
                    <Tag>A</Tag>

                    <button
                      type="button"
                      onClick={() => {
                        const scoreNum = parseFloat(currentEditScore) || 0;
                        onReviewAction(c.id, "EDIT", scoreNum, currentNotes);
                      }}
                      className={`px-3 py-1.5 rounded-lg font-medium transition ${
                        rev?.action === "EDIT"
                          ? "bg-blue-600 text-white"
                          : "bg-blue-50 text-blue-700 border border-blue-300 hover:bg-blue-100"
                      }`}
                    >
                      <span className="inline-flex items-center gap-1"><Icon name="edit" size={13} /> Edit Score</span>
                    </button>
                    <Tag>E</Tag>

                    <button
                      type="button"
                      onClick={() => onReviewAction(c.id, "REJECT", 0, currentNotes)}
                      className={`px-3 py-1.5 rounded-lg font-medium transition ${
                        rev?.action === "REJECT"
                          ? "bg-red-600 text-white"
                          : "bg-red-50 text-red-700 border border-red-300 hover:bg-red-100"
                      }`}
                    >
                      <span className="inline-flex items-center gap-1"><Icon name="xCircle" size={13} /> Reject</span>
                    </button>
                  </div>

                  {/* Inline Score Override & Notes Input */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-1">
                      <label className="block text-[11px] text-gray-500 font-medium mb-1">
                        Override Score (max {c.max_score})
                      </label>
                      <input
                        type="number"
                        min="0"
                        max={c.max_score}
                        step="0.5"
                        value={currentEditScore}
                        onChange={(e) =>
                          setEditScore({ ...editScore, [c.id]: e.target.value })
                        }
                        className="w-full border rounded-lg px-2.5 py-1 text-xs"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[11px] text-gray-500 font-medium mb-1">
                        Instructor Feedback / Justification Notes
                      </label>
                      <input
                        type="text"
                        placeholder="Add notes explaining grade change..."
                        value={currentNotes}
                        onChange={(e) =>
                          setEditNotes({ ...editNotes, [c.id]: e.target.value })
                        }
                        className="w-full border rounded-lg px-2.5 py-1 text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
