interface StatusBadgeProps {
  online: boolean | null;
  checking: boolean;
  onRefresh: () => void;
}

export function StatusBadge({
  online,
  checking,
  onRefresh,
}: StatusBadgeProps) {
  const pillStyle = checking
    ? "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
    : online
      ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
      : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300";

  const dotStyle = checking
    ? "bg-slate-400"
    : online
      ? "bg-emerald-500"
      : "bg-amber-500";

  return (
    <button
      type="button"
      onClick={onRefresh}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition hover:opacity-85 ${pillStyle}`}
      title="Refresh API status"
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotStyle}`} />
      <span>{checking ? "Checking" : online ? "Online" : "Mock / Offline"}</span>
    </button>
  );
}
