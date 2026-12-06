"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { TagInput } from "@/components/TagInput";
import { postJson } from "@/lib/client";
import type { ProfileData } from "@/lib/schemas";
import { saveProfile } from "./actions";

const EMPTY: ProfileData = {
  summary: "",
  location: "",
  education: [],
  companies: [],
  skills: [],
  interests: [],
  targetRoles: [],
};

export function ProfileEditor({ initial, initialRaw }: { initial: ProfileData | null; initialRaw: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"pdf" | "text">("pdf");
  const [file, setFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState(initialRaw);
  const [profile, setProfile] = useState<ProfileData>(initial ?? EMPTY);
  const [extracting, setExtracting] = useState(false);
  const [saving, startSave] = useTransition();
  const hasData = profile.skills.length > 0 || profile.summary.length > 0;

  async function extract() {
    const form = new FormData();
    if (mode === "pdf") {
      if (!file) return toast.error("Choose a PDF first.");
      form.append("file", file);
    } else {
      form.append("text", rawText);
    }
    setExtracting(true);
    try {
      const res = await postJson<{ rawText: string; profile: ProfileData }>("/api/profile/extract", form);
      setRawText(res.rawText);
      setProfile(res.profile);
      toast.success("Extracted. Review the fields, then save.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setExtracting(false);
    }
  }

  function save() {
    startSave(async () => {
      try {
        await saveProfile({ ...profile, rawText });
        toast.success("Profile saved.");
        router.refresh();
      } catch (e) {
        toast.error((e as Error).message);
      }
    });
  }

  const set = <K extends keyof ProfileData>(key: K, value: ProfileData[K]) => setProfile((p) => ({ ...p, [key]: value }));

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_1.4fr]">
      {/* Left: source */}
      <section className="card h-fit p-5">
        <h2 className="mb-1 text-xl">1 · Your background</h2>
        <p className="mb-4 text-sm text-ink-2">Upload your CV as a PDF or paste text. Doot extracts the facts; you edit them.</p>
        <div className="mb-4 inline-flex rounded-md border border-line p-0.5 text-sm" role="tablist">
          {(["pdf", "text"] as const).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={`rounded px-3 py-1 ${mode === m ? "bg-ink text-paper" : "text-ink-2"}`}
            >
              {m === "pdf" ? "Upload PDF" : "Paste text"}
            </button>
          ))}
        </div>

        {mode === "pdf" ? (
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-line bg-white px-4 py-8 text-center text-sm text-ink-2 hover:border-accent">
            <input type="file" accept="application/pdf" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            {file ? <span className="font-mono text-ink">{file.name}</span> : "Click to choose a PDF (max 5 MB)"}
          </label>
        ) : (
          <textarea
            className="input min-h-64 font-mono text-xs"
            placeholder="Paste your CV, LinkedIn About, or a few paragraphs about what you've built…"
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
          />
        )}

        <button className="btn-primary mt-4" onClick={extract} disabled={extracting}>
          {extracting ? "Reading your background…" : "Extract with AI"}
        </button>
        <p className="mt-2 text-xs text-ink-3">PDF text is extracted on the server; only text is sent to the model.</p>
      </section>

      {/* Right: editable fields */}
      <section className="card p-5">
        <h2 className="mb-4 text-xl">2 · Review &amp; edit</h2>
        {!hasData && !extracting && (
          <p className="mb-4 rounded-md bg-paper-2 p-3 text-sm text-ink-2">
            Nothing here yet. Extract from your CV, or fill the fields by hand.
          </p>
        )}
        <div className="space-y-4">
          <div>
            <label className="label">Summary</label>
            <textarea className="input min-h-20" value={profile.summary} onChange={(e) => set("summary", e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Location</label>
              <input className="input" value={profile.location} onChange={(e) => set("location", e.target.value)} />
            </div>
            <div>
              <label className="label">Target roles</label>
              <TagInput value={profile.targetRoles} onChange={(v) => set("targetRoles", v)} placeholder="full-stack intern…" />
            </div>
          </div>
          <div>
            <label className="label">Skills</label>
            <TagInput value={profile.skills} onChange={(v) => set("skills", v)} placeholder="TypeScript, React, Postgres…" />
          </div>
          <div>
            <label className="label">Interests</label>
            <TagInput value={profile.interests} onChange={(v) => set("interests", v)} placeholder="fintech, developer tools…" />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="label mb-0">Education</label>
              <button
                className="text-xs text-accent"
                onClick={() => set("education", [...profile.education, { institution: "", degree: "", field: "", year: "" }])}
              >
                + Add
              </button>
            </div>
            <div className="space-y-2">
              {profile.education.map((e, i) => (
                <div key={i} className="grid grid-cols-[2fr_1fr_1.5fr_1fr_auto] gap-2">
                  {(["institution", "degree", "field", "year"] as const).map((k) => (
                    <input
                      key={k}
                      className="input"
                      placeholder={k}
                      value={e[k]}
                      onChange={(ev) =>
                        set("education", profile.education.map((x, j) => (j === i ? { ...x, [k]: ev.target.value } : x)))
                      }
                    />
                  ))}
                  <button
                    aria-label="Remove education"
                    className="text-ink-3 hover:text-accent"
                    onClick={() => set("education", profile.education.filter((_, j) => j !== i))}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="label mb-0">Experience &amp; projects</label>
              <button
                className="text-xs text-accent"
                onClick={() => set("companies", [...profile.companies, { name: "", role: "", period: "", highlights: [] }])}
              >
                + Add
              </button>
            </div>
            <div className="space-y-3">
              {profile.companies.map((c, i) => {
                const update = (patch: Partial<typeof c>) =>
                  set("companies", profile.companies.map((x, j) => (j === i ? { ...x, ...patch } : x)));
                return (
                  <div key={i} className="rounded-md border border-line bg-white p-3">
                    <div className="mb-2 grid grid-cols-[1.5fr_1.5fr_1fr_auto] gap-2">
                      <input className="input" placeholder="Company / project" value={c.name} onChange={(e) => update({ name: e.target.value })} />
                      <input className="input" placeholder="Role" value={c.role} onChange={(e) => update({ role: e.target.value })} />
                      <input className="input" placeholder="Period" value={c.period} onChange={(e) => update({ period: e.target.value })} />
                      <button
                        aria-label="Remove experience"
                        className="text-ink-3 hover:text-accent"
                        onClick={() => set("companies", profile.companies.filter((_, j) => j !== i))}
                      >
                        ×
                      </button>
                    </div>
                    <textarea
                      className="input min-h-16 text-xs"
                      placeholder="Highlights — one per line"
                      value={c.highlights.join("\n")}
                      onChange={(e) => update({ highlights: e.target.value.split("\n") })}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center gap-3">
          <button className="btn-primary" onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save profile"}
          </button>
          <span className="text-xs text-ink-3">After saving, go to Matches and refresh.</span>
        </div>
      </section>
    </div>
  );
}
