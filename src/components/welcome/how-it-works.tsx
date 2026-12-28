"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { preload } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { bezier, press, spring } from "@/lib/motion/tokens";
import { useReducedMotion } from "@/lib/motion/use-reduced-motion";
import { haptic } from "@/lib/haptics";
import { track } from "@/lib/analytics";
import { Icon } from "@/components/ui/icon";
import { AvocadoHalf, Carrot, Chilli, Mango, Melon, Tomato, WovenBasket } from "@/app/(bare)/home-menu/parts/art";

/*
 * How Basket works, in four little scenes. It plays by itself like a story,
 * about twenty seconds end to end, and every scene is also something to
 * touch: drop fruit in the basket, pick a day, tap pay. Someone who only
 * watches sees the same thing happen on its own.
 *
 * Next is always there, Skip is always there, and with reduced motion
 * nothing moves on until it's asked to.
 */

type Scene = { id: "pick" | "day" | "pay" | "eat"; title: string; body: string; seconds: number };

export function HowItWorks({ days, startHref, startLabel, skipHref }: { days: string[]; startHref: string; startLabel: string; skipHref: string }) {
  // The last scene's pictures, fetched while the first ones play.
  for (const art of ["box", "bowl"]) preload(`/assets/illustrations/guide/${art}.webp`, { as: "image" });
  const reduced = useReducedMotion();
  const dayWords = days.length > 1 ? `${days.slice(0, -1).join(", ")} or ${days[days.length - 1]}` : (days[0] ?? "your day");
  const scenes: Scene[] = [
    { id: "pick", title: "Tap what you like.", body: "Any fruit and veg you want, as little or as much. Go on, try it.", seconds: 8 },
    { id: "day", title: "Choose your day.", body: `We come on ${dayWords}, between 9am and 5pm.`, seconds: 5 },
    { id: "pay", title: "Pay when you're ready.", body: "Card, transfer or USSD. Nothing is ever taken by itself.", seconds: 5 },
    { id: "eat", title: "It comes to your door.", body: "Checked by hand, with recipes so you know what to do with it.", seconds: 0 },
  ];
  const [at, setAt] = useState(0);
  const scene = scenes[at];
  const last = at === scenes.length - 1;

  const next = useCallback(() => setAt((i) => Math.min(i + 1, 3)), []);

  useEffect(() => {
    if (reduced || !scene.seconds) return;
    const t = window.setTimeout(next, scene.seconds * 1000);
    return () => window.clearTimeout(t);
  }, [reduced, scene.seconds, at, next]);

  return (
    <div className="hm flex min-h-svh flex-col bg-[#d1eafd] text-carbon">
      <header className="mx-auto w-[min(440px,calc(100%-32px))] shrink-0 pt-4">
        <div className="flex gap-1.5" role="progressbar" aria-label="How Basket works" aria-valuemin={1} aria-valuemax={scenes.length} aria-valuenow={at + 1}>
          {scenes.map((s, i) => (
            <span key={s.id} className="h-1.5 flex-1 overflow-hidden rounded-full bg-carbon/12">
              <motion.span
                key={i === at ? "on" : i < at ? "done" : "wait"}
                className="block h-full origin-left rounded-full bg-carbon"
                initial={{ scaleX: i < at ? 1 : 0 }}
                animate={{ scaleX: i <= at ? 1 : 0 }}
                transition={i === at && s.seconds && !reduced ? { duration: s.seconds, ease: "linear" } : { duration: 0.2 }}
              />
            </span>
          ))}
        </div>
        <div className="mt-2 flex h-11 items-center justify-between">
          {at > 0 ? (
            <button type="button" onClick={() => setAt(at - 1)} aria-label="Back" className="-ml-2 grid h-11 w-11 place-items-center rounded-full active:bg-carbon/10">
              <Icon name="caretLeft" size={20} />
            </button>
          ) : (
            <span className="logo-wordmark text-[22px] leading-none">BasketNG</span>
          )}
          {!last && (
            <Link href={skipHref} onClick={() => track("guide_skipped", { scene: scene.id })} className="-mr-2 flex h-11 items-center px-2 text-[15px] font-semibold">
              Skip
            </Link>
          )}
        </div>
      </header>

      <main className="mx-auto flex w-[min(440px,calc(100%-32px))] flex-1 flex-col pb-[max(20px,env(safe-area-inset-bottom))]">
        <div className="grid min-h-[300px] flex-1 place-items-center overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={scene.id}
              initial={reduced ? { opacity: 0 } : { opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, x: -40 }}
              transition={{ duration: 0.22, ease: bezier.out }}
              className="grid w-full place-items-center"
            >
              {scene.id === "pick" && <PickScene still={reduced} onFull={next} />}
              {scene.id === "day" && <DayScene days={days} still={reduced} />}
              {scene.id === "pay" && <PayScene still={reduced} />}
              {scene.id === "eat" && <EatScene still={reduced} />}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="shrink-0 pt-4 text-center" aria-live="polite">
          <h1 className="text-[clamp(1.9rem,8.4vw,2.5rem)] leading-none font-semibold tracking-[-0.045em]">{scene.title}</h1>
          <p className="mx-auto mt-3 min-h-[3lh] max-w-[21rem] text-[17px] leading-snug text-(--hm-ink-2)">{scene.body}</p>
        </div>

        <div className="shrink-0">
          {last ? (
            <Link
              href={startHref}
              onClick={() => {
                haptic("success");
                track("guide_finished");
              }}
              className="flex h-15 w-full items-center justify-center rounded-full bg-carbon text-[17px] font-semibold text-paper-white active:scale-[0.98]"
            >
              {startLabel}
            </Link>
          ) : (
            <motion.button
              type="button"
              whileTap={{ scale: press.scale }}
              transition={spring.snappy}
              onClick={() => {
                haptic("light");
                next();
              }}
              className="flex h-15 w-full items-center justify-center rounded-full bg-carbon text-[17px] font-semibold text-paper-white"
            >
              Next
            </motion.button>
          )}
        </div>
      </main>
    </div>
  );
}

