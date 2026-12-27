"use client";

import Link from "next/link";
import { useActionState } from "react";
import { PasswordField } from "@/components/ui/password-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { AuthAlert, authInput, authPrimaryButton } from "@/components/auth-shell";
import { signIn, type SignInState } from "./actions";

/** The sign-in form. A wrong password keeps the email or phone they typed. */
export function LoginForm({ next, fromCheckout }: { next: string; fromCheckout: boolean }) {
  const [state, action] = useActionState<SignInState, FormData>(signIn, { error: null, contact: "" });

  return (
    <>
      {state.error === "throttled" ? (
        <AuthAlert>Too many sign-in attempts. Please wait a few minutes and try again.</AuthAlert>
      ) : state.error === "suspended" ? (
        <AuthAlert>This account is paused. Message us on WhatsApp and we&apos;ll help you sort it out.</AuthAlert>
      ) : state.error === "failed" ? (
        <AuthAlert>That email or phone and password did not match.</AuthAlert>
      ) : null}

      <form action={action} className="mt-8 space-y-5">
        {next && <input type="hidden" name="next" value={next} />}
        {fromCheckout && <input type="hidden" name="from" value="checkout" />}
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Email or phone</span>
          <input
            // React clears a form once its action has run; a new key brings back what they typed.
            key={state.contact}
            name="contact"
            required
            defaultValue={state.contact}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="you@example.com or 0803…"
            className={authInput}
          />
        </label>
        <PasswordField
          name="password"
          label="Password"
          required
          autoComplete="current-password"
          labelExtra={
            <Link href="/forgot-password" className="text-[13px] font-medium text-carbon/70 underline decoration-carbon/25 underline-offset-4 hover:text-carbon">
              Forgot password?
            </Link>
          }
        />
        <SubmitButton pendingLabel="Signing in…" className={authPrimaryButton}>
          Sign in
        </SubmitButton>
      </form>
    </>
  );
}
