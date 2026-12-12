"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signInAction, signUpAction, type AuthState } from "@/app/actions/auth";

export function AuthForm({ mode, next }: { mode: "sign-in" | "sign-up"; next: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(mode === "sign-in" ? signInAction : signUpAction, undefined);
  const q = next !== "/" ? `?next=${encodeURIComponent(next)}` : "";
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      {mode === "sign-up" && (
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Your name</span>
          <input name="name" autoComplete="name" required defaultValue={state?.name} className="field" />
        </label>
      )}
      <label className="block">
        <span className="mb-1 block text-sm font-medium">Email</span>
        <input name="email" type="email" autoComplete="email" required defaultValue={state?.email} className="field" />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-medium">Password</span>
        <input name="password" type="password" autoComplete={mode === "sign-in" ? "current-password" : "new-password"} required minLength={mode === "sign-up" ? 8 : undefined} className="field" />
        {mode === "sign-up" && <span className="mt-1 block text-xs text-muted">At least 8 characters.</span>}
      </label>
      {state?.error && <p className="rounded-lg bg-bad/10 px-3 py-2 text-sm text-bad" role="alert">{state.error}</p>}
      <button className="btn-primary w-full py-3" disabled={pending}>
        {pending ? "Please wait…" : mode === "sign-in" ? "Sign in" : "Create account"}
      </button>
      <p className="text-center text-sm text-muted">
        {mode === "sign-in" ? (
          <>New here? <Link className="font-semibold text-brand" href={`/sign-up${q}`}>Create an account</Link></>
        ) : (
          <>Already have an account? <Link className="font-semibold text-brand" href={`/sign-in${q}`}>Sign in</Link></>
        )}
      </p>
    </form>
  );
}
