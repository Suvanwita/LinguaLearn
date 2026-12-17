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
    ? "border-slate-200 bg-white text-slate-600"
    : online
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : "border-amber-200 bg-amber-50 text-amber-700";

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
      title="Refresh backend status"
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotStyle}`} />
      {checking ? "Checking" : online ? "API Online" : "API Offline"}
    </button>
  );
}
