import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { LogoLockup } from "../components/Logo";

function prettyDocType(t?: string | null): string {
  if (!t) return "Document";
  return t.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function DocVerifyPage({ code, onHome }: { code: string; onHome: () => void }) {
  const q = useQuery({
    queryKey: [`/public/verify/${code}`],
    queryFn: () => api(`/public/verify/${code}`),
    enabled: !!code,
    retry: false,
  });
  const d: any = q.data;
  const status: string = d?.status ?? (q.isError ? "not_found" : "loading");
  const valid = status === "valid";

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-10" style={{ background: "#faf8ff" }}>
      <button onClick={onHome} aria-label="Back to home" className="mb-6">
        <LogoLockup size={32} />
      </button>
      <div
        className={`w-full max-w-md bg-white border-2 rounded-2xl p-6 shadow-xs text-center ${
          status === "loading" ? "border-gray-200" : valid ? "border-green-400" : "border-red-400"
        }`}
      >
        {status === "loading" ? (
          <p className="text-sm text-gray-500 py-6">Checking document…</p>
        ) : (
          <>
            <div
              className={`mx-auto w-14 h-14 rounded-full flex items-center justify-center text-2xl font-bold ${
                valid ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
              }`}
            >
              {valid ? "✓" : "✕"}
            </div>
            <h1 className={`text-lg font-bold mt-3 ${valid ? "text-green-800" : "text-red-700"}`}>
              {valid
                ? "Document is valid"
                : status === "revoked"
                  ? "Document revoked"
                  : status === "expired"
                    ? "Document expired"
                    : "Document not found"}
            </h1>
            <p className="text-xs text-gray-500 mt-1">
              {valid
                ? "This document was issued by DMSM University and has not been revoked."
                : "This code does not match a currently valid issued document."}
            </p>
            <div className="text-left text-xs space-y-2 mt-5 bg-gray-50 rounded-xl p-4">
              <div className="flex justify-between"><span className="text-gray-400">Document</span><span className="font-semibold text-gray-800">{prettyDocType(d?.doc_type)}</span></div>
              <div className="flex justify-between"><span className="text-gray-400">Code</span><span className="font-mono font-semibold text-gray-800">{code}</span></div>
              {d?.issued_at && (
                <div className="flex justify-between"><span className="text-gray-400">Issued</span><span className="font-semibold text-gray-800">{String(d.issued_at).slice(0, 10)}</span></div>
              )}
              {d?.programme && (
                <div className="flex justify-between"><span className="text-gray-400">Programme</span><span className="font-semibold text-gray-800">{d.programme}</span></div>
              )}
              {d?.student_name_masked && (
                <div className="flex justify-between"><span className="text-gray-400">Student</span><span className="font-semibold text-gray-800">{d.student_name_masked}</span></div>
              )}
            </div>
          </>
        )}
        <button onClick={onHome} className="mt-5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold">
          Back to home
        </button>
      </div>
    </div>
  );
}
