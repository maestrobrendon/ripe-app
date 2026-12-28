"use client";

import { useActionState, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { press, spring } from "@/lib/motion/tokens";
import { haptic } from "@/lib/haptics";
import { isCompletePhone } from "@/lib/phone";
import { Icon } from "@/components/ui/icon";
import { createAccount, type StartState } from "./actions";

const INPUT =
  "h-14 w-full rounded-[18px] bg-paper-white px-4 text-[16px] outline-none ring-1 ring-black/10 transition-shadow placeholder:text-(--hm-ink-3) focus:ring-2 focus:ring-carbon aria-invalid:ring-2 aria-invalid:ring-ember";

type Errors = { name?: string; contact?: string; password?: string };

const isContact = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || isCompletePhone(v);

function check(v: { name: string; contact: string; password: string }): Errors {
  const e: Errors = {};
  if (!v.name.trim()) e.name = "What should we call you?";
  if (!v.contact.trim()) e.contact = "Add an email or a phone number.";
  else if (!isContact(v.contact.trim())) e.contact = "Check this one. Try you@example.com or 0803 123 4567.";
  if (v.password.length < 8) e.password = v.password ? `${8 - v.password.length} more to go. It needs 8 or more.` : "Choose a password, 8 characters or more.";
  return e;
}

/**
 * The whole of sign-up. The button is always on and always in the page, right
 * under the last field: nothing floats over the form, and a tap on it says
 * exactly what's missing, next to the field that's missing it.
 */
export function SignUpForm({
  next,
  fromCart,
  cartCount,
  goal,
  recipe,
  referralCode,
}: {
  next: string | null;
  /** They chose "Create my account" at checkout: straight back there after. */
  fromCart: boolean;
  cartCount: number;
  goal: string | null;
  recipe: { slug: string; title: string } | null;
  referralCode: string | null;
}) {
  const [state, action, pending] = useActionState<StartState, FormData>(createAccount, { error: null });
  // Held here because React resets a form's fields after its action runs, and
  // a bounced sign-up shouldn't make anyone type it all again.
  const [v, setV] = useState({ name: "", contact: "", password: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [show, setShow] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const after = { ...v, [k]: e.target.value };
    setV(after);
    // An error leaves as soon as it's put right; it never arrives mid-typing.
    if (errors[k]) setErrors((x) => ({ ...x, [k]: check(after)[k] }));
  };

  const field = (k: keyof typeof v) => ({
    name: k,
    value: v[k],
    onChange: set(k),
    "aria-invalid": Boolean(errors[k]) || undefined,
    "aria-describedby": errors[k] ? `${k}-error` : undefined,
  });

  const saved = cartCount > 0 ? `Your ${cartCount} ${cartCount === 1 ? "item is" : "items are"} saved.` : recipe ? `${recipe.title} is saved.` : null;

  return (
    <div className="hm flex min-h-svh flex-col bg-[#d1eafd] text-carbon">
      <header className="mx-auto flex h-16 w-[min(420px,calc(100%-32px))] shrink-0 items-center justify-between">
        <Link href="/" className="logo-wordmark text-[24px] leading-none" aria-label="BasketNG, home">
          BasketNG
        </Link>
        <Link href={next ? `/login?next=${encodeURIComponent(next)}${fromCart ? "&from=checkout" : ""}` : "/login"} className="tap-target text-[15px] font-semibold underline decoration-carbon/25 underline-offset-4">
          Sign in
        </Link>
      </header>

      <main className="mx-auto w-[min(420px,calc(100%-32px))] pt-4 pb-10 sm:pt-12">
        <h1 className="text-[clamp(2.25rem,10vw,2.75rem)] leading-none font-semibold tracking-[-0.045em]">Sign up</h1>
        <p className="mt-2.5 text-[16px] text-(--hm-ink-2)">{saved ? `${saved} Three quick things and you're in.` : "Three quick things and you're in. It's free."}</p>

        <form
          ref={form}
          action={action}
          noValidate
          className="mt-6 grid gap-4"
          onSubmit={(e) => {
            const found = check(v);
            setErrors(found);
            const first = (Object.keys(found) as (keyof Errors)[]).find((k) => found[k]);
            if (first) {
              e.preventDefault();
              haptic("error");
              form.current?.querySelector<HTMLInputElement>(`[name=${first}]`)?.focus();
            }
          }}
        >
          {goal && <input type="hidden" name="goal" value={goal} />}
          {recipe && <input type="hidden" name="recipe" value={recipe.slug} />}
          {next && <input type="hidden" name="next" value={next} />}
          {referralCode && <input type="hidden" name="ref" value={referralCode} />}
          {fromCart && <input type="hidden" name="fromCart" value="1" />}

          <Labelled label="Your name" id="name" error={errors.name}>
            <input id="name" autoComplete="name" autoCapitalize="words" enterKeyHint="next" className={INPUT} {...field("name")} />
          </Labelled>
          <Labelled label="Email or phone" id="contact" error={errors.contact}>
            <input id="contact" autoComplete="email" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next" placeholder="you@example.com or 080…" className={INPUT} {...field("contact")} />
          </Labelled>
          <Labelled label="Password" id="password" error={errors.password}>
            <span className="relative block">
              <input
                id="password"
                type={show ? "text" : "password"}
                autoComplete="new-password"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="go"
                placeholder="8 characters or more"
                className={`${INPUT} pr-14`}
                {...field("password")}
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                aria-label={show ? "Hide password" : "Show password"}
                aria-pressed={show}
                className="absolute inset-y-0 right-0 flex w-14 items-center justify-center rounded-r-[18px] text-(--hm-ink-2) hover:text-carbon"
              >
                <Icon name={show ? "hide" : "show"} size={20} />
              </button>
            </span>
          </Labelled>

          {state.error && !pending && (
            <p role="alert" className="rounded-[18px] bg-paper-white p-4 text-[14px] leading-relaxed ring-2 ring-ember">
              {state.error === "failed" ? (
                <>
                  We couldn&apos;t create an account with those details. If you already have one,{" "}
                  <Link href="/login" className="font-semibold underline underline-offset-2">
                    sign in
                  </Link>{" "}
                  or{" "}
                  <Link href="/forgot-password" className="font-semibold underline underline-offset-2">
                    reset your password
                  </Link>
                  .
                </>
              ) : state.error === "missing" ? (
                "Add your name, an email or phone number, and a password of at least 8 characters."
              ) : state.error === "contact" ? (
                "That doesn't look like an email or a phone number. Try you@example.com or 0803 123 4567."
              ) : (
                "Too many sign-ups from this network. Wait a little and try again."
              )}
            </p>
          )}

          <motion.button
            type="submit"
            disabled={pending}
            whileTap={{ scale: press.scale }}
            transition={spring.snappy}
            className="mt-1 flex h-15 w-full items-center justify-center rounded-full bg-carbon text-[17px] font-semibold text-paper-white disabled:opacity-70"
          >
            {pending ? "One moment…" : "Sign up"}
          </motion.button>
        </form>

        <p className="mt-4 text-center text-[13px] leading-relaxed text-(--hm-ink-2)">
          No card needed. By signing up you agree to our{" "}
          <Link href="/terms" className="underline underline-offset-2">
            terms
          </Link>
          .
        </p>
      </main>
    </div>
  );
}

function Labelled({ label, id, error, children }: { label: string; id: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[15px] font-semibold">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-[14px] font-medium text-[#b83200]">
          {error}
        </p>
      )}
    </div>
  );
}
