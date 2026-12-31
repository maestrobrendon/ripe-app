"use client";

import { useDeferredValue, useEffect, useState } from "react";
import { MENU_GOALS, type MenuGoal } from "@/app/(bare)/home-menu/recipes";
import { RecipeCard } from "./recipe-card";
import type { RecipeCardView } from "./recipe-data";

/** How many show before "Show more": a page someone can take in, not the whole library. */
const FIRST = 8;
const MORE = 12;

const chip = (on: boolean) =>
  `inline-flex h-10 shrink-0 items-center rounded-full px-4 text-[14px] font-semibold transition-colors ${
    on ? "bg-carbon text-paper-white" : "bg-[var(--hm-tint)] text-carbon/75 hover:text-carbon"
  }`;

/**
 * Browse the menu: search by dish or ingredient, or tap a goal. A few show
 * first and the rest are one tap away. The goal lives in ?for= so a recipe page's breadcrumb can link straight back to it.
 */
export function MenuBrowser({
  recipes,
  ingredientNames,
  initialGoal,
  savedIds,
  signedIn = false,
}: {
  recipes: RecipeCardView[];
  /** Recipe ids this customer saved; omitted for guests. */
  savedIds?: string[];
  signedIn?: boolean;
  /** Per recipe slug, the names of everything in it, so search finds "mango" in a salad. */
  ingredientNames: Record<string, string[]>;
  initialGoal: MenuGoal | null;
}) {
  const saveFor = (r: RecipeCardView) => (savedIds ? { saved: Boolean(r.id && savedIds.includes(r.id)), signedIn } : undefined);
  const [goal, setGoal] = useState<MenuGoal | null>(initialGoal);
  const [count, setCount] = useState(FIRST);
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query.trim().toLowerCase());

  useEffect(() => {
    const url = new URL(window.location.href);
    if (goal) url.searchParams.set("for", goal);
    else url.searchParams.delete("for");
    window.history.replaceState(window.history.state, "", url);
  }, [goal]);

  const shown = recipes.filter(
    (r) =>
      (!goal || r.goal === goal) &&
      (!q || [r.title, r.hook, ...(ingredientNames[r.slug] ?? [])].some((t) => t.toLowerCase().includes(q))),
  );

  return (
    <div>
      <div className="flex flex-col gap-4">
        <label className="relative block w-full sm:max-w-md">
          <span className="sr-only">Search recipes</span>
          <svg viewBox="0 0 20 20" className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-[var(--hm-ink-3)]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
            <circle cx="9" cy="9" r="5.5" />
            <path d="M13.2 13.2L17 17" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search a dish or an ingredient"
            className="h-12 w-full rounded-full bg-[var(--hm-tint)] pr-4 pl-12 text-[15px] outline-none placeholder:text-[var(--hm-ink-3)] focus:bg-paper-white focus:shadow-[0_0_0_2px_var(--color-carbon)]"
          />
        </label>

        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
          <button type="button" aria-pressed={!goal} onClick={() => setGoal(null)} className={chip(!goal)}>
            All
          </button>
          {MENU_GOALS.map((g) => (
            <button key={g.id} type="button" aria-pressed={goal === g.id} onClick={() => {
                setGoal(goal === g.id ? null : g.id);
                setCount(FIRST);
              }} className={chip(goal === g.id)}>
              {g.short}
            </button>
          ))}
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {shown.length} {shown.length === 1 ? "recipe" : "recipes"}
      </p>

      {shown.length === 0 ? (
        <div className="mt-4 rounded-[28px] bg-[var(--hm-tint)] px-6 py-16 text-center">
          <p className="text-[17px] font-semibold">Nothing matches that yet</p>
          <p className="mt-1.5 text-[15px] text-[var(--hm-ink-2)]">Try another word, or clear the filters.</p>
          <button
            type="button"
            onClick={() => {
              setGoal(null);
              setQuery("");
            }}
            className="mt-5 inline-flex h-11 items-center rounded-full bg-carbon px-5 text-[14px] font-semibold text-paper-white"
          >
            Show every recipe
          </button>
        </div>
      ) : (
        <>
          <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {shown.slice(0, count).map((r, i) => (
              <li key={r.slug}>
                <RecipeCard recipe={r} priority={i < 2} save={saveFor(r)} />
              </li>
            ))}
          </ul>
          {shown.length > count && (
            <button type="button" onClick={() => setCount(count + MORE)} className="mx-auto mt-8 flex h-13 w-full items-center justify-center rounded-full bg-[var(--hm-tint)] px-8 text-[16px] font-semibold transition-colors hover:bg-[var(--hm-tint-2)] sm:w-auto">
              Show more
            </button>
          )}
        </>
      )}
    </div>
  );
}
