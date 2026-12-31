import Link from "next/link";

/** The one invitation at the end of a page a visitor browses: a line and a button. */
export function SignUpBand({ title, body, href = "/start" }: { title: string; body: string; href?: string }) {
  return (
    <section className="hm hm-wrap pb-16 sm:pb-24" aria-labelledby="sign-up-band">
      <div className="rounded-[32px] bg-carbon px-6 py-9 text-paper-white sm:flex sm:items-center sm:justify-between sm:gap-8 sm:px-10 sm:py-11">
        <div>
          <h2 id="sign-up-band" className="hm-h3 text-[1.7rem]!">
            {title}
          </h2>
          <p className="mt-2 text-[16px] leading-relaxed text-paper-white/75">{body}</p>
        </div>
        <Link href={href} className="mt-6 flex h-14 shrink-0 items-center justify-center rounded-full bg-paper-white px-8 text-[16px] font-semibold text-carbon transition-transform active:scale-[0.98] sm:mt-0">
          Sign up free
        </Link>
      </div>
    </section>
  );
}
