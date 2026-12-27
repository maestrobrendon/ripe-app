"use client";

import Image, { type StaticImageData } from "next/image";
import { useEffect, useRef, useState } from "react";

export type Slide = { src: StaticImageData; alt: string };

const button = "flex size-11 items-center justify-center rounded-full disabled:opacity-30";

/** One slide per screen: swipe on a phone, arrow keys or the buttons on a computer, F for full screen. */
export function Deck({ slides }: { slides: Slide[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [awake, setAwake] = useState(true);

  function go(to: number) {
    const el = track.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const next = Math.max(0, Math.min(slides.length - 1, to));
    el.scrollTo({ left: next * el.clientWidth, behavior: reduce ? "auto" : "smooth" });
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = track.current;
      if (!el) return;
      const now = Math.round(el.scrollLeft / el.clientWidth);
      const onButton = e.target instanceof HTMLButtonElement;
      if (["ArrowRight", "ArrowDown", "PageDown"].includes(e.key) || (e.key === " " && !onButton)) go(now + 1);
      else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key)) go(now - 1);
      else if (e.key === "Home") go(0);
      else if (e.key === "End") go(slides.length - 1);
      else if (e.key.toLowerCase() === "f") {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen?.();
      } else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // The controls step aside after a moment, so nothing sits on the slide while presenting.
  useEffect(() => {
    let t = window.setTimeout(() => setAwake(false), 3000);
    function wake() {
      setAwake(true);
      window.clearTimeout(t);
      t = window.setTimeout(() => setAwake(false), 3000);
    }
    const events = ["pointermove", "pointerdown", "keydown"] as const;
    events.forEach((n) => window.addEventListener(n, wake));
    return () => {
      window.clearTimeout(t);
      events.forEach((n) => window.removeEventListener(n, wake));
    };
  }, []);

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-white">
      <h1 className="sr-only">Basket presentation</h1>
      <div
        ref={track}
        onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="flex h-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {/* All of them load from the start, over a blurred preview, so no slide is ever blank while presenting. */}
        {slides.map((s, i) => (
          <section key={s.src.src} aria-label={`Slide ${i + 1} of ${slides.length}`} className="h-full w-full shrink-0 snap-center snap-always">
            <Image src={s.src} alt={s.alt} sizes="100vw" placeholder="blur" loading="eager" fetchPriority={i === 0 ? "high" : "low"} className="h-full w-full object-contain" />
          </section>
        ))}
      </div>
      <nav
        aria-label="Slides"
        className={`absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center rounded-full bg-white text-black shadow-[0_1px_8px_rgba(0,0,0,0.18)] transition-opacity duration-300 focus-within:opacity-100 ${awake ? "opacity-100" : "opacity-0"}`}
      >
        <button type="button" className={button} onClick={() => go(index - 1)} disabled={index === 0} aria-label="Previous slide">
          <span aria-hidden>←</span>
        </button>
        <p className="min-w-12 text-center text-sm font-medium tabular-nums" aria-live="polite">
          {index + 1} / {slides.length}
        </p>
        <button type="button" className={button} onClick={() => go(index + 1)} disabled={index === slides.length - 1} aria-label="Next slide">
          <span aria-hidden>→</span>
        </button>
      </nav>
    </main>
  );
}
