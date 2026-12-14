import { ok, publicUser, withUser } from "@/lib/api";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Who the token belongs to, and how many notifications they haven't read. */
export async function GET(req: Request) {
  return withUser(req, async (user) => {
    const unread = Number((await sql`select count(*) as n from notifications where user_id = ${user.id} and read_at is null`)[0].n);
    return ok({ user: publicUser(user), unread });
  });
}
