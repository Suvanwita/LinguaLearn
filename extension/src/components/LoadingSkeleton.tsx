interface LoadingSkeletonProps {
  cards?: number;
}

export function LoadingSkeleton({ cards = 2 }: LoadingSkeletonProps) {
  return (
    <div className="space-y-3" role="status" aria-label="Loading lesson content">
      {Array.from({ length: cards }).map((_, index) => (
        <div
          key={index}
          className="animate-pulse rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between">
            <div className="h-3.5 w-32 rounded-full bg-slate-200 dark:bg-slate-700" />
            <div className="h-5 w-16 rounded-full bg-indigo-100 dark:bg-indigo-950" />
          </div>
          <div className="mt-3 space-y-2">
            <div className="h-3 w-full rounded-full bg-slate-200 dark:bg-slate-700" />
            <div className="h-3 w-11/12 rounded-full bg-slate-200 dark:bg-slate-700" />
            <div className="h-3 w-4/5 rounded-full bg-slate-100 dark:bg-slate-800" />
          </div>
        </div>
      ))}
    </div>
  );
}
