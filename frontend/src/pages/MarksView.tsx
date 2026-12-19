import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { downloadProgressReport } from "../lib/reportDownload";
import { EmptyState, ErrorState, ProgressBar, Skeleton, Spinner, Tabs, useToast } from "../components/ui";
import { Icon } from "../lib/icons";
import emptyResults from "../assets/maroon/empty-results.webp";

type CompRow = {
  component_id: string;
  component_name: string;
  component_type: string;
  max_marks: number;
  weight_pct: number;
  obtained: number | null;
};

type SubjectView = {
  subject_id: string;
  subject_name: string;
  wing?: string | null;
  components: CompRow[];
  pct: number;
  grade: string;
};

function gradeCls(g: string) {
  if (g === "F" || g === "Fail") return "bg-red-100 text-red-700 border-red-200";
  if (["O", "A+", "Distinction", "First Class"].includes(g)) return "bg-green-100 text-green-700 border-green-200";
  return "bg-blue-100 text-blue-700 border-blue-200";
}
function wingLabel(w?: string | null) {
  if (w === "junior") return "Junior (HSC)";
  if (w === "ug") return "UG";
  if (w === "pg") return "PG";
  return null;
}

export default function MarksView({ token }: { token: string }) {
  const toast = useToast();
  const [tab, setTab] = useState<"current" | "transcript">("current");
  const [downloading, setDownloading] = useState(false);
  const mine = useQuery({
    queryKey: ["/marks/mine", token],
    queryFn: () => api("/marks/mine", token ?? ""),
    enabled: !!token,
  });

  const me = useQuery({
    queryKey: ["me", token],
    queryFn: () => api("/auth/me", token ?? ""),
    enabled: !!token,
  });

  const transcript = useQuery({
    queryKey: ["/marks/mine/transcript", token],
    queryFn: () => api("/marks/mine/transcript", token ?? ""),
    enabled: !!token,
  });
  const tData: any = transcript.data;
  const backlogs: any[] = tData?.backlogs ?? [];
  const latestTerm: any = tData?.terms?.length ? tData.terms[tData.terms.length - 1] : null;

  const subjects: SubjectView[] = mine.data?.subjects ?? [];
  const overall: number = mine.data?.overall_pct ?? 0;
    const overallGrade: string = mine.data?.overall_grade ?? "-";
  const overallWing: string | null = mine.data?.wing ?? null;
  const scheme = wingLabel(overallWing);

  return (
    <div className="space-y-6">
      <section className="bg-white border rounded-2xl p-5 shadow-xs flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">My Marks</h2>
          <p className="text-xs text-gray-500">
            {subjects.length} subject{subjects.length === 1 ? "" : "s"} · weighted by component
          </p>
        </div>
        <div className="text-right">
          {overallWing === "junior" ? (
            <>
              <div className="text-[11px] text-gray-400">Overall{scheme ? ` · ${scheme}` : ""}</div>
              <div className="text-2xl font-bold text-gray-900">{overall}%</div>
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${gradeCls(overallGrade)}`}>
                {overallGrade}
              </span>
            </>
          ) : (
            <>
              <div className="text-[11px] text-gray-400">Latest SGPA{scheme ? ` · ${scheme}` : ""}</div>
              <div className="text-2xl font-bold text-gray-900">
                {latestTerm?.sgpa !== null && latestTerm?.sgpa !== undefined ? latestTerm.sgpa : `${overall}%`}
              </div>
              <div className="flex gap-1.5 justify-end mt-1 flex-wrap">
                {tData?.cgpa !== null && tData?.cgpa !== undefined && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-800 border border-green-200">CGPA {tData.cgpa}</span>
                )}
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${gradeCls(overallGrade)}`}>
                  {overallGrade}
                </span>
                {backlogs.length > 0 && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200">
                    {backlogs.length} backlog{backlogs.length === 1 ? "" : "s"}
                  </span>
                )}
              </div>
            </>
          )}
          <div className="mt-2">
            <button
              disabled={!me.data?.id || downloading}
              onClick={async () => {
                setDownloading(true);
                try {
                  await downloadProgressReport(token ?? "", me.data.id);
                  toast.show("Progress report downloaded.", "success");
                } catch (e) {
                  toast.show(e instanceof Error ? e.message : "Download failed", "error");
                } finally {
                  setDownloading(false);
                }
              }}
              className="gf-btn-primary text-xs disabled:opacity-40"
              style={{ padding: ".5rem .9rem" }}
            >
              {downloading ? <Spinner size={14} /> : <Icon name="download" size={14} />}
              {downloading ? "Preparing PDF…" : "Download progress report (PDF)"}
            </button>
          </div>
        </div>
      </section>

      <Tabs
        tabs={[{ key: "current", label: "Current term" }, { key: "transcript", label: "Transcript" }]}
        active={tab}
        onChange={(k) => setTab(k as "current" | "transcript")}
      />

      {tab === "transcript" && tData && (tData.terms?.length > 0 || backlogs.length > 0) && (
        <section className="bg-white border rounded-2xl p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-semibold text-gray-900">Transcript</h3>
            {tData.cgpa !== null && tData.cgpa !== undefined && (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-800 border border-green-200">CGPA {tData.cgpa}</span>
            )}
            {backlogs.length > 0 && (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200">
                {backlogs.length} backlog{backlogs.length === 1 ? "" : "s"}: {backlogs.map((b: any) => b.subject_name ?? b.name).join(", ")}
              </span>
            )}
            {tData.wing && <span className="text-[11px] text-gray-400">{wingLabel(tData.wing)} scheme</span>}
          </div>
          {(tData.terms ?? []).map((term: any) => (
            <div key={term.semester_id} className="border rounded-xl p-3">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-semibold text-gray-800">{term.term_label}</span>
                <span className="text-gray-500">
                  {term.sgpa !== null && term.sgpa !== undefined ? `SGPA ${term.sgpa}` : `Overall ${term.overall_pct}%`}
                  {" · "}{term.result}
                </span>
              </div>
              <ul className="space-y-1 text-xs text-gray-600">
                {(term.subjects ?? []).map((s: any) => (
                  <li key={s.subject_id} className="flex justify-between">
                    <span>{s.name ?? s.subject_name}</span>
                    <span>{s.pct}% ({s.grade}){s.points !== null && s.points !== undefined ? ` · ${s.points} pts` : ""} · {s.credits} cr</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {tab === "current" && (mine.isLoading ? (
        <div className="grid md:grid-cols-2 gap-4"><Skeleton variant="card" /><Skeleton variant="card" /></div>
      ) : mine.isError ? (
        <ErrorState title="Could not load your marks" message="Check your connection and try again." onRetry={() => { mine.refetch(); transcript.refetch(); }} />
      ) : subjects.length === 0 ? (
        <EmptyState title="No marks published yet" hint="Component marks will appear here after your teacher enters them." illustration={<img src={emptyResults} alt="" width={600} height={450} loading="lazy" style={{ height: 110, width: "auto", maxWidth: "100%", objectFit: "contain" }} />} />
      ) : (
        subjects.map((s) => (
          <section key={s.subject_id} className="bg-white border rounded-2xl p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="font-semibold text-gray-900">{s.subject_name}</h3>
                {wingLabel(s.wing) && <p className="text-[11px] text-gray-400">{wingLabel(s.wing)} scheme</p>}
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="font-bold text-gray-900">{s.pct}%</span>
                <span className={`font-bold px-2 py-0.5 rounded-full border ${gradeCls(s.grade)}`}>{s.grade}</span>
              </div>
            </div>
            {s.components.length > 0 && s.components.every((c) => c.obtained === null) ? (
              <p className="flex items-center gap-1.5 text-[11px] font-semibold mb-3" style={{ color: "var(--muted)" }}>
                <Icon name="security" size={13} /> Not published yet — marks appear here once your teacher publishes this subject.
              </p>
            ) : (
              <div className="mb-3"><ProgressBar value={s.pct} /></div>
            )}
            {s.components.length === 0 ? (
              <p className="text-[11px] text-gray-400">No components set up for this subject yet.</p>
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-gray-400 border-b">
                    <th className="pb-2">Component</th>
                    <th className="pb-2">Type</th>
                    <th className="pb-2">Weight</th>
                    <th className="pb-2 text-right">Marks</th>
                  </tr>
                </thead>
                <tbody>
                  {s.components.map((c) => (
                    <tr key={c.component_id} className="border-b last:border-0 hover:bg-gray-50/50">
                      <td className="py-2 font-medium text-gray-900">{c.component_name}</td>
                      <td className="py-2 text-gray-500">{c.component_type}</td>
                      <td className="py-2 text-gray-500">{c.weight_pct}%</td>
                      <td className="py-2 text-right font-semibold text-gray-900">
                        {c.obtained === null ? <span className="text-gray-300 font-normal">—</span> : <>{c.obtained} / {c.max_marks}</>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        ))))}
      {toast.node}
    </div>
  );
}
