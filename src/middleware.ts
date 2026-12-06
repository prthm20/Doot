import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/session-cookie";

// 1. Optional passcode gate (APP_PASSCODE; off when empty).
// 2. Anonymous session: every visitor gets a random "doot_sid" cookie, and their
//    profile, matches and drafts are stored under it.
export function middleware(req: NextRequest) {
  const locked = passcodeGate(req);
  if (locked) return locked;

  if (req.cookies.get(SESSION_COOKIE)?.value) return NextResponse.next();

  // First visit: create the session and make it visible to this same request too,
  // so server components and route handlers can read it immediately.
  const sid = crypto.randomUUID();
  req.cookies.set(SESSION_COOKIE, sid);
  const res = NextResponse.next({ request: { headers: req.headers } });
  res.cookies.set(SESSION_COOKIE, sid, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return res;
}

function passcodeGate(req: NextRequest) {
  const passcode = process.env.APP_PASSCODE;
  if (!passcode) return null;

  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/unlock") || pathname.startsWith("/api/unlock")) return null;
  if (req.cookies.get("doot_pass")?.value === passcode) return null;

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
