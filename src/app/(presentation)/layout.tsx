import type { Metadata, Viewport } from "next";
import "../globals.css";
import { fontVariables } from "@/brand/fonts";

export const metadata: Metadata = { title: "Basket. Presentation", robots: { index: false, follow: false } };

export const viewport: Viewport = { themeColor: "#ffffff" };

/** Root layout for the design presentation: no shop chrome, no Kachi, nothing over the slides. */
export default function PresentationRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fontVariables} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
