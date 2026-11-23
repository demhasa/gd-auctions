import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic redirect for signed-out visitors of private areas (cookie presence only).
 * This is NOT the security boundary: every page, server action and route handler verifies
 * the session, role and ownership on the server again.
 */
const PRIVATE = ["/seller", "/buyer", "/admin", "/messages", "/notifications", "/settings", "/company", "/verification", "/account", "/saved-searches"];

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (PRIVATE.some((p) => pathname === p || pathname.startsWith(`${p}/`)) && !req.cookies.has("gda_session")) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|images|brand|icons|sw.js|manifest.webmanifest|favicon.ico).*)"],
};
