export function PageLoader({ label = "Memuat…" }: { label?: string }) {
  return (
    <main
      aria-label={label}
      aria-live="polite"
      className="community-theme min-h-[55vh] bg-[#f7f5f0] px-3 py-3 text-[#1f2a23] dark:bg-background dark:text-foreground sm:px-6 sm:py-5"
      role="status"
    >
      <div className="mx-auto max-w-5xl space-y-4">
        <div className="flex items-center justify-between rounded-2xl border border-[#eee7db] bg-white px-3 py-2.5 dark:border-border dark:bg-card">
          <div className="h-9 w-40 animate-pulse rounded-lg bg-muted" />
          <div className="size-9 animate-pulse rounded-xl bg-muted" />
        </div>
        <div className="space-y-2 px-1">
          <p className="text-[10px] font-semibold text-muted-foreground">{label}</p>
          <div className="h-6 w-2/3 animate-pulse rounded-lg bg-muted sm:w-1/3" />
          <div className="h-3 w-4/5 animate-pulse rounded bg-muted/70 sm:w-1/2" />
        </div>
        <div className="rounded-2xl bg-[#20452f] p-4">
          <div className="h-3 w-28 animate-pulse rounded bg-white/25" />
          <div className="mt-3 h-8 w-2/3 animate-pulse rounded-lg bg-white/25" />
          <div className="mt-3 h-3 w-full animate-pulse rounded bg-white/15" />
          <div className="mt-2 h-3 w-4/5 animate-pulse rounded bg-white/15" />
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div
              className={`h-20 animate-pulse rounded-2xl border border-[#eee7db] bg-white dark:border-border dark:bg-card ${item === 2 ? "hidden sm:block" : ""}`}
              key={item}
            />
          ))}
        </div>
        <div className="space-y-2.5">
          {[0, 1, 2].map((item) => (
            <div className="h-[4.5rem] animate-pulse rounded-xl border border-[#eee7db] bg-white dark:border-border dark:bg-card" key={item} />
          ))}
        </div>
      </div>
    </main>
  );
}

export function InlineLoader({ label = "Memuat…" }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-8">
      <div aria-hidden="true" className="uiverse-baboon-loader shrink-0" />
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}
