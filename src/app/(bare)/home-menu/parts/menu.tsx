"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { spring } from "@/lib/motion/tokens";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { MagneticLink, Reveal, setScrollLocked } from "../../home-next/parts/runtime";
import type { MenuRecipe } from "../recipes";
import { useMenu } from "@/components/menu-provider";
import { track } from "@/lib/analytics";
import type { MenuProduct } from "../types";
import { Clock, IngredientChip, People, ShareMeter, splitRecipe } from "./shared";

/** How many the homepage shows: a taste, with the rest a tap away. */
const SHOWN = 3;

export function Menu({ products, signedIn }: { products: Record<string, MenuProduct>; signedIn: boolean }) {
  const MENU = useMenu();
  const [open, setOpen] = useState<MenuRecipe | null>(null);
  const close = useCallback(() => setOpen(null), []);
  // In the menu's own order (the dishes people here know come first), one
  // that anyone can open in full before a members-only one.
  const recipes = [...MENU.filter((r) => r.image && !r.membersOnly), ...MENU.filter((r) => r.image && r.membersOnly)].slice(0, SHOWN);

  return (
    <section data-track-section="home-recipes" id="menu" className="scroll-mt-20 py-14 sm:py-24">
      <div className="hm-wrap">
        <Reveal>
          <h2 className="hm-h2">Recipes come with it.</h2>
          <p className="hm-lede mt-3">So you know what to do with everything you get.</p>
        </Reveal>

        {/* On phones, a row you swipe through (see .hm-rail). */}
        <div className="hm-rail mt-8 md:grid md:grid-cols-3 md:gap-5">
          {recipes.map((r) => (
            <RecipeCard key={r.slug} recipe={r} onOpen={() => setOpen(r)} />
          ))}
        </div>

        <div className="mt-8 max-sm:grid">
          <MagneticLink href="/recipes" variant="soft" arrow>
            See all recipes
          </MagneticLink>
        </div>
      </div>

      <RecipeSheet recipe={open} products={products} signedIn={signedIn} onClose={close} />
    </section>
  );
}

function RecipeCard({ recipe, onOpen }: { recipe: MenuRecipe; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="group hm-photo flex w-full flex-col overflow-hidden rounded-[26px] bg-[#f3f5f0] text-left">
      <span className="relative block aspect-[4/3] w-full overflow-hidden">
        <Image src={recipe.image} alt={recipe.alt} fill sizes="(min-width: 768px) 420px, 82vw" className="object-cover" />
      </span>
      <span className="flex flex-1 items-start justify-between gap-4 p-5">
        <span className="text-[18px] leading-snug font-semibold tracking-[-0.02em]">{recipe.title}</span>
        <span className="mt-0.5 shrink-0 text-[14px] text-[var(--hm-ink-2)]">{recipe.minutes} min</span>
      </span>
    </button>
  );
}

/** The full recipe, as a sheet from the bottom on phones and a centred panel above. */
function RecipeSheet({ recipe, products, signedIn, onClose }: { recipe: MenuRecipe | null; products: Record<string, MenuProduct>; signedIn: boolean; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useBodyScrollLock(Boolean(recipe));

  useEffect(() => {
    if (!recipe) return;
    track("recipe_opened", { recipe: recipe.slug, goal: recipe.goal, where: "homepage-menu" });
    setScrollLocked(true);
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      setScrollLocked(false);
      opener?.focus();
    };
  }, [recipe, onClose]);

  const split = recipe ? splitRecipe(recipe, products) : null;

  return (
    <AnimatePresence>
      {recipe && split && (
        <motion.div key="hm-sheet" className="fixed inset-0 z-(--z-dialog) flex items-end justify-center sm:items-center sm:p-6" initial={{ opacity: 1 }} exit={{ opacity: 1 }}>
          <motion.button
            type="button"
            aria-label="Close the recipe"
            className="absolute inset-0 bg-carbon/45 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="hm-sheet-title"
            data-lenis-prevent
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={spring.sheet}
            className="relative max-h-[92svh] w-full overflow-y-auto rounded-t-[28px] bg-paper-white sm:max-w-[880px] sm:rounded-[28px]"
          >
            <div className="grid sm:grid-cols-[0.9fr_1.1fr]">
              <div className="relative aspect-[16/10] sm:sticky sm:top-0 sm:aspect-auto sm:h-full sm:max-h-[92svh] sm:min-h-[560px]">
                <Image src={recipe.image} alt={recipe.alt} fill sizes="(min-width: 640px) 400px, 100vw" className="object-cover" />
              </div>
              <div className="p-6 sm:p-8">
                <div className="flex items-start justify-between gap-4">
                  <h3 id="hm-sheet-title" className="hm-h3 text-[1.6rem]!">
                    {recipe.title}
                  </h3>
                  <button ref={closeRef} type="button" onClick={onClose} aria-label="Close the recipe" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#f3f5f0] hover:bg-[#e8ede3]">
                    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                      <path d="M5 5l10 10M15 5L5 15" />
                    </svg>
                  </button>
                </div>
                <p className="mt-2 text-[15px] leading-relaxed text-[var(--hm-ink-2)]">{recipe.hook}</p>
                <div className="mt-4 flex gap-2 text-[13px] font-semibold">
                  <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#f3f5f0] px-3">
                    <Clock className="h-4 w-4" /> {recipe.minutes} min
                  </span>
                  <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#f3f5f0] px-3">
                    <People className="h-4 w-4" /> Serves {recipe.serves}
                  </span>
                </div>

                <div className="mt-7">
                  <div className="flex items-baseline justify-between gap-3">
                    <h4 className="text-[15px] font-semibold">In your basket</h4>
                    <span className="text-[13px] text-[var(--hm-ink-2)]">
                      {split.basket.length} of {split.total}
                    </span>
                  </div>
                  <ShareMeter have={split.basket.length} total={split.total} className="mt-2.5" animate={false} />
                  <div className="mt-3.5 flex flex-wrap gap-2">
                    {split.basket.map((p) => (
                      <IngredientChip key={p.slug} product={p} size="sm" />
                    ))}
                  </div>
                </div>

                <div className="mt-6">
                  <h4 className="text-[15px] font-semibold">Grab it elsewhere</h4>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {split.elsewhere.map((e) => (
                      <IngredientChip key={e} label={e} size="sm" />
                    ))}
                  </div>
                  <p className="mt-2.5 text-[13px] text-[var(--hm-ink-3)]">Plus the basics you already have: oil, salt and pepper.</p>
                </div>

                <div className="mt-7">
                  <h4 className="text-[15px] font-semibold">How to make it</h4>
                  {recipe.membersOnly && recipe.steps.length === 0 && (
                    <p className="mt-3 text-[15px] leading-relaxed text-[var(--hm-ink-2)]">
                      The method for this one is for members, with amounts for every ingredient.{" "}
                      <Link href="/subscribe" className="font-semibold text-carbon underline underline-offset-4">
                        See membership
                      </Link>
                    </p>
                  )}
                  <ol className="mt-3 space-y-3">
                    {recipe.steps.map((s, i) => (
                      <li key={i} className="flex gap-3 text-[15px] leading-relaxed">
                        <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-mint-pop text-[12px] font-bold">{i + 1}</span>
                        {s}
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="mt-8 grid border-t border-[var(--hm-line)] pt-6 sm:flex">
                  <MagneticLink href={signedIn ? `/recipes/${recipe.slug}` : `/start?goal=${recipe.goal}&recipe=${recipe.slug}`} size="md" arrow>
                    {signedIn ? "Open this recipe" : "Sign up to cook this"}
                  </MagneticLink>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
