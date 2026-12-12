import { sql } from "@/lib/db";
import type { User } from "@/lib/session";

/** Organizers the user may act for: their own memberships, or every organizer for an admin. */
export async function organizersFor(user: User): Promise<Array<{ id: string; name: string }>> {
  if (user.role === "admin") return (await sql`select id, name from organizers order by name`) as Array<{ id: string; name: string }>;
  return (await sql`select o.id, o.name from organizers o join organizer_members m on m.organizer_id = o.id where m.user_id = ${user.id} order by o.name`) as Array<{ id: string; name: string }>;
}

