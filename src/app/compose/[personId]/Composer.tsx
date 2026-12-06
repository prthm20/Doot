"use client";

import type { Confidence, OutreachStatus } from "@prisma/client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { saveDraft, setStatus } from "@/app/actions";
import { postJson } from "@/lib/client";
import { wordCount } from "@/lib/outreach";
import { TONES, type Tone } from "@/lib/schemas";

type Initial = { subject: string; body: string; tone: Tone; status: OutreachStatus } | null;
type Founder = {
  name: string;
  email: string | null;
  confidence: Confidence | null;
  realSendEnabled: boolean;
  alreadySent: boolean;
};

export function Composer({
  personId,
  reason,
  founder,
  initial,
}: {
  personId: string;
  reason: string | null;
  founder: Founder;
  initial: Initial;
}) {
  const router = useRouter();
  const [tone, setTone] = useState<Tone>(initial?.tone ?? "direct");
  const [subject, setSubject] = useState(initial?.subject ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [status, setLocalStatus] = useState<OutreachStatus | null>(initial?.status ?? null);
  const [busy, setBusy] = useState<null | "draft" | "save" | "send" | "real" | "mark">(null);
  const [alreadySent, setAlreadySent] = useState(founder.alreadySent);
  const [dirty, setDirty] = useState(false);

  const words = wordCount(body);
  const subjectWords = wordCount(subject);
  const hasDraft = subject.trim() && body.trim();

  // Why the "Send to founder" button is disabled (null = it can be used).
  const realBlock = !founder.realSendEnabled
    ? "Real sending is off. Set ALLOW_REAL_SEND=true in .env and restart the server."
    : !founder.email
      ? "No email address found for this founder."
      : founder.confidence === "guess"
        ? `${founder.email} is only a guess, so Doot won't send to it.`
        : alreadySent
          ? `Already sent to ${founder.name}.`
          : null;

  async function generate() {
    if (dirty && !confirm("Replace your edits with a new draft?")) return;
    setBusy("draft");
    try {
      const d = await postJson<{ subject: string; body: string }>("/api/draft", { personId, tone });
      setSubject(d.subject);
      setBody(d.body);
      setDirty(false);
      if (!status) setLocalStatus("drafted");
      toast.success("Draft ready. Edit anything you like.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const save = useCallback(async () => {
    if (!hasDraft) return;
    setBusy("save");
    try {
      await saveDraft({ personId, subject, body, tone });
      setDirty(false);
      if (!status) setLocalStatus("drafted");
      toast.success("Draft saved.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }, [hasDraft, personId, subject, body, tone, status]);

  async function sendTest() {
    setBusy("send");
    try {
      await saveDraft({ personId, subject, body, tone });
      setDirty(false);
      const { to } = await postJson<{ to: string }>("/api/send", { personId, subject, body });
      toast.success(`Test email sent to ${to}.`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function sendReal() {
    if (realBlock || !founder.email) return;
    const ok = confirm(
      `Send this email to ${founder.name} for real?

To: ${founder.email} (${founder.confidence})
Subject: ${subject}

This goes to the founder's inbox and can't be undone.`,
    );
    if (!ok) return;
    setBusy("real");
    try {
      const r = await postJson<{ to: string; sentToday: number; cap: number }>("/api/send-real", {
        personId,
        subject,
        body,
        tone,
        confirmTo: founder.email,
      });
      setDirty(false);
      setLocalStatus("sent");
      setAlreadySent(true);
      toast.success(`Sent to ${r.to}. ${r.sentToday}/${r.cap} today. Follow-up reminder set for 5 days from now.`);
      router.refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function markSent() {
    setBusy("mark");
    try {
      await saveDraft({ personId, subject, body, tone });
      await setStatus(personId, "sent");
      setLocalStatus("sent");
      toast.success("Marked as sent. Follow-up reminder set for 5 days from now.");
      router.refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  // Keyboard: Ctrl/Cmd+S saves.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      if (e.key === "s") {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save]);

  return (
    <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
      <section className="card p-5">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-md border border-line p-0.5 text-sm" role="radiogroup" aria-label="Tone">
            {TONES.map((t) => (
              <button
                key={t}
                role="radio"
                aria-checked={tone === t}
                onClick={() => setTone(t)}
                className={`rounded px-3 py-1 capitalize ${tone === t ? "bg-ink text-paper" : "text-ink-2"}`}
              >
                {t}
              </button>
            ))}
          </div>
          <button
            className="btn-primary"
            onClick={generate}
            disabled={busy !== null}
          >
            {busy === "draft" ? "Writing…" : hasDraft ? "Regenerate" : "Generate draft"}
          </button>
          {status && <span className="chip ml-auto">status: {status.replace("_", " ")}</span>}
        </div>

        <label className="label" htmlFor="subject">
          Subject <span className={subjectWords > 7 ? "text-accent" : ""}>· {subjectWords} words</span>
        </label>
        <input
          id="subject"
          className="input mb-4"
          value={subject}
          onChange={(e) => {
            setSubject(e.target.value);
            setDirty(true);
          }}
          placeholder={busy === "draft" ? "…" : "Subject"}
        />

        <label className="label" htmlFor="body">
          Body{" "}
          <span className={words > 120 ? "font-medium text-accent" : ""}>
            · {words}/120 words{words > 120 ? " — too long" : ""}
          </span>
        </label>
        <textarea
          id="body"
          className={`input min-h-72 leading-relaxed ${busy === "draft" ? "animate-pulse" : ""}`}
          value={body}
          onChange={(e) => {
            setBody(e.target.value);
            setDirty(true);
          }}
          placeholder={busy === "draft" ? "Writing a draft…" : "Generate a draft, or write your own."}
        />

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button className="btn" onClick={save} disabled={!hasDraft || busy !== null}>
            {busy === "save" ? "Saving…" : "Save"} <kbd className="font-mono text-[10px] text-ink-3">Ctrl S</kbd>
          </button>
          <button className="btn-primary" onClick={sendTest} disabled={!hasDraft || busy !== null}>
            {busy === "send" ? "Sending…" : "Send test to me"}
          </button>
          <button className="btn" onClick={markSent} disabled={!hasDraft || busy !== null || status === "sent"}>
            {status === "sent" ? "Marked as sent ✓" : busy === "mark" ? "Saving…" : "Mark as sent"}
          </button>
          <button
            className="btn-primary ml-auto"
            onClick={sendReal}
            disabled={!hasDraft || busy !== null || realBlock !== null}
            title={realBlock ?? `Email ${founder.email}`}
          >
            {alreadySent ? "Sent ✓" : busy === "real" ? "Sending…" : `Send to ${founder.name.split(" ")[0]}`}
          </button>
        </div>
        <p className="mt-2 text-xs text-ink-3">
          {realBlock && !alreadySent ? (
            <>{realBlock} </>
          ) : !alreadySent ? (
            <>
              “Send to {founder.name.split(" ")[0]}” emails <span className="font-mono">{founder.email}</span> after you
              confirm.{" "}
            </>
          ) : null}
          “Send test to me” always goes to your own inbox. “Mark as sent” is for emails you sent yourself from Gmail.
        </p>
      </section>

      <aside className="space-y-4">
        <section className="card p-5">
          <p className="label">Why this founder</p>
          <p className="text-sm leading-relaxed">{reason ?? "Not ranked yet — the draft will find the best overlap itself."}</p>
        </section>
        <section className="card p-5 text-sm">
          <p className="label">Checklist</p>
          <ul className="space-y-1.5 text-ink-2">
            <li>☐ Opens with something specific about their company</li>
            <li>☐ One concrete thing you built, relevant to them</li>
            <li>☐ One small ask (15 min / do you take interns?)</li>
            <li className={words > 120 ? "text-accent" : ""}>{words <= 120 ? "☑" : "☐"} Under 120 words</li>
            <li>☐ Every fact is true — check it against the sources</li>
          </ul>
        </section>
      </aside>
    </div>
  );
}
