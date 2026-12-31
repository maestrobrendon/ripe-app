import type { NextConfig } from "next";

/*
 * Baseline security headers for the customer site. The admin host gets its
 * own, stricter set (nonce CSP, no-store, noindex) from src/proxy.ts.
 * Geolocation stays allowed for this origin (sign-up's "Use my location"), and
 * the microphone (voice notes to Kachi).
 */
const SECURITY_HEADERS = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(self), payment=(), usb=(), serial=(), bluetooth=(), geolocation=(self), interest-cohort=()",
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // PostHog's endpoints end in a slash; don't redirect them.
  skipTrailingSlashRedirect: true,
  // One 404 for addresses the site doesn't have (src/app/global-not-found.tsx): the
  // app has two root layouts, so there's no single layout to build it from.
  experimental: { globalNotFound: true },
  // Analytics through our own domain, so ad blockers don't drop it (see components/analytics).
  async rewrites() {
    return [
      { source: "/ingest/static/:path*", destination: "https://us-assets.i.posthog.com/static/:path*" },
      { source: "/ingest/array/:path*", destination: "https://us-assets.i.posthog.com/array/:path*" },
      { source: "/ingest/:path*", destination: "https://us.i.posthog.com/:path*" },
    ];
  },
  async headers() {
    // Not on the admin host: src/proxy.ts gives it a stricter set of its own.
    const adminHost = process.env.ADMIN_HOST?.trim().toLowerCase();
    return [
      {
        source: "/:path*",
        ...(adminHost ? { missing: [{ type: "host" as const, value: adminHost.split(":")[0] }] } : {}),
        headers: SECURITY_HEADERS,
      },
      // The service worker (app notifications) must never be cached, or an update could take days to reach phones.
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  // The old storefront collections now live on one page, /shop, as filters.
  // Fresh Cuts is discontinued; its address lands on the full list.
  // The old vercel.app addresses send everyone to getbasket.ng, path kept.
  async redirects() {
    return [
      ...[
        ["getbasket.vercel.app", "https://www.getbasket.ng"],
        ["ripeapp.vercel.app", "https://www.getbasket.ng"],
        ["getbasket-admin.vercel.app", "https://admin.getbasket.ng"],
      ].map(([host, to]) => ({
        source: "/:path*",
        has: [{ type: "host" as const, value: host }],
        destination: `${to}/:path*`,
        permanent: true,
      })),
      { source: "/fruits", destination: "/shop?category=FRUIT", permanent: true },
      { source: "/boxes-baskets", destination: "/shop?category=BOX_BUNDLE", permanent: true },
      { source: "/fresh-cuts", destination: "/shop", permanent: true },
      { source: "/pricing", destination: "/subscribe", permanent: true },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: "/dusynu0kv/**",
      },
    ],
  },
};

export default nextConfig;
