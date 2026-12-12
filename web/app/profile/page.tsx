import { ProfileForm } from "@/components/manage/ProfileForm";
import { markNotificationsRead } from "@/app/actions/manage";
import { sql } from "@/lib/db";
import { dateTimeLabel } from "@/lib/format";
import { cities } from "@/lib/queries";
import { requireUser } from "@/lib/session";
import Link from "next/link";

export const metadata = { title: "Profile" };

export default async function Profile() {
  const user = await requireUser("/profile");
  const [p] = await sql`select full_name, phone, city_slug from profiles where user_id = ${user.id}`;
  const notes = (await sql`select id, title, body, link, read_at, created_at from notifications where user_id = ${user.id} order by created_at desc limit 30`) as Array<{ id: string; title: string; body: string; link: string | null; read_at: string | null; created_at: string }>;
  const unread = notes.filter((n) => !n.read_at).length;
  return (
    <div className="mx-auto grid max-w-5xl gap-8 px-5 py-10 md:grid-cols-2">
      <section>
        <h1 className="font-display text-4xl font-extrabold tracking-tight">Profile</h1>
        <p className="mt-2 text-muted">{user.email} · {user.role}</p>
        <ProfileForm name={p.full_name ?? user.name} phone={p.phone ?? ""} city={p.city_slug ?? ""} cities={await cities()} />
      </section>
      <section aria-labelledby="notes">
        <div className="flex items-baseline justify-between">
          <h2 id="notes" className="font-display text-2xl font-bold">Notifications {unread ? <span className="chip ml-1 border-brand text-brand">{unread} new</span> : null}</h2>
          {unread > 0 && <form action={markNotificationsRead}><button className="text-sm font-semibold text-brand underline">Mark all read</button></form>}
        </div>
        {!notes.length ? <p className="mt-4 text-sm text-muted">Nothing yet. Booking confirmations and cancellations show up here.</p> : (
          <ul className="mt-4 space-y-2">
            {notes.map((n) => (
              <li key={n.id} className={`rounded-xl border p-4 text-sm ${n.read_at ? "border-line bg-card" : "border-brand/40 bg-brand-soft"}`}>
                <p className="font-semibold">{n.title}</p>
                <p className="text-muted">{n.body}</p>
                <p className="mt-1 text-xs text-muted">{dateTimeLabel(n.created_at)}{n.link && <> · <Link className="font-semibold text-brand" href={n.link}>Open</Link></>}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
