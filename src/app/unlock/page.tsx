export const metadata = { title: "Unlock" };

export default async function UnlockPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <div className="mx-auto mt-16 max-w-sm">
      <h1 className="mb-2 text-3xl">Sealed.</h1>
      <p className="mb-6 text-sm text-ink-2">This Doot is private. Enter the passcode to continue.</p>
      <form action="/api/unlock" method="post" className="space-y-3">
        <input name="passcode" type="password" className="input" placeholder="Passcode" autoFocus required />
        {error && <p className="text-sm text-accent">That passcode didn&apos;t match.</p>}
        <button className="btn-primary w-full justify-center">Open</button>
      </form>
    </div>
  );
}
