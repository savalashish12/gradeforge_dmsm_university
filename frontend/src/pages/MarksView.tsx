import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";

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
  components: CompRow[];
  pct: number;
  grade: string;
};

function gradeCls(g: string) {
  if (g === "F") return "bg-red-100 text-red-700 border-red-200";
  if (g === "O" || g === "A+") return "bg-green-100 text-green-700 border-green-200";
  return "bg-blue-100 text-blue-700 border-blue-200";
}

export default function MarksView({ token }: { token: string }) {
  const mine = useQuery({
    queryKey: ["/marks/mine", token],
    queryFn: () => api("/marks/mine", token ?? ""),
    enabled: !!token,
  });

  const subjects: SubjectView[] = mine.data?.subjects ?? [];
  const overall: number = mine.data?.overall_pct ?? 0;
  const overallGrade: string = mine.data?.overall_grade ?? "—";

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
          <div className="text-[11px] text-gray-400">Overall</div>
          <div className="text-2xl font-bold text-gray-900">{overall}%</div>
          <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${gradeCls(overallGrade)}`}>
            {overallGrade}
          </span>
        </div>
      </section>

      {subjects.length === 0 ? (
        <p className="text-gray-500 text-xs">No marks published yet — check back after your teacher enters them.</p>
      ) : (
        subjects.map((s) => (
          <section key={s.subject_id} className="bg-white border rounded-2xl p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-gray-900">{s.subject_name}</h3>
              <div className="flex items-center gap-2 text-xs">
                <span className="font-bold text-gray-900">{s.pct}%</span>
                <span className={`font-bold px-2 py-0.5 rounded-full border ${gradeCls(s.grade)}`}>{s.grade}</span>
              </div>
            </div>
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
        ))
      )}
    </div>
  );
}
