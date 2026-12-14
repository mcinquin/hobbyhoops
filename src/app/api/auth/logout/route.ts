import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/auth-secret";
import { sessionCookieOptions, verifySessionToken } from "@/lib/auth-session";
import { deleteStoredSession } from "@/lib/session-store";
import { rejectCrossSiteMutation } from "@/lib/request-guard";
import { auditLog } from "@/lib/audit-log";
import { getClientIp } from "@/lib/rate-limit";

/**
 * Logout: revokes the stored session and clears the cookie. POST only, behind the
 * cross-site guard: the lax session cookie would make a GET logout triggerable from
 * any site.
 */
export async function POST(request: NextRequest) {
  const crossSite = rejectCrossSiteMutation(request, {
    requireFetchMetadata: true,
  });
  if (crossSite) return crossSite;

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);
  if (session) {
    await deleteStoredSession(session.sid);
    auditLog("auth.logout", { user: session.username, ip: getClientIp(request) });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    ...sessionCookieOptions(0, request),
    maxAge: 0,
  });
  return res;
}
