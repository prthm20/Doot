// Shown while any server page is loading.
export default function Loading() {
  return (
    <div className="animate-pulse space-y-4" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-56 rounded bg-paper-2" />
      <div className="h-4 w-96 max-w-full rounded bg-paper-2" />
      <div className="space-y-3 pt-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card h-24" />
        ))}
      </div>
    </div>
  );
}
