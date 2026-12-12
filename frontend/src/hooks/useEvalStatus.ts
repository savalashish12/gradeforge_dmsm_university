import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useStore } from "../store";

export interface EvalStatusState {
  status: string;
  step?: string;
  finalScore?: number | null;
  consistencyFlag?: boolean;
  isTerminal: boolean;
  error?: string | null;
}

export function useEvalStatus(submissionId: string | null) {
  const queryClient = useQueryClient();
  const token = useStore((s) => s.token);
  const [state, setState] = useState<EvalStatusState>({
    status: "QUEUED",
    isTerminal: false,
    error: null,
  });

  useEffect(() => {
    if (!submissionId || !token) return;

    const url = `http://127.0.0.1:8000/submissions/${submissionId}/stream`;
    const es = new EventSource(url);

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        setState({
          status: data.status,
          step: data.step,
          finalScore: data.final_score ?? null,
          consistencyFlag: data.consistency_flag ?? false,
          isTerminal: !!data.terminal,
          error: data.error ?? null,
        });

        if (data.terminal) {
          queryClient.invalidateQueries({ queryKey: ["mine"] });
          queryClient.invalidateQueries({ queryKey: ["assignment_submissions"] });
          queryClient.invalidateQueries({ queryKey: ["assignments"] });
          es.close();
        }
      } catch (err) {
        console.error("Error parsing SSE event", err);
      }
    };

    es.onerror = () => {
      // In case stream ends or disconnects
      es.close();
    };

    return () => {
      es.close();
    };
  }, [submissionId, token, queryClient]);

  return state;
}
