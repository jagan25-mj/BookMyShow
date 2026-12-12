import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { currentUser } from "@/lib/session";

export const metadata = { title: "Sign in" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const raw = (await searchParams).next ?? "/";
  const next = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/";
  if (await currentUser()) redirect(next);
  return (
    <div className="mx-auto max-w-md px-5 py-14">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Sign in</h1>
      <p className="mt-2 text-muted">{next.startsWith("/book") ? "Sign in to pick and hold your seats." : "Use your email and a password."}</p>
      <div className="mt-8 rounded-2xl border border-line bg-card p-6">
        <AuthForm mode="sign-in" next={next} />
      </div>
    </div>
  );
}
