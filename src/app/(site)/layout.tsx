import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { UrlToast } from "@/components/url-toast";
import "../globals.css";
import { fontVariables } from "@/brand/fonts";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/site";
import { getCurrentUser } from "@/lib/session";
import { getActiveZone } from "@/lib/zone";
import { readCart } from "@/lib/cart";
import { zoneForUser } from "@/lib/delivery";
import { CartProvider } from "@/components/cart-provider";
import { ZoneProvider } from "@/components/zone-gate";
import { SiteHeader } from "@/components/site-header";
import { MarketingFooter } from "@/components/marketing/marketing-footer";
import { CartDrawer } from "@/components/cart-drawer";
import { AnnouncementBar } from "@/components/announcement-bar";
import { SiteSettingsProvider } from "@/components/site-settings-provider";
import { getSiteSettings } from "@/lib/site-settings";
import { PrimaryMobileNav } from "@/components/primary-mobile-nav";
import { MotionProvider } from "@/components/motion-provider";
import { KachiBubble } from "@/components/kachi/kachi-bubble";
import { Analytics } from "@vercel/analytics/next";
import { AnalyticsProvider } from "@/components/analytics/analytics-provider";
import { OfflineBanner } from "@/components/offline-banner";
import { AppSetup } from "@/components/app/app-setup";
import { QuickQuestions } from "@/components/welcome/quick-questions";
import { isNewAccount } from "@/lib/new-account";

/**
 * Basket offers itself as an installable app only to signed-in customers:
 * visitors get no manifest, so browsers don't suggest installing it before
 * there's an account.
 */
export async function generateMetadata(): Promise<Metadata> {
  const user = await getCurrentUser();
  return {
    title: `${SITE_NAME} — ${SITE_TAGLINE}`,
    description:
      "Fruit and vegetables from trusted farmers, checked by hand and delivered across Lagos. Built around the recipes you want to cook.",
    ...(user
      ? {
          manifest: "/app.webmanifest",
          // Installed on an iPhone's home screen, Basket opens full screen under its own name.
          appleWebApp: { capable: true, title: "BasketNG", statusBarStyle: "default" as const },
        }
      : {}),
  };
}

export const viewport: Viewport = { themeColor: "#ffffff" };

/**
 * Root layout for every page with the shop chrome. The homepage and sign-up
 * draw their own, under (bare)/layout.tsx, which explains why the two are
 * separate root layouts.
 */
export default async function SiteRootLayout({ children }: { children: React.ReactNode }) {
  const [user, cart, zone, settings] = await Promise.all([getCurrentUser(), readCart(), getActiveZone(), getSiteSettings()]);
  // A customer's area comes from their address, not the guest cookie.
  const zoneName = user ? ((await zoneForUser(user.id))?.name ?? user.deliveryZone?.name ?? null) : (zone?.name ?? null);

  return (
    <html lang="en" className={`${fontVariables} h-full antialiased`}>
      {/* Guests have no bottom menu, so nothing fixed to the bottom of the
          screen needs to clear one: --mobile-nav-h is zero for them. */}
      <body className="flex min-h-full flex-col" style={user ? undefined : ({ "--mobile-nav-h": "0px" } as React.CSSProperties)}>
        <MotionProvider>
          <SiteSettingsProvider settings={settings}>
          <ZoneProvider initialZoneName={zoneName}>
            <CartProvider initial={cart}>
                {/* One-off messages carried in the address (?paid=1 and the like). */}
                <Suspense fallback={null}>
                  <UrlToast />
                </Suspense>
                {/* The "Freshly selected..." banner is marketing for guests only. */}
                {!user && <AnnouncementBar />}
                <SiteHeader signedIn={Boolean(user)} />
                <OfflineBanner />
                {/* A signed-in visitor always gets the floating dock below,
                    whose real footprint is --dock-clearance (pb-dock zeroes
                    it on desktop, where the dock is a left rail instead of a
                    bottom bar). A guest has no bottom menu to clear. */}
                <main className={user ? "flex-1 pb-dock lg:pl-60" : "flex-1"}>
                  {children}
                </main>
                {/* Signed-in users get every former footer link from Account →
                    Help and info instead; a footer under the bottom nav read like
                    a website, not the app (Basket vs. Cart addendum, Section 6). */}
                {!user && <MarketingFooter />}
                {!user && <CartDrawer />}
                <PrimaryMobileNav signedIn={Boolean(user)} />
                {/* Kachi in the corner of every page: the visitors' guide, or
                    for signed-in customers the real Kachi, who can change things. */}
                <KachiBubble signedIn={Boolean(user)} />
                {/* Kachi's offer to install Basket as an app, and app notifications. */}
                {user && <AppSetup ask={!isNewAccount(user)} />}
                {/* What sign-up no longer asks: three skippable questions, half a minute in. */}
                {user && !user.onboardingCompleted && <QuickQuestions userId={user.id} goalKnown={Boolean(user.preferences?.primaryGoal)} areaKnown={Boolean(zoneName)} />}
            </CartProvider>
          </ZoneProvider>
          </SiteSettingsProvider>
        </MotionProvider>
        {/* Vercel Web Analytics: page views only, no cookies. Never on the admin host. */}
        <Analytics />
        {/* PostHog: behaviour, at the level each visitor chose (components/analytics). */}
        <AnalyticsProvider
          dockAware={Boolean(user)}
          user={user ? { id: user.id, name: user.name, email: user.email, member: Boolean(user.subscriptionTierId), tier: user.subscriptionTier?.name ?? null } : null}
        />
      </body>
    </html>
  );
}
