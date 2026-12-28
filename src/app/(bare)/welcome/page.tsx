import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";
import { dayName, inWeekOrder } from "@/lib/delivery-labels";
import { HowItWorks } from "@/components/welcome/how-it-works";

// Straight after sign-up: a bare page (see src/proxy.ts) in the homepage's look.
import "../home-menu/home-menu.css";

export const metadata = { title: "How it works. BasketNG" };

/** How Basket works, played once after sign-up. It's under Me > Help to watch again. */
export default async function WelcomePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [zones, items] = await Promise.all([
    prisma.deliveryZone.findMany({ where: { isServed: true }, select: { deliveryDays: true } }),
    prisma.basketItem.count({ where: { basket: { userId: user.id } } }),
  ]);
  const days = inWeekOrder([...new Set(zones.flatMap((z) => z.deliveryDays))]).map(dayName);

  // Signed up from a recipe, or with a cart: there's already something to look at.
  return <HowItWorks days={days} startHref={items ? "/basket" : "/shop"} startLabel={items ? "See my basket" : "Fill my basket"} skipHref={items ? "/basket" : "/shop"} />;
}