/* ------------------------------- 1. pick -------------------------------- */

// A 288 x 300 stage: where each piece waits, and where it lands behind the basket's rim.
const PIECES = [
  { name: "Mango", Art: Mango, x: 8, y: 6, inX: 78 },
  { name: "Tomato", Art: Tomato, x: 106, y: 0, inX: 128 },
  { name: "Avocado", Art: AvocadoHalf, x: 204, y: 8, inX: 104 },
  { name: "Carrot", Art: Carrot, x: 0, y: 92, inX: 56 },
  { name: "Watermelon", Art: Melon, x: 106, y: 88, inX: 150 },
  { name: "Pepper", Art: Chilli, x: 212, y: 94, inX: 92 },
];
const ENOUGH = 3;

function PickScene({ still, onFull }: { still: boolean; onFull: () => void }) {
  const [inside, setInside] = useState<number[]>([]);
  const [touched, setTouched] = useState(false);

  const drop = useCallback((i: number) => setInside((s) => (s.includes(i) ? s : [...s, i])), []);

  // Left alone, it shows how it's done.
  useEffect(() => {
    if (still || touched) return;
    const timers = [0, 4, 2].map((piece, n) => window.setTimeout(() => drop(piece), 2600 + n * 1100));
    return () => timers.forEach(clearTimeout);
  }, [still, touched, drop]);

  // Three in by their own hand is the whole idea: on to the next bit.
  useEffect(() => {
    if (!touched || inside.length < ENOUGH) return;
    haptic("success");
    const t = window.setTimeout(onFull, 1100);
    return () => window.clearTimeout(t);
  }, [touched, inside.length, onFull]);

  return (
    <div className="relative h-[300px] w-[288px]">
      {PIECES.map((p, i) => {
        const on = inside.includes(i);
        return (
          <motion.button
            key={p.name}
            type="button"
            aria-label={on ? `${p.name}, in the basket` : `Put ${p.name.toLowerCase()} in the basket`}
            aria-pressed={on}
            disabled={on}
            onClick={() => {
              haptic("light");
              setTouched(true);
              drop(i);
            }}
            className="absolute top-0 left-0 grid h-[76px] w-[76px] place-items-center"
            initial={{ x: p.x, y: p.y, scale: 1, rotate: 0 }}
            animate={on ? { x: p.inX, y: still ? 168 : [p.y, p.y - 34, 168], scale: 0.86, rotate: i % 2 ? 14 : -12 } : { x: p.x, y: still ? p.y : [p.y, p.y - 6, p.y], scale: 1, rotate: 0 }}
            transition={on ? { duration: still ? 0 : 0.55, ease: "easeInOut", times: [0, 0.35, 1] } : { y: { duration: 2.4 + i * 0.2, repeat: Infinity, ease: "easeInOut" } }}
            whileTap={{ scale: 0.9 }}
          >
            <p.Art className="h-[68px] w-[68px] drop-shadow-[0_8px_8px_rgb(30_70_110/0.18)]" />
          </motion.button>
        );
      })}

      {/* The basket's front stands over whatever has been dropped in. */}
      <motion.div key={inside.length} className="pointer-events-none absolute top-[206px] left-[34px] w-[220px]" initial={still || !inside.length ? false : { scaleY: 0.94, scaleX: 1.03 }} animate={{ scaleY: 1, scaleX: 1 }} transition={{ ...spring.juicy, delay: 0.4 }} style={{ originY: 1 }}>
        <WovenBasket className="w-full" />
      </motion.div>
      <p className="sr-only" aria-live="polite">
        {inside.length} in the basket
      </p>
    </div>
  );
}

