import { eventById } from "@/lib/queries";
import { SITE } from "@/lib/site";

/** The event as an .ics file, for "Add to calendar". */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const e = await eventById((await params).id);
  if (!e || e.status === "draft") return new Response("Not found", { status: 404 });
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const start = new Date(e.starts_at);
  const end = new Date(start.getTime() + e.duration_min * 60_000);
  const esc = (s: string) => s.replace(/[\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");
  const url = e.movie_slug ? `${SITE.url}/movies/${e.movie_slug}` : `${SITE.url}/events/${e.slug}`;
  const where = [e.venue_name, e.address, e.city].filter(Boolean).join(", ");
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:-//${esc(SITE.name)}//Tickets//EN`, "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${e.id}@${new URL(SITE.url).host}`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(e.title)}`,
    `LOCATION:${esc(where)}`,
    `DESCRIPTION:${esc(`${e.tagline ? `${e.tagline}\n` : ""}Tickets: ${url}`)}`,
    `URL:${url}`,
    "BEGIN:VALARM", "TRIGGER:-PT2H", "ACTION:DISPLAY", `DESCRIPTION:${esc(e.title)} starts in 2 hours`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
  return new Response(ics, {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": `attachment; filename="${e.slug}.ics"`,
      "cache-control": "public, max-age=300",
    },
  });
}
