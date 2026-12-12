const styles: Record<string, string> = {
  queued: "bg-gray-200 text-gray-700",
  processing: "bg-blue-600 text-white animate-pulse",
  done: "bg-green-600 text-white",
  flagged: "bg-amber-500 text-white",
};

export function StatusBadge({ status }: { status: string }) {
  const key = status.toLowerCase();
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${styles[key] ?? styles.queued}`}>
      {status}
    </span>
  );
}
