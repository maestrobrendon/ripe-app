import { Deck, type Slide } from "./deck";

/*
 * getbasket.ng/presentation: the design slides, full screen. Not linked from
 * the site and not for search engines. To change the slides, swap the pictures
 * in public/presentation and edit this list.
 */
const wide = { width: 2560, height: 1440 };
const feed = { width: 1936, height: 2416 };
const board = { width: 2400, height: 1350 };

const SLIDES: Slide[] = [
  { src: "/presentation/skip-the-market.webp", alt: "Poster: Skip the market. A woman with a pineapple on her head, on yellow.", ...wide },
  { src: "/presentation/fresh-every-week.webp", alt: "Poster: Fresh, every week. Wet green lettuce beside sky blue.", ...wide },
  { src: "/presentation/eat-more-fruit.webp", alt: "Poster: Eat more fruit. A close-up of watermelon.", ...wide },
  { src: "/presentation/we-went-to-market.webp", alt: "Poster: We went to market. A hand holding green bananas, on mint.", ...wide },
  { src: "/presentation/recipe-feed.webp", alt: "Instagram feed of nine recipe and cooking posts.", ...feed },
  { src: "/presentation/fruit-and-people-feed.webp", alt: "Instagram feed of nine fruit and people posts.", ...feed },
  { src: "/presentation/route-1-at-home.webp", alt: "Identity route 1, At home: logo, colours, type and kitchen photography.", ...board },
  { src: "/presentation/route-2-people-in-colour.webp", alt: "Identity route 2, People in colour: people holding fruit on flat brand colours.", ...board },
  { src: "/presentation/route-3-from-the-market.webp", alt: "Identity route 3, From the market: market women, tomatoes, orange and black.", ...board },
];

export default function PresentationPage() {
  return <Deck slides={SLIDES} />;
}
