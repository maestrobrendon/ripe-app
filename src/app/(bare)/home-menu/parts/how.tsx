"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { MagneticLink, Reveal } from "../../home-next/parts/runtime";
import { AvocadoHalf, Carrot, Mango, Tomato, WovenBasket } from "./art";
import { Check } from "./shared";

/*
 * Three pictures and three short lines: pick, choose a day, it comes. On
 * phones all three stand on one screen, picture beside words, so the whole
 * idea is there at a glance with nothing to swipe or wait for.
 */

function Step({ n, title, body, children }: { n: number; title: string; body: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-5 md:flex-col md:items-start md:gap-0">
      <div className="hm-panel flex bg-[#d2eafe]! h-[118px] w-[124px] shrink-0 items-center justify-center overflow-hidden md:h-[260px] md:w-full" aria-hidden>
        <div className="shrink-0 max-md:scale-[0.62]">{children}</div>
      </div>
      <div className="min-w-0 md:mt-5">
        <h3 className="text-[20px] leading-tight font-semibold tracking-[-0.03em] md:text-[22px]">
          {n}. {title}
        </h3>
        <p className="mt-1.5 text-[16px] leading-snug text-[var(--hm-ink-2)]">{body}</p>
      </div>
    </li>
  );
}

export function How({ days, dayWords, signedIn }: { days: string[]; dayWords: string; signedIn: boolean }) {
  const shown = days.slice(0, 3);
  return (
    <section data-track-section="home-how-it-works" id="how" className="scroll-mt-20 py-14 sm:py-24">
      <div className="hm-wrap">
        <Reveal>
          <h2 className="hm-h2">How it works</h2>
        </Reveal>

        <ol className="mt-8 grid gap-5 md:mt-12 md:grid-cols-3">
          <Step n={1} title="Pick what you like" body="Any fruit and veg, as little or as much as you want.">
            <div className="relative h-[170px] w-[190px]">
              <Mango className="absolute top-3 left-4 h-20 w-20 -rotate-12" />
              <AvocadoHalf className="absolute top-0 left-[62px] h-20 w-20 rotate-6" />
              <Tomato className="absolute top-6 left-[108px] h-18 w-18" />
              <Carrot className="absolute top-7 left-[34px] h-18 w-18 rotate-45" />
              <WovenBasket className="absolute bottom-0 left-0 w-full" />
            </div>
          </Step>
          <Step n={2} title="Choose your day" body={dayWords ? `We come ${dayWords}, 9am to 5pm.` : "We come between 9am and 5pm."}>
            <div className="grid w-[172px] gap-2">
              {shown.map((d, i) => {
                const on = i === Math.min(1, shown.length - 1);
                return (
                  <span key={d} className={`flex h-12 items-center justify-between rounded-[16px] pr-2.5 pl-4 text-[17px] font-semibold tracking-[-0.02em] ${on ? "bg-carbon text-paper-white" : "bg-paper-white"}`}>
                    {d}
                    {on && (
                      <span className="grid h-7 w-7 place-items-center rounded-full bg-mint-pop text-carbon">
                        <Check className="h-4 w-4" />
                      </span>
                    )}
                  </span>
                );
              })}
            </div>
          </Step>
          <Step n={3} title="Pay, and it comes" body="Card, transfer or USSD. Nothing is ever taken by itself.">
            <Image src="/assets/illustrations/guide/box.webp" alt="" width={210} height={210} className="h-[190px] w-[190px] object-contain" />
          </Step>
        </ol>

        <div className="mt-9 max-sm:grid md:mt-12">
          <MagneticLink href={signedIn ? "/basket" : "/start"} arrow>
            {signedIn ? "Open your basket" : "Sign up free"}
          </MagneticLink>
        </div>
      </div>
    </section>
  );
}
