import Link from "next/link";
import { cinemasFor } from "@/lib/halls/screens";
import { requireRole } from "@/lib/session";

export const metadata = { title: "Your cinemas" };

export default async function Cinemas() {
  const user = await requireRole("/organizer/cinemas", "organizer", "admin");
  const cinemas = await cinemasFor(user);
  return (
    <div className="mx-auto max-w-3xl px-5 py-10">
      <h1 className="font-display text-4xl font-extrabold tracking-tight">Your cinemas</h1>
      <p className="mt-2 text-muted">Draw each screen&apos;s real seat layout and upload your week of shows. Grandstand shows no sample shows at a cinema you run.</p>
      {cinemas.length ? (
        <ul className="mt-6 divide-y divide-line rounded-2xl border border-line bg-card">
          {cinemas.map((c) => (
            <li key={c.id}>
              <Link href={`/organizer/cinemas/${c.id}`} className="flex items-baseline justify-between gap-4 px-5 py-4 hover:bg-paper">
                <span className="font-semibold">{c.name}</span>
                <span className="text-sm text-muted">{c.city}{user.role === "admin" && c.partner ? ` · ${c.partner}` : ""}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-6 rounded-xl bg-flare/15 px-4 py-3 text-sm">
          No cinema is linked to your organizer yet. To run a cinema on Grandstand, ask an admin to link it (Admin, Cinema partners).
        </p>
      )}
    </div>
  );
}
