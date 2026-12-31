"use client";

import { SmoothScroll } from "../home-next/parts/runtime";
import { MarketingNav } from "@/components/marketing/marketing-nav";
import { MarketingFooter } from "@/components/marketing/marketing-footer";
import { Hero } from "./parts/hero";
import { Menu } from "./parts/menu";
import { How } from "./parts/how";
import { Faq, Closing } from "./parts/closing";
import type { MenuData } from "./types";

/**
 * Five short sections: what Basket is and the button to join, how it works
 * in three pictures, a few recipes, the questions people ask, and the button
 * again. Someone who has never heard of us should know what to do in ten
 * seconds, so anything new here has to earn its place by replacing something.
 */
export function HomeMenu({ data }: { data: MenuData }) {
  return (
    <SmoothScroll>
      <div className="hm">
        <MarketingNav variant="home" signedIn={data.signedIn} />
        <main>
          <Hero signedIn={data.signedIn} />
          <How days={data.days} dayWords={data.dayWords} signedIn={data.signedIn} />
          <Menu products={data.products} signedIn={data.signedIn} />
          <Faq areas={data.areas} dayWords={data.dayWords} comingSoon={data.comingSoon} memberFee={data.memberFee} />
          <Closing signedIn={data.signedIn} />
        </main>
        <MarketingFooter />
      </div>
    </SmoothScroll>
  );
}
