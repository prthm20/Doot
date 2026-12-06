import { NextResponse, type NextRequest } from "next/server";

// Optional passcode gate for a public deployment. Doot is single-user and
// spends real money on AI calls, so a public URL shouldn't be open to anyone.
// If APP_PASSCODE is empty, the gate is off.
export function middleware(req: NextRequest) {
  const passcode = process.env.APP_PASSCODE;
  if (!passcode) return NextResponse.next();

  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/unlock") || pathname.startsWith("/api/unlock")) return NextResponse.next();

  if (req.cookies.get("doot_pass")?.value === passcode) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Locked. Enter the passcode first." }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/unlock";
  return NextResponse.redirect(url);
}

export const config = {
  // Skip Next internals and static files.
  matcher: ["/((?!_next/static|_next/image|icon.svg|favicon.ico).*)"],
};
