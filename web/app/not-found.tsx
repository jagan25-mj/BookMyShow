import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-5 py-24 text-center">
      <p className="eyebrow text-brand">404</p>
      <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight">This seat doesn&apos;t exist</h1>
      <p className="mt-3 text-muted">The page you wanted has moved, ended, or was never on sale.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/movies" className="btn btn-primary">Browse movies</Link>
        <Link href="/events" className="btn btn-ghost">Sports &amp; live</Link>
      </div>
    </div>
  );
}
