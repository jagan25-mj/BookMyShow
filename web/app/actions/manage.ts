"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { refundCancelledBooking } from "@/lib/checkout";
import { sendCancellation } from "@/lib/email";
import { redirect } from "next/navigation";
import { z } from "zod";
import { dbErrorCode, sql } from "@/lib/db";
import { organizersFor } from "@/lib/organizers";
import { forget } from "@/lib/memo";
import { hit } from "@/lib/rate-limit";
import { currentUser, type User } from "@/lib/session";
import { stadiumSeatMap } from "@/lib/live/catalog";

async function staff(...roles: User["role"][]): Promise<User> {
  const u = await currentUser();
  if (!u || !roles.includes(u.role)) throw new Error("FORBIDDEN");
  return u;
}

export type FormState = { error?: string; ok?: string } | undefined;

export async function saveProfile(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await currentUser();
  if (!user) return { error: "Please sign in." };
  const parsed = z
    .object({
      name: z.string().trim().min(1, "Enter your name.").max(80),
      phone: z.string().trim().regex(/^(\+?[0-9]{8,15})?$/, "Enter a phone number of 8 to 15 digits, or leave it empty."),
      city: z.string().trim().max(40),
    })
    .safeParse({ name: form.get("name"), phone: String(form.get("phone") ?? "").replace(/[\s-]/g, ""), city: form.get("city") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { name, phone, city } = parsed.data;
  await sql`update profiles set full_name = ${name}, phone = ${phone || null},
            city_slug = (select slug from cities where slug = ${city}), updated_at = now() where user_id = ${user.id}`;
  revalidatePath("/profile");
  return { ok: "Saved." };
}

export async function markNotificationsRead(): Promise<void> {
  const user = await currentUser();
  if (!user) return;
  await sql`update notifications set read_at = now() where user_id = ${user.id} and read_at is null`;
  revalidatePath("/profile");
}

const eventInput = z.object({
  organizerId: z.string().uuid(),
  // A seat map's id, or "venue:<id>" for a real stadium whose seat map is built on first use.
  stadiumId: z.string().regex(/^(venue:)?[0-9a-f-]{36}$/, "Pick a venue."),
  category: z.enum(["cricket", "football", "basketball", "motorsport", "concerts"]),
  title: z.string().trim().min(3, "Give the event a title.").max(160),
  tagline: z.string().trim().max(160),
  description: z.string().trim().max(4000),
  startsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Pick a start date and time."),
  duration: z.coerce.number().int().min(30).max(1440),
  maxPerOrder: z.coerce.number().int().min(1).max(10),
  prices: z.array(z.coerce.number().min(0).max(500000)).length(4),
  publish: z.boolean(),
});

/** Creates an event, its prices and one inventory row per seat of the venue. */
export async function createEvent(_prev: FormState, form: FormData): Promise<FormState> {
  let user: User;
  try {
    user = await staff("organizer", "admin");
  } catch {
    return { error: "Only organizers can create events." };
  }
  const parsed = eventInput.safeParse({
    organizerId: form.get("organizerId"),
    stadiumId: form.get("stadiumId"),
    category: form.get("category"),
    title: form.get("title"),
    tagline: form.get("tagline") ?? "",
    description: form.get("description") ?? "",
    startsAt: form.get("startsAt"),
    duration: form.get("duration"),
    maxPerOrder: form.get("maxPerOrder"),
    prices: ["A", "B", "C", "D"].map((c) => form.get(`price${c}`)),
    publish: form.get("publish") === "on",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  if (!(await organizersFor(user)).some((o) => o.id === d.organizerId)) return { error: "You can't create events for that organizer." };
  // The form's time is India time.
  const startsAt = new Date(`${d.startsAt}:00+05:30`);
  if (startsAt.getTime() < Date.now() + 3600_000) return { error: "The start time must be at least an hour from now." };
  const slug = `${d.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80)}-${Math.random().toString(36).slice(2, 7)}`;
  let id: string;
  try {
    const stadiumId = d.stadiumId.startsWith("venue:") ? await stadiumSeatMap(d.stadiumId.slice(6)) : d.stadiumId;
    const rows = await sql`
      insert into events (organizer_id, category_slug, stadium_id, title, slug, tagline, description, starts_at, duration_min, max_per_order, status, hero_hue)
      values (${d.organizerId}, ${d.category}, ${stadiumId}, ${d.title}, ${slug}, ${d.tagline || null}, ${d.description || null},
              ${startsAt.toISOString()}, ${d.duration}, ${d.maxPerOrder}, ${d.publish ? "on_sale" : "draft"}, ${Math.floor(Math.random() * 360)})
      returning id`;
    id = rows[0].id;
    const labels = ["VIP", "Premium", "Standard", "Value"];
    const fees = [60, 40, 30, 20];
    for (const [i, c] of ["A", "B", "C", "D"].entries()) {
      await sql`insert into event_pricing (event_id, price_category, label, price_paise, fee_paise)
                values (${id}, ${c}, ${labels[i]}, ${Math.round(d.prices[i] * 100)}, ${fees[i] * 100})`;
    }
    await sql`select open_event_inventory(${id}::uuid)`;
    await sql`insert into audit_log (actor_id, action, entity, entity_id) values (${user.id}, 'create', 'event', ${id})`;
  } catch (err) {
    console.error(err);
    return { error: `Could not create the event (${dbErrorCode(err) ?? "database error"}).` };
  }
  forget("events:", "event:", "movies:", "showtimes:", "search:");
  revalidatePath("/organizer");
  redirect(`/organizer?created=${id}`);
}

// Server actions can be called with any arguments, not only the ones the page passes: check them.
const statusInput = z.object({ eventId: z.string().uuid(), status: z.enum(["on_sale", "draft", "cancelled"]) });
const roleInput = z.object({
  userId: z.string().uuid(),
  role: z.enum(["customer", "organizer", "admin"]),
  organizerId: z.string().uuid().nullable(),
});

export async function setEventStatus(eventId: string, status: "on_sale" | "draft" | "cancelled"): Promise<void> {
  const user = await staff("organizer", "admin");
  const input = statusInput.safeParse({ eventId, status });
  if (!input.success) throw new Error("BAD_INPUT");
  const orgs = (await organizersFor(user)).map((o) => o.id);
  const changed = await sql`
    update events set status = ${status}, updated_at = now()
     where id = ${eventId} and status <> 'cancelled'
       and (organizer_id = any(${orgs}::uuid[]) or ${user.role === "admin"})
    returning id`;
  if (!changed.length) return;
  await sql`insert into audit_log (actor_id, action, entity, entity_id, detail) values (${user.id}, 'status', 'event', ${eventId}, ${JSON.stringify({ status })})`;
  if (status === "cancelled") {
    // The organizer called it off: every booking is cancelled and refunded in full.
    // Seats people are holding right now are let go, so nobody can finish booking them.
    await sql`
      with gone as (update seat_reservations set status = 'released' where event_id = ${eventId} and status = 'active' returning id)
      update event_seat_inventory i set status = 'available', hold_id = null, held_until = null
        from gone where i.hold_id = gone.id and i.status = 'held'`;
    const refs = (await sql`select ref from bookings where event_id = ${eventId} and status = 'confirmed'`).map((r) => r.ref as string);
    for (const ref of refs) {
      await sql`select cancel_booking(${user.id}::uuid, ${ref}, true)`;
      await refundCancelledBooking(ref, true);
    }
    after(async () => {
      for (const ref of refs) await sendCancellation(ref);
    });
  }
  forget("events:", "event:", "movies:", "showtimes:", "search:", "seats:");
  revalidatePath("/organizer");
}

export type CheckInResult = { result: string; title?: string; seat?: string; at?: string } | { error: string };

export async function checkInTicket(code: string): Promise<CheckInResult> {
  let user: User;
  try {
    user = await staff("organizer", "admin");
  } catch {
    return { error: "Only organizers can check tickets in." };
  }
  if (typeof code !== "string") return { result: "not_found" };
  // Scanning is quick by hand; guessing codes is not.
  if (!(await hit(`checkin:${user.id}`, 120, 60_000))) return { error: "Too many scans in a minute. Wait a moment." };
  const clean = code.trim().toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(clean)) return { result: "not_found" };
  // Organizers may only scan tickets for their own events.
  const orgs = (await organizersFor(user)).map((o) => o.id);
  const owns = await sql`select 1 from tickets t join events e on e.id = t.event_id where t.code = ${clean} and e.organizer_id = any(${orgs}::uuid[])`;
  if (!owns.length) return { result: "not_found" };
  const r = (await sql`select * from check_in(${user.id}::uuid, ${clean})`)[0];
  return { result: r.result, title: r.event_title ?? undefined, seat: r.seat_code ?? undefined, at: r.checked_in_at ? new Date(r.checked_in_at).toISOString() : undefined };
}

export async function setRole(userId: string, role: "customer" | "organizer" | "admin", organizerId: string | null): Promise<{ error?: string }> {
  let admin: User;
  try {
    admin = await staff("admin");
  } catch {
    return { error: "Admins only." };
  }
  if (!roleInput.safeParse({ userId, role, organizerId }).success) return { error: "Invalid input." };
  if (userId === admin.id && role !== "admin") return { error: "You can't remove your own admin role." };
  await sql`update profiles set role = ${role}, updated_at = now() where user_id = ${userId}`;
  if (role === "organizer" && organizerId) {
    await sql`insert into organizer_members (organizer_id, user_id) values (${organizerId}, ${userId}) on conflict do nothing`;
  }
  await sql`insert into audit_log (actor_id, action, entity, entity_id, detail) values (${admin.id}, 'set_role', 'profile', ${userId}, ${JSON.stringify({ role, organizerId })})`;
  revalidatePath("/admin");
  return {};
}

export async function adminCancel(ref: string): Promise<{ error?: string }> {
  let admin: User;
  try {
    admin = await staff("admin");
  } catch {
    return { error: "Admins only." };
  }
  if (typeof ref !== "string" || !/^GS-[A-Z0-9]{8}$/.test(ref)) return { error: "BOOKING_NOT_FOUND" };
  try {
    await sql`select cancel_booking(${admin.id}::uuid, ${ref}, true)`;
  } catch (err) {
    return { error: dbErrorCode(err) ?? "Could not cancel." };
  }
  forget("seats:", "event:");
  await refundCancelledBooking(ref, true);
  after(() => sendCancellation(ref));
  revalidatePath("/admin");
  return {};
}

const promoInput = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{4,20}$/, "Codes are 4 to 20 letters and digits."),
  title: z.string().trim().min(3).max(80),
  kind: z.enum(["percent", "flat"]),
  amount: z.coerce.number().positive(),
  maxOff: z.coerce.number().min(0).optional(),
  minOrder: z.coerce.number().min(0).default(0),
  days: z.coerce.number().int().min(1).max(365),
});

