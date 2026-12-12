import { NextResponse } from "next/server";
import { cities } from "@/lib/queries";

/** Remembers the visitor's city and goes back to where they were. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const back = new URL(req.url).searchParams.get("back") || "/";
  const to = new URL(back.startsWith("/") && !back.startsWith("//") ? back : "/", req.url);
  const res = NextResponse.redirect(to);
  if ((await cities()).some((c) => c.slug === slug)) res.cookies.set("city", slug, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  return res;
}
