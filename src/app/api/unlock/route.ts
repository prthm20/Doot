import { NextResponse } from "next/server";

// Sets the passcode cookie checked by src/middleware.ts.
export async function POST(req: Request) {
  const form = await req.formData();
  const given = String(form.get("passcode") ?? "");
  const url = new URL("/", req.url);

  if (!process.env.APP_PASSCODE || given !== process.env.APP_PASSCODE) {
    url.pathname = "/unlock";
    url.searchParams.set("error", "1");
    return NextResponse.redirect(url, 303);
  }

  const res = NextResponse.redirect(url, 303);
  res.cookies.set("doot_pass", given, { httpOnly: true, sameSite: "lax", secure: true, maxAge: 60 * 60 * 24 * 30 });
  return res;
}
