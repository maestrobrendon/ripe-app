import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";
import { OFFERED, toCardData } from "@/lib/product";
import { ProductCard } from "@/components/product-card";
import { SignUpBand } from "@/components/marketing/sign-up-band";
import { AddTargetChip } from "@/components/add-target";
import type { Prisma, Product, ProductCategory } from "@/generated/prisma/client";
import "@/app/(bare)/home-menu/home-menu.css";

export const metadata: Metadata = {
  title: "Fruits. BasketNG",
  description: "Every fruit and vegetable Basket sells, with the standard price and the member price side by side.",
};

/** The groups, in the order the page shows them. Boxes come last: they're a shortcut, not the catalogue. */
const GROUPS: { id: ProductCategory; label: string }[] = [
  { id: "FRUIT", label: "Fruits" },
  { id: "VEGETABLE", label: "Vegetables" },
  { id: "SEASONAL", label: "Seasonal specials" },
  { id: "BOX_BUNDLE", label: "Ready-made boxes" },
];

/** How many of each kind the front page shows; the rest are one tap away. */
const PER_GROUP = 8;

type Search = { category?: string; season?: string; q?: string };

function hrefWith(current: Search, patch: Search) {
  const next = { ...current, ...patch };
  const params = new URLSearchParams();
  if (next.category) params.set("category", next.category);
  if (next.season) params.set("season", next.season);
  if (next.q) params.set("q", next.q);
  const qs = params.toString();
  return `/shop${qs ? `?${qs}` : ""}`;
}

export default async function ShopPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const category = GROUPS.some((g) => g.id === sp.category) ? (sp.category as ProductCategory) : null;
  const inSeasonOnly = sp.season === "in-season";
  const q = sp.q?.trim().slice(0, 60) ?? "";

  const where: Prisma.ProductWhereInput = { ...OFFERED };
  if (category) where.category = category;
  if (inSeasonOnly) where.inSeason = true;
  if (q) where.OR = [{ name: { contains: q, mode: "insensitive" } }, { tags: { has: q.toLowerCase() } }];

  const [products, user] = await Promise.all([
    prisma.product.findMany({ where, orderBy: [{ featured: "desc" }, { name: "asc" }] }),
    getCurrentUser(),
  ]);

  const grouped = !category && !q;
  const groups = GROUPS.map((g) => ({ ...g, items: products.filter((p) => p.category === g.id) })).filter((g) => g.items.length > 0);

  const chip = (on: boolean) =>
    `inline-flex h-10 shrink-0 items-center rounded-full px-4 text-[14px] font-semibold transition-colors ${
      on ? "bg-carbon text-paper-white" : "bg-[var(--hm-tint)] text-carbon/75 hover:text-carbon"
    }`;

  return (
    <div className="hm">
      {user ? (
        // A customer already knows how pricing works: a plain page title, then the shelves.
        <div className="hm-wrap pt-6 sm:pt-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-[28px] leading-tight font-bold tracking-[-0.02em] sm:text-[32px]">Shop</h1>
            <AddTargetChip />
          </div>
          <p className="mt-1 text-[15px] text-[var(--hm-ink-2)]">
            Tap Add on anything you like.
          </p>
        </div>
      ) : (
        <div className="hm-wrap pt-8 sm:pt-12">
          <h1 className="hm-h2">Fruit and veg</h1>
          <p className="hm-lede mt-2">Tap Add on anything you like. Signing up is free.</p>
        </div>
      )}

      <div className={`hm-wrap ${user ? "pt-5 pb-12" : "pt-6 pb-12 sm:pt-8"}`}>
        <div className="flex flex-col gap-4">
          <form action="/shop" className="relative w-full sm:max-w-md" role="search">
            {category && <input type="hidden" name="category" value={category} />}
            {inSeasonOnly && <input type="hidden" name="season" value="in-season" />}
            <label htmlFor="shop-q" className="sr-only">
              Search produce
            </label>
            <svg viewBox="0 0 20 20" className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-[var(--hm-ink-3)]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
              <circle cx="9" cy="9" r="5.5" />
              <path d="M13.2 13.2L17 17" />
            </svg>
            <input
              id="shop-q"
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Search mango, spinach, pepper…"
              className="h-12 w-full rounded-full bg-[var(--hm-tint)] pr-4 pl-12 text-[15px] outline-none placeholder:text-[var(--hm-ink-3)] focus:bg-paper-white focus:shadow-[0_0_0_2px_var(--color-carbon)]"
            />
          </form>

          <nav aria-label="Filter produce" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
            <Link href={hrefWith(sp, { category: undefined })} aria-current={!category ? "page" : undefined} className={chip(!category)}>
              All
            </Link>
            {GROUPS.map((g) => (
              <Link key={g.id} href={hrefWith(sp, { category: g.id })} aria-current={category === g.id ? "page" : undefined} className={chip(category === g.id)}>
                {g.label}
              </Link>
            ))}
          </nav>
        </div>

        {products.length === 0 ? (
          <div className="mt-6 rounded-[28px] bg-[var(--hm-tint)] px-6 py-16 text-center">
            <p className="text-[17px] font-semibold">{q ? `Nothing called "${q}" yet` : "Nothing here right now"}</p>
            <p className="mt-1.5 text-[15px] text-[var(--hm-ink-2)]">Try another word, or see everything we sell.</p>
            <Link href="/shop" className="mt-5 inline-flex h-11 items-center rounded-full bg-carbon px-5 text-[14px] font-semibold text-paper-white">
              Show everything
            </Link>
          </div>
        ) : grouped ? (
          <div className="mt-6 space-y-14">
            {groups.map((g) => (
              <section key={g.id} aria-labelledby={`group-${g.id}`}>
                <h2 id={`group-${g.id}`} className="hm-h3 text-[1.5rem]!">
                  {g.label}
                </h2>
                <Grid products={g.items.slice(0, PER_GROUP)} />
                {g.items.length > PER_GROUP && (
                  <Link href={hrefWith(sp, { category: g.id })} className="mt-7 flex h-13 items-center justify-center rounded-full bg-[var(--hm-tint)] px-8 text-[16px] font-semibold transition-colors hover:bg-[var(--hm-tint-2)] sm:mx-auto sm:w-fit">
                    See all {g.items.length} {g.label.toLowerCase()}
                  </Link>
                )}
              </section>
            ))}
          </div>
        ) : (
          <>
            <p className="mt-6 text-[14px] text-[var(--hm-ink-2)]" aria-live="polite">
              {products.length} {products.length === 1 ? "item" : "items"}
              {q ? ` for "${q}"` : ""}
            </p>
            <Grid products={products} />
          </>
        )}
      </div>

      {!user && <SignUpBand title="Found what you like?" body="Sign up, choose your day, and we'll bring it to your door." />}
    </div>
  );
}

function Grid({ products }: { products: Product[] }) {
  return (
    <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-4 lg:grid-cols-4 lg:gap-x-5">
      {products.map((p) => (
        <ProductCard key={p.id} product={toCardData(p)} />
      ))}
    </div>
  );
}
