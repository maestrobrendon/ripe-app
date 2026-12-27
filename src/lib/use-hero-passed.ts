"use client";

import { useCallback, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";

/** The homepage header's height on phones: a button behind it is out of sight. */
const HEADER = 64;
const heroButtons = () => document.querySelector("[data-hero-cta]");

/**
 * Whether the visitor has scrolled past the homepage hero's own buttons
 * (marked data-hero-cta). Until they have, on phones, the header doesn't
 * repeat "Try a basket" and Kachi's launcher doesn't crowd them: one
 * invitation per screen. True on any page without a hero.
 */
export function useHeroPassed(): boolean {
  const pathname = usePathname();
  const subscribe = useCallback(
    (onChange: () => void) => {
      const el = pathname === "/" ? heroButtons() : null;
      if (!el) return () => {};
      const io = new IntersectionObserver(onChange, { rootMargin: `-${HEADER}px 0px 0px 0px` });
      io.observe(el);
      return () => io.disconnect();
    },
    [pathname],
  );
  return useSyncExternalStore(
    subscribe,
    () => {
      const el = pathname === "/" ? heroButtons() : null;
      return !el || el.getBoundingClientRect().bottom < HEADER;
    },
    // The server already leaves them out on the homepage, so nothing flashes.
    () => pathname !== "/",
  );
}
