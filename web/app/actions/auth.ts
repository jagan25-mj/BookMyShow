"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/lib/auth/server";

export type AuthState = { error?: string; email?: string; name?: string } | undefined;

const safeNext = (v: FormDataEntryValue | null) => {
  const s = typeof v === "string" ? v : "";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/";
};
const message = (err: { message?: string; code?: string } | null | undefined, fallback: string) => {
  const m = err?.message ?? "";
  if (/invalid email or password|invalid_email_or_password/i.test(m + (err?.code ?? ""))) return "That email and password don't match.";
  if (/already exists|user_already_exists/i.test(m + (err?.code ?? ""))) return "An account with that email already exists. Sign in instead.";
  if (/password/i.test(m) && /short|least|length/i.test(m)) return "Use a password of at least 8 characters.";
  return m || fallback;
};

export async function signInAction(_prev: AuthState, form: FormData): Promise<AuthState> {
  const parsed = z.object({ email: z.string().trim().email(), password: z.string().min(1) }).safeParse({ email: form.get("email"), password: form.get("password") });
  const email = String(form.get("email") ?? "");
  if (!parsed.success) return { error: "Enter your email and password.", email };
  const { error } = await auth.signIn.email(parsed.data);
  if (error) return { error: message(error, "Could not sign in."), email };
  redirect(safeNext(form.get("next")));
}

export async function signUpAction(_prev: AuthState, form: FormData): Promise<AuthState> {
  const raw = { name: form.get("name"), email: form.get("email"), password: form.get("password") };
  const parsed = z
    .object({ name: z.string().trim().min(1, "Enter your name.").max(80), email: z.string().trim().email("Enter a valid email."), password: z.string().min(8, "Use a password of at least 8 characters.").max(128) })
    .safeParse(raw);
  const keep = { email: String(raw.email ?? ""), name: String(raw.name ?? "") };
  if (!parsed.success) return { error: parsed.error.issues[0].message, ...keep };
  const { error } = await auth.signUp.email(parsed.data);
  if (error) return { error: message(error, "Could not create your account."), ...keep };
  redirect(safeNext(form.get("next")));
}

export async function signOutAction(): Promise<void> {
  await auth.signOut();
  redirect("/");
}