/** Creates an offer code. Amounts are typed in rupees. */
export async function createPromo(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    await staff("admin");
  } catch {
    return { error: "Admins only." };
  }
  const v = promoInput.safeParse({
    code: form.get("code"), title: form.get("title"), kind: form.get("kind"), amount: form.get("amount"),
    maxOff: form.get("maxOff") || undefined, minOrder: form.get("minOrder") || 0, days: form.get("days"),
  });
  if (!v.success) return { error: v.error.issues[0]?.message ?? "Check the fields." };
  const d = v.data;
  if (d.kind === "percent" && (d.amount > 100 || !Number.isInteger(d.amount))) return { error: "A percentage is a whole number from 1 to 100." };
  const paise = (r: number | undefined) => (r === undefined ? null : Math.round(r * 100));
  try {
    await sql`
      insert into promotions (code, title, percent_off, flat_off_paise, max_off_paise, min_order_paise, starts_at, ends_at)
      values (${d.code}, ${d.title}, ${d.kind === "percent" ? d.amount : null}, ${d.kind === "flat" ? paise(d.amount) : null},
              ${paise(d.maxOff)}, ${paise(d.minOrder)}, now(), now() + make_interval(days => ${d.days}))`;
  } catch (err) {
    return { error: /duplicate key/.test(String(err)) ? "That code already exists." : "Could not save the code." };
  }
  revalidatePath("/admin");
  return { ok: `Code ${d.code} is live.` };
}

