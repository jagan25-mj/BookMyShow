import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";

export type Role = "customer" | "organizer" | "admin";
export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  city: string | null;
}

/** The signed-in user, with their profile row created on first sight. Null when signed out. */
export const currentUser = cache(async (): Promise<User | null> => {
  // Without a session cookie there is no one to look up. Asking the auth server anyway would
  // cost every anonymous page view a network round trip.
  if (!(await cookies()).getAll().some((c) => c.name.endsWith("neon-auth.session_token"))) return null;
  const { data: session } = await auth.getSession();
  const u = session?.user;
  if (!u) return null;
  // Read first: a page view shouldn't write. The profile row is created on first sight only,
  // and the email is refreshed only when it changed.
  let rows = await sql`select role, full_name, city_slug, email from profiles where user_id = ${u.id}`;
  if (!rows.length || rows[0].email !== u.email) {
    rows = await sql`
      insert into profiles (user_id, email, full_name)
      values (${u.id}, ${u.email}, ${u.name || null})
      on conflict (user_id) do update set email = excluded.email
      returning role, full_name, city_slug, email`;
  }
  const p = rows[0];
  return { id: u.id, email: u.email, name: p.full_name ?? u.name ?? u.email.split("@")[0], role: p.role, city: p.city_slug };
});

/** The signed-in user, or a redirect to sign in that comes back to `next`. */
export async function requireUser(next: string): Promise<User> {
  const user = await currentUser();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  return user;
}

export async function requireRole(next: string, ...roles: Role[]): Promise<User> {
  const user = await requireUser(next);
  if (!roles.includes(user.role)) redirect("/?denied=1");
  return user;
}
