// POST /api/profile/extract — multipart form with either `file` (PDF) or `text`.
// Returns the extracted profile for the user to review. Nothing is saved here.
import { NextResponse } from "next/server";
import { extractText, getDocumentProxy } from "unpdf";
import { MODELS, structured } from "@/lib/ai";
import { errorResponse } from "@/lib/api";
import { EXTRACT_PROFILE } from "@/lib/prompts";
import { ProfileSchema } from "@/lib/schemas";

export const runtime = "nodejs";

const MAX_PDF_BYTES = 5 * 1024 * 1024;
const MAX_CHARS = 30_000; // a CV is ~3–8k chars; this guards against huge pastes

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    let rawText = String(form.get("text") ?? "");

    if (file instanceof File && file.size > 0) {
      if (file.type !== "application/pdf") return NextResponse.json({ error: "Please upload a PDF." }, { status: 400 });
      if (file.size > MAX_PDF_BYTES) return NextResponse.json({ error: "PDF is larger than 5 MB." }, { status: 400 });
      // Text is extracted on the server; the PDF itself is never sent to the model.
      const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
      const { text } = await extractText(pdf, { mergePages: true });
      rawText = text;
    }

    rawText = rawText.replace(/\s+\n/g, "\n").trim();
    if (rawText.length < 50) {
      return NextResponse.json(
        { error: "Couldn't find enough text. If your PDF is a scanned image, paste the text instead." },
        { status: 400 },
      );
    }
    if (rawText.length > MAX_CHARS) {
      return NextResponse.json({ error: "That's too long for a CV — trim it under 30,000 characters." }, { status: 400 });
    }

    const profile = await structured({
      purpose: "extract_profile",
      model: MODELS.fast,
      system: { instructions: EXTRACT_PROFILE },
      user: `CV / background:\n"""\n${rawText}\n"""`,
      toolName: "save_profile",
      toolDescription: "Save the structured profile extracted from the CV.",
      schema: ProfileSchema,
      maxTokens: 6000,
    });

    return NextResponse.json({ rawText, profile });
  } catch (err) {
    return errorResponse(err);
  }
}
