export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-16" role="status" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="h-10 w-2/3 max-w-md animate-pulse rounded-xl bg-line/70" />
      <div className="mt-4 h-5 w-1/2 max-w-sm animate-pulse rounded-lg bg-line/60" />
      <div className="mt-10 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="aspect-[2/3] animate-pulse rounded-2xl bg-line/60" />
        ))}
      </div>
    </div>
  );
}
