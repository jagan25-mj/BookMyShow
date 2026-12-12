import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth/server";

const guard = auth.middleware({ loginUrl: "/sign-in" });

/**
 * Signed-in areas. Pages and actions check the session again themselves; this only sends
 * signed-out visitors to sign in first, remembering where they were going.
 */
export default async function proxy(request: NextRequest) {
  const res = await guard(request);
  const location = res.headers.get("location");
  if (location && new URL(location, request.url).pathname === "/sign-in") {
    const to = new URL("/sign-in", request.url);
    to.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(to);
  }
  return res;
}

export const config = {
  matcher: ["/book/:path*", "/bookings/:path*", "/profile/:path*", "/organizer/:path*", "/admin/:path*"],
};
