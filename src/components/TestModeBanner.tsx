// Always visible: Doot never emails real founders. Every send goes to TEST_RECIPIENT.
export function TestModeBanner() {
  return (
    <div className="bg-ink text-center text-xs text-paper">
      <div className="mx-auto max-w-6xl px-6 py-1.5">
        <span className="mr-2 inline-block h-1.5 w-1.5 -translate-y-px rounded-full bg-accent" />
        Test mode: every email goes to you, never to the founder.
      </div>
    </div>
  );
}
