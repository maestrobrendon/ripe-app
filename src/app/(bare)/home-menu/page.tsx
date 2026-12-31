import type { Metadata } from "next";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";
import { DELIVERY_DAY_LABEL } from "@/lib/format";
import { daysPhrase, inWeekOrder } from "@/lib/delivery-labels";
import { HomeMenu } from "./home-menu";
import { getGuestMenu, getMenuSlugs } from "@/lib/menu";
import { MenuProvider } from "@/components/menu-provider";
import type { MenuData, MenuProduct } from "./types";

/*
 * This is the homepage. src/app/(bare)/page.tsx renders it at "/", and src/proxy.ts
 * sends /home-menu there so the page lives at one address.
 */
import "../home-next/home-next.css";
import "./home-menu.css";

export const metadata: Metadata = {
  title: "BasketNG. Fresh fruit and veg, delivered every week in Lagos.",
  description:
    "Pick your fruit and vegetables and your day, and it keeps coming, with recipes so you actually eat it. Delivered across Lagos. Pay when you confirm, by card, transfer or USSD.",
};

/**
 * Everything the homepage shows that's the same for every visitor: the menu,
 * its produce, the areas and the cheapest plan. Kept for five minutes, so a
 * visit isn't waiting on several database round trips; an edit in the admin shows within five minutes.
 */
const homepageCatalogue = unstable_cache(
  async () => {
    const [menu, menuSlugs] = await Promise.all([getGuestMenu(), getMenuSlugs()]);
    const [products, zones, tier] = await Promise.all([
      prisma.product.findMany({
        where: { slug: { in: menuSlugs } },
        select: { slug: true, name: true, category: true, imageEmoji: true, cloudinaryPublicId: true },
      }),
      prisma.deliveryZone.findMany({
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: { name: true, isServed: true, deliveryDays: true },
      }),
      prisma.subscriptionTier.findFirst({ orderBy: { monthlyFee: "asc" }, select: { monthlyFee: true } }),
    ]);
    return { menu, products, zones, tier };
  },
  ["homepage-catalogue-2"],
  { revalidate: 300 },
);

export default async function HomeMenuPage() {
  // Who's visiting is read fresh every time; the catalogue comes from the cache.
  const [user, { menu, products, zones, tier }] = await Promise.all([getCurrentUser(), homepageCatalogue()]);

  const served = zones.filter((z) => z.isServed);
  const days = inWeekOrder([...new Set(served.flatMap((z) => z.deliveryDays))]);

  const data: MenuData = {
    signedIn: Boolean(user),
    products: Object.fromEntries(products.map((p): [string, MenuProduct] => [p.slug, p])),
    areas: served.map((z) => z.name),
    days: days.map((d) => DELIVERY_DAY_LABEL[d] ?? d),
    dayWords: daysPhrase(days),
    comingSoon: zones.filter((z) => !z.isServed).map((z) => z.name),
    memberFee: tier?.monthlyFee ?? null,
  };

  // The hero's entrance is CSS (home-menu.css), so nothing is hidden before
  // the first paint and nothing waits on a script to be shown.
  return (
    <MenuProvider menu={menu}>
      <HomeMenu data={data} />
    </MenuProvider>
  );
}
