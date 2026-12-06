import { NextResponse } from "next/server";
import { AiError } from "./ai";

/** Converts any thrown error into a JSON error response the UI can toast. */
export function errorResponse(err: unknown) {
  if (err instanceof AiError) return NextResponse.json({ error: err.message }, { status: err.status });
  console.error(err);
  const message = err instanceof Error ? err.message : "Something went wrong.";
  return NextResponse.json({ error: message }, { status: 500 });
}
