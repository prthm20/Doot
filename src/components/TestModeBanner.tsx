// Always visible: tells you whether "Send to founder" can email real founders.
import { realSendEnabled } from "@/lib/mailer";

export function TestModeBanner() {
  const live = realSendEnabled();
  return (
    <div className="bg-ink text-center text-xs text-paper">
      <div className="mx-auto max-w-6xl px-6 py-1.5">
        <span className="mr-2 inline-block h-1.5 w-1.5 -translate-y-px rounded-full bg-accent" />
        {live
          ? "Live sending is on: “Send to founder” emails the founder after you confirm. Test sends still go to you."
          : "Test mode: every email goes to you, never to the founder."}
      </div>
    </div>
  );
}