export async function setPromoActive(code: string, active: boolean): Promise<void> {
  await staff("admin");
  if (typeof code !== "string" || !/^[A-Z0-9]{4,20}$/.test(code)) return;
  await sql`update promotions set is_active = ${!!active} where code = ${code}`;
  revalidatePath("/admin");
}

/** Tries again a refund that Razorpay refused or that timed out. */
export async function retryRefund(ref: string): Promise<{ error?: string }> {
  const admin = await staff("admin").catch(() => null);
  if (!admin) return { error: "Admins only." };
  if (typeof ref !== "string" || !/^GS-[A-Z0-9]{8}$/.test(ref)) return { error: "BOOKING_NOT_FOUND" };
  await sql`update payments p set status = 'captured', updated_at = now() from bookings b
             where p.booking_id = b.id and b.ref = ${ref} and p.status = 'refund_pending' and b.status = 'cancelled'`;
  const byAdmin = await sql`select 1 from audit_log where entity = 'booking' and entity_id = ${ref} and action = 'admin_cancel'`;
  await refundCancelledBooking(ref, byAdmin.length > 0);
  const left = await sql`select 1 from payments p join bookings b on b.id = p.booking_id where b.ref = ${ref} and p.status = 'refund_pending'`;
  revalidatePath("/admin");
  return left.length ? { error: "Refund failed again; check the Razorpay dashboard." } : {};
}

