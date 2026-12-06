// The visitor's anonymous session id. Middleware guarantees the cookie exists on
// every request, so a missing cookie means something bypassed middleware.
import { cookies } from "next/headers";
import { SESSION_COOKIE } from "./session-cookie";

export async function getSessionId() {
  const sid = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!sid) throw new Error("No session cookie. Reload the page and try again.");
  return sid;
}
