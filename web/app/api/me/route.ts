import { sql } from "@/lib/db";
import { cities, currentCity } from "@/lib/queries";
import { currentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * What the header needs about this visitor: who they are, unread notifications and their
 * city. Pages themselves stay the same for everyone, so they can be cached.
 */
export async function GET() {
  const [user, city, all] = await Promise.all([currentUser(), currentCity(), cities()]);
  const unread = user ? Number((await sql`select count(*) as n from notifications where user_id = ${user.id} and read_at is null`)[0].n) : 0;
  return Response.json(
    {
      user: user ? { name: user.name, email: user.email, role: user.role } : null,
      unread,
      city: { slug: city.slug, name: city.name },
      cities: all.map((c) => ({ slug: c.slug, name: c.name })),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