/**
 * Keeps a demo catalogue fresh: events and shows that have passed without selling a ticket
 * move forward by whole weeks (same weekday and time), so the site never looks empty.
 * Anything that sold tickets is left as history, and real fixtures and sample shows never move.
 */
export async function rollForwardUnsold(): Promise<{ moved: number }> {
  const admin = await staff("admin");
  const rows = await sql`
    update events e
       set starts_at = e.starts_at + ceil(extract(epoch from now() - e.starts_at) / 604800.0) * interval '7 days',
           updated_at = now()
     where e.starts_at < now() and e.status in ('on_sale', 'sold_out') and e.source = 'organizer'
       and not exists (select 1 from bookings b where b.event_id = e.id)
    returning e.id`;
  await sql`insert into audit_log (actor_id, action, entity, entity_id, detail) values (${admin.id}, 'roll_forward', 'events', 'unsold', ${JSON.stringify({ moved: rows.length })})`;
  forget("events:", "event:", "movies:", "showtimes:", "search:", "seats:");
  revalidatePath("/", "layout");
  return { moved: rows.length };
}

const showInput = z.object({
  organizerId: z.string().uuid(),
  screenId: z.string().uuid(),
  movieId: z.string().uuid(),
  language: z.string().trim().min(2).max(30),
  format: z.enum(["2D", "3D", "IMAX 2D", "IMAX 3D", "4DX"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date."),
  times: z.array(z.string().regex(/^\d{2}:\d{2}$/)).min(1, "Add at least one show time.").max(8),
  prices: z.array(z.coerce.number().min(0).max(100000)).length(3),
});

/**
 * A cinema adds its real showtimes for one screen and day. They replace that screen's sample
 * shows for the day (sample shows with bookings are kept).
 */
export async function createShows(_prev: FormState, form: FormData): Promise<FormState> {
  let user: User;
  try {
    user = await staff("organizer", "admin");
  } catch {
    return { error: "Only organizers can add showtimes." };
  }
  const parsed = showInput.safeParse({
    organizerId: form.get("organizerId"),
    screenId: form.get("screenId"),
    movieId: form.get("movieId"),
    language: form.get("language"),
    format: form.get("format"),
    date: form.get("date"),
    times: String(form.get("times") ?? "").split(/[\s,]+/).filter(Boolean),
    prices: ["A", "B", "C"].map((c) => form.get(`price${c}`)),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  if (!(await organizersFor(user)).some((o) => o.id === d.organizerId)) return { error: "You can't add shows for that organizer." };
  const film = (await sql`select id, slug, title, runtime_min, certificate, poster_hue from movies where id = ${d.movieId}`)[0];
  const screen = (await sql`
    select s.id, v.id as venue_id, v.slug as venue_slug, v.partner_organizer_id from stadiums s join venues v on v.id = s.venue_id
     where s.id = ${d.screenId} and s.sport = 'cinema' and s.retired_at is null`)[0];
  if (!film || !screen) return { error: "Pick a screen and a film." };
  // A cinema that runs its own shows on Grandstand takes shows from its own organizer only.
  if (screen.partner_organizer_id && screen.partner_organizer_id !== d.organizerId) return { error: "That cinema runs its own shows on Grandstand: only its organizer adds them." };
  const day0 = new Date(`${d.date}T00:00:00+05:30`).getTime();
  const day1 = day0 + 86_400_000;
  await sql`delete from events e where e.stadium_id = ${d.screenId} and e.source = 'sample'
             and e.starts_at >= ${new Date(day0).toISOString()} and e.starts_at < ${new Date(day1).toISOString()}
             and not exists (select 1 from bookings b where b.event_id = e.id)
             and not exists (select 1 from seat_reservations r where r.event_id = e.id)`;
  let made = 0;
  for (const t of [...new Set(d.times)].sort()) {
    const startsAt = new Date(`${d.date}T${t}:00+05:30`);
    if (startsAt.getTime() < Date.now() + 15 * 60_000) continue;
    const slug = `${film.slug}-${screen.venue_slug}-${d.date.slice(5)}-${t.replace(":", "")}-${Math.random().toString(36).slice(2, 6)}`.slice(0, 120);
    const [row] = await sql`
      insert into events (organizer_id, category_slug, stadium_id, title, slug, starts_at, duration_min, language, age_limit, status, hero_hue,
                          movie_id, format, source)
      values (${d.organizerId}, 'movies', ${d.screenId}, ${film.title}, ${slug}, ${startsAt.toISOString()}, ${(film.runtime_min ?? 150) + 15},
              ${d.language}, ${film.certificate === "A" ? 18 : null}, 'on_sale', ${film.poster_hue}, ${film.id}, ${d.format}, 'organizer')
      returning id`;
    const labels = ["Prime", "Classic", "Classic", "Classic"];
    for (const [i, c] of ["A", "B", "C", "D"].entries()) {
      await sql`insert into event_pricing (event_id, price_category, label, price_paise, fee_paise)
                values (${row.id}, ${c}, ${labels[i]}, ${Math.round(d.prices[Math.min(i, 2)] * 100)}, 3000)`;
    }
    made++;
  }
  await sql`insert into audit_log (actor_id, action, entity, entity_id) values (${user.id}, 'create_shows', 'stadium', ${d.screenId})`;
  forget("movies:", "showtimes:", "venues:", "search:");
  revalidatePath("/organizer");
  return { ok: made ? `${made} show${made === 1 ? "" : "s"} added; that day's sample shows on this screen were replaced.` : "No shows added: every time given has passed." };
}

/** Admin: read the outside sources again now (films, a city's cinemas and shows, fixtures), in the background. */
export async function refreshSources(form: FormData): Promise<void> {
  await staff("admin");
  const city = String(form.get("city") ?? "");
  const what = String(form.get("what") ?? "");
  const { syncMovies } = await import("@/lib/live/tmdb");
  const { syncCinemas } = await import("@/lib/live/osm");
  const { syncShows } = await import("@/lib/live/shows");
  const { syncFixtures } = await import("@/lib/live/fixtures");
  after(async () => {
    try {
      if (what === "movies") await syncMovies(true);
      if (what === "fixtures") await syncFixtures(true);
      if (what === "city" && /^[a-z0-9-]{2,40}$/.test(city)) {
        await syncCinemas(city, true);
        await syncShows(city, true);
      }
    } finally {
      forget("movies:", "showtimes:", "venues:", "events:", "search:");
    }
  });
  revalidatePath("/admin");
}
