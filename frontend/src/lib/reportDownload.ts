import { API_BASE } from "./api";

/** Download the P3 progress-report PDF for a student (creates an issued document server-side). */
export async function downloadProgressReport(token: string, studentId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/reports/student/${studentId}/progress.pdf`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    let detail = `Download failed (${res.status})`;
    try {
      const j = await res.json();
      if (j?.detail) detail = String(j.detail);
    } catch { /* non-JSON error body */ }
    throw new Error(detail);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `progress-report-${studentId}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