/* -------------------------------- 2. day -------------------------------- */

function DayScene({ days, still }: { days: string[]; still: boolean }) {
  const shown = days.length ? days : ["Thursday", "Friday", "Saturday"];
  const [day, setDay] = useState<string | null>(null);
  useEffect(() => {
    if (still) return;
    const t = window.setTimeout(() => setDay((d) => d ?? shown[Math.min(1, shown.length - 1)]), 1500);
    return () => window.clearTimeout(t);
    // Once, when the scene opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="grid w-full max-w-[320px] gap-3" role="radiogroup" aria-label="Try a delivery day">
      {shown.slice(0, 4).map((d, i) => {
        const on = d === day;
        return (
          <motion.button
            key={d}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => {
              haptic("selection");
              setDay(d);
            }}
            initial={still ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0, scale: on ? 1.04 : 1 }}
            transition={{ ...spring.juicy, delay: day ? 0 : 0.1 + i * 0.09 }}
            className={`flex h-17 items-center justify-between rounded-[22px] px-5 text-[20px] font-semibold tracking-[-0.02em] transition-colors duration-200 ${on ? "bg-carbon text-paper-white" : "bg-paper-white"}`}
          >
            {d}
            <span className={`grid h-8 w-8 place-items-center rounded-full ${on ? "bg-mint-pop text-carbon" : "bg-carbon/8"}`}>{on && <Icon name="checkPlain" size={16} weight="bold" />}</span>
          </motion.button>
        );
      })}
    </div>
  );
}

/* -------------------------------- 3. pay -------------------------------- */

function PayScene({ still }: { still: boolean }) {
  const [paid, setPaid] = useState(false);
  useEffect(() => {
    if (still) return;
    const t = window.setTimeout(() => setPaid(true), 2100);
    return () => window.clearTimeout(t);
  }, [still]);
  return (
    <div className="w-full max-w-[300px] rounded-[30px] bg-paper-white p-5 shadow-[0_24px_40px_-24px_rgb(30_70_110/0.5)]">
      <div className="flex items-center gap-3">
        <span className="flex -space-x-3">
          {[Mango, Tomato, AvocadoHalf].map((Art, i) => (
            <span key={i} className="grid h-12 w-12 place-items-center rounded-full bg-[#eaf5fe] ring-3 ring-paper-white">
              <Art className="h-8 w-8" />
            </span>
          ))}
        </span>
        <span className="text-left leading-tight">
          <b className="block text-[16px] font-semibold">Your basket</b>
          <small className="text-[14px] text-(--hm-ink-2)">3 items</small>
        </span>
      </div>
      <motion.button
        type="button"
        onClick={() => {
          haptic("success");
          setPaid(true);
        }}
        aria-pressed={paid}
        animate={{ scale: paid && !still ? [0.94, 1.03, 1] : 1 }}
        transition={{ duration: 0.4 }}
        className={`mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-full text-[17px] font-semibold transition-colors duration-200 ${paid ? "bg-mint-pop text-carbon" : "bg-carbon text-paper-white"}`}
      >
        {paid ? (
          <>
            <Icon name="checkPlain" size={18} weight="bold" /> It&apos;s on its way
          </>
        ) : (
          "Pay"
        )}
      </motion.button>
    </div>
  );
}

/* -------------------------------- 4. eat -------------------------------- */

function EatScene({ still }: { still: boolean }) {
  const [open, setOpen] = useState(still);
  useEffect(() => {
    if (still) return;
    const t = window.setTimeout(() => setOpen(true), 1900);
    return () => window.clearTimeout(t);
  }, [still]);
  return (
    <button type="button" onClick={() => setOpen((o) => !o)} aria-label={open ? "A bowl of fresh fruit. Tap to see the box again" : "A box of fresh fruit and veg. Tap to see what it becomes"} className="relative h-[290px] w-[290px]">
      <AnimatePresence initial={!still}>
        <motion.span
          key={open ? "bowl" : "box"}
          className="absolute inset-0"
          initial={still ? { opacity: 0 } : { opacity: 0, y: open ? 0 : -60, scale: open ? 0.7 : 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, scale: 0.9 }}
          transition={spring.juicy}
        >
          <Image src={`/assets/illustrations/guide/${open ? "bowl" : "box"}.webp`} alt="" fill unoptimized className="object-contain" />
        </motion.span>
      </AnimatePresence>
    </button>
  );
}
