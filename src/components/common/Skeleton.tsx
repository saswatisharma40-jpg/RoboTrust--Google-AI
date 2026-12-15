export function TableSkeleton({ rows = 5, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div className="w-full overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div key={rIdx} className="grid gap-4 px-4 py-3.5" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
            {Array.from({ length: columns }).map((__, cIdx) => (
              <div
                key={cIdx}
                className="h-4 rounded bg-slate-200/80 dark:bg-slate-800 animate-pulse"
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CardSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <div className="h-3.5 w-24 rounded bg-slate-200/80 dark:bg-slate-800 animate-pulse" />
          <div className="h-7 w-16 rounded bg-slate-200/80 dark:bg-slate-800 animate-pulse" />
          <div className="h-3 w-32 rounded bg-slate-200/80 dark:bg-slate-800 animate-pulse" />
        </div>
      ))}
    </div>
  );
}
