"use client";

// Friendly error boundary — most often a missing DATABASE_URL or an unseeded database.
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="card mx-auto mt-10 max-w-lg p-8 text-center">
      <h1 className="mb-2 text-2xl">The messenger tripped.</h1>
      <p className="mb-4 text-sm text-ink-2">
        {error.message || "Something went wrong."} If this is a fresh setup, check DATABASE_URL and run{" "}
        <span className="font-mono">npx prisma db push</span> and <span className="font-mono">npx prisma db seed</span>.
      </p>
      <button className="btn-primary" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
