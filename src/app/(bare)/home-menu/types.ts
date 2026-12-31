/** What the page needs to know about a catalogue item a recipe uses. */
export type MenuProduct = {
  slug: string;
  name: string;
  category: string;
  imageEmoji: string;
  cloudinaryPublicId: string | null;
};

export type MenuData = {
  signedIn: boolean;
  /** Keyed by slug. A recipe ingredient missing here is treated as "elsewhere". */
  products: Record<string, MenuProduct>;
  /** The served areas' names. */
  areas: string[];
  /** The days served areas get deliveries, in week order: "Thursday", "Friday"… */
  days: string[];
  /** The same as a phrase: "Thursday to Saturday". */
  dayWords: string;
  comingSoon: string[];
  /** Cheapest membership, per month. Null if no tier is configured. */
  memberFee: number | null;
};
