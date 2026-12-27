import { Deck, type Slide } from "./deck";
import skipTheMarket from "./slides/skip-the-market.webp";
import freshEveryWeek from "./slides/fresh-every-week.webp";
import eatMoreFruit from "./slides/eat-more-fruit.webp";
import weWentToMarket from "./slides/we-went-to-market.webp";
import recipeFeed from "./slides/recipe-feed.webp";
import fruitAndPeopleFeed from "./slides/fruit-and-people-feed.webp";
import route1AtHome from "./slides/route-1-at-home.webp";
import route2PeopleInColour from "./slides/route-2-people-in-colour.webp";
import route3FromTheMarket from "./slides/route-3-from-the-market.webp";

/*
 * getbasket.ng/presentation: the design slides, full screen. Not linked from
 * the site and not for search engines. To change the slides, swap the pictures
 * in ./slides and edit this list.
 */
const SLIDES: Slide[] = [
  { src: skipTheMarket, alt: "Poster: Skip the market. A woman with a pineapple on her head, on yellow." },
  { src: freshEveryWeek, alt: "Poster: Fresh, every week. Wet green lettuce beside sky blue." },
  { src: eatMoreFruit, alt: "Poster: Eat more fruit. A close-up of watermelon." },
  { src: weWentToMarket, alt: "Poster: We went to market. A hand holding green bananas, on mint." },
  { src: recipeFeed, alt: "Instagram feed of nine recipe and cooking posts." },
  { src: fruitAndPeopleFeed, alt: "Instagram feed of nine fruit and people posts." },
  { src: route1AtHome, alt: "Identity route 1, At home: logo, colours, type and kitchen photography." },
  { src: route2PeopleInColour, alt: "Identity route 2, People in colour: people holding fruit on flat brand colours." },
  { src: route3FromTheMarket, alt: "Identity route 3, From the market: market women, tomatoes, orange and black." },
];

export default function PresentationPage() {
  return <Deck slides={SLIDES} />;
}
