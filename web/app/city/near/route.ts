import { NextResponse } from "next/server";
import { nearestCity } from "@/lib/catalog/cities";
import { syncCatalog } from "@/lib/live/catalog";

/** Picks the city nearest the visitor's position (from their browser), remembers it and goes back. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const lat = Number(q.get("lat"));
  const lon = Number(q.get("lon"));
  const back = q.get("back") || "/";
  const to = new URL(back.startsWith("/") && !back.startsWith("//") ? back : "/", req.url);
  const res = NextResponse.redirect(to);
  if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
    await syncCatalog();
    const { city, km } = nearestCity(lat, lon);
    res.cookies.set("city", city.slug, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    res.cookies.set("city_km", String(Math.round(km)), { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  }
  return res;
}
