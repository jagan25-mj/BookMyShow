"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sql } from "@/lib/db";
import { saveLayout, setPartner, uploadShows } from "@/lib/halls/screens";
import { currentUser } from "@/lib/session";

export type LayoutState = { error?: string; ok?: string } | undefined;
export type UploadState = { errors?: string[]; ok?: string } | undefined;

const layoutInput = z.object({
  venueId: z.string().uuid(),
  screenId: z.string().uuid().nullable(),
  name: z.string().max(60),
  text: z.string().max(20_000),
});

/** A cinema saves a hall layout: a new screen, or a redrawn one (which replaces the old). */
export async function saveHallLayout(_prev: LayoutState, form: FormData): Promise<LayoutState> {
  const user = await currentUser();
  if (!user || (user.role !== "organizer" && user.role !== "admin")) return { error: "Only a cinema's organizer can draw its halls." };
  const input = layoutInput.safeParse({
    venueId: form.get("venueId"),
    screenId: form.get("screenId") || null,
    name: form.get("name") ?? "",
    text: form.get("layout") ?? "",
  });
  if (!input.success) return { error: "Something in the form is missing. Reload the page and try again." };
  try {
    const r = await saveLayout(user, input.data);
    if (!r.ok) return { error: r.error };
    revalidatePath(`/organizer/cinemas/${input.data.venueId}`);
    const notes = [
      r.moved ? `${r.moved} upcoming show${r.moved === 1 ? "" : "s"} moved onto it` : "",
      r.removed ? `${r.removed} sample show${r.removed === 1 ? "" : "s"} taken down` : "",
    ].filter(Boolean);
    return { ok: `Saved: ${r.seats} seats.${notes.length ? ` ${notes.join("; ")}.` : ""}` };
  } catch (err) {
    console.error(err);
    return { error: "Could not save the layout. Try again in a moment." };
  }
}

const uploadInput = z.object({ venueId: z.string().uuid(), text: z.string().min(1, "Paste your shows first.").max(100_000) });

/** A cinema pastes its week of shows. */
export async function uploadCinemaShows(_prev: UploadState, form: FormData): Promise<UploadState> {
  const user = await currentUser();
  if (!user || (user.role !== "organizer" && user.role !== "admin")) return { errors: ["Only a cinema's organizer can add its shows."] };
  const input = uploadInput.safeParse({ venueId: form.get("venueId"), text: form.get("shows") ?? "" });
  if (!input.success) return { errors: [input.error.issues[0].message] };
  try {
    const r = await uploadShows(user, input.data.venueId, input.data.text);
    if (!r.ok) return { errors: r.errors };
    revalidatePath(`/organizer/cinemas/${input.data.venueId}`);
    const parts = [`${r.added} show${r.added === 1 ? "" : "s"} on sale`];
    if (r.replaced) parts.push(`${r.replaced} earlier show${r.replaced === 1 ? "" : "s"} on those screens and days replaced`);
    if (r.skipped) parts.push(`${r.skipped} already started and ${r.skipped === 1 ? "was" : "were"} left out`);
    return { ok: `${parts.join("; ")}.` };
  } catch (err) {
    console.error(err);
    return { errors: ["Could not save the shows. Try again in a moment."] };
  }
}

const partnerInput = z.object({ venueId: z.string().uuid(), organizerId: z.string().uuid().nullable() });

/** Admin: links a cinema to the organizer that runs its shows, or unlinks it. */
export async function setCinemaPartner(_prev: LayoutState, form: FormData): Promise<LayoutState> {
  const user = await currentUser();
  if (!user || user.role !== "admin") return { error: "Only admins link cinemas to organizers." };
  const venue = String(form.get("venue") ?? "").trim();
  // The cinema by its page address (…/venues/<slug>) or its slug.
  const slug = venue.replace(/^.*\/venues\//, "").replace(/[?#].*$/, "").replace(/\/$/, "");
  const [v] = (await sql`select id, name from venues where slug = ${slug} and kind = 'cinema' and not is_demo`) as Array<{ id: string; name: string }>;
  if (!v) return { error: `No cinema found for "${venue}". Paste the cinema's page address on Grandstand.` };
  const input = partnerInput.safeParse({ venueId: v.id, organizerId: form.get("organizerId") || null });
  if (!input.success) return { error: "Pick an organizer." };
  try {
    const r = await setPartner(user, input.data.venueId, input.data.organizerId);
    revalidatePath("/admin");
    return {
      ok: input.data.organizerId
        ? `${v.name} is now run by its organizer${r.removed ? `; ${r.removed} upcoming sample show${r.removed === 1 ? "" : "s"} taken down` : ""}.`
        : `${v.name} is unlinked; sample shows come back at the next refresh.`,
    };
  } catch (err) {
    console.error(err);
    return { error: "Could not link the cinema." };
  }
}
