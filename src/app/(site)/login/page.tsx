import Link from "next/link";
import { redirect } from "next/navigation";
import { safeNextPath } from "@/lib/safe-redirect";
import { getCurrentUser } from "@/lib/session";
import { AuthShell, authSecondaryButton } from "@/components/auth-shell";
import { LoginForm } from "./login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; from?: string }>;
}) {
  const { next: nextRaw, from } = await searchParams;
  const next = safeNextPath(nextRaw, "");
  // Already signed in (an old bookmark, the Back button): carry on to where they were going.
  if (await getCurrentUser()) redirect(next || "/basket");

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to see your basket, your recipes and your next delivery.">
      <LoginForm next={next} fromCheckout={from === "checkout"} />

      <div className="my-7 flex items-center gap-3 text-[13px] text-carbon/45">
        <span className="h-px flex-1 bg-border" />
        New to Basket?
        <span className="h-px flex-1 bg-border" />
      </div>
      {/* From checkout's "I already have an account": making one instead keeps the checkout sign-up. */}
      <Link href={from === "checkout" ? "/start?from=checkout&next=/checkout" : "/start"} className={authSecondaryButton}>
        Create an account
      </Link>

      <p className="mt-8 text-[13px] leading-relaxed text-carbon/45">
        By signing in you agree to our{" "}
        <Link href="/terms" className="underline underline-offset-2 hover:text-carbon">
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="underline underline-offset-2 hover:text-carbon">
          Privacy policy
        </Link>
        .
      </p>
    </AuthShell>
  );
}
