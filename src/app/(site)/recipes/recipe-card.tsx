import Image from "next/image";
import Link from "next/link";
import { Clock } from "@/app/(bare)/home-menu/parts/shared";
import type { RecipeCardView } from "./recipe-data";
import { SaveRecipeButton } from "./save-recipe-button";

/**
 * A menu recipe as a card that opens its page: the photo, how long it takes,
 * its name, and how much of it we bring.
 */
export function RecipeCard({
  recipe,
  priority = false,
  save,
}: {
  recipe: RecipeCardView;
  priority?: boolean;
  /** Show the save heart (signed-in pages). */
  save?: { saved: boolean; signedIn: boolean };
}) {
  const card = (
    <Link
      href={`/recipes/${recipe.slug}`}
      className="group hm-photo flex h-full flex-col overflow-hidden rounded-[26px] bg-[var(--hm-tint)] transition-shadow duration-(--dur-base) hover:shadow-[0_18px_40px_-24px_rgb(0_0_0/0.35)]"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden">
        <Image
          src={recipe.image}
          alt={recipe.alt}
          fill
          priority={priority}
          sizes="(min-width: 1024px) 340px, (min-width: 640px) 50vw, 100vw"
          className="object-cover transition-transform duration-(--dur-slower) group-hover:scale-[1.03]"
        />
        <span className="absolute top-3 left-3 inline-flex h-8 items-center gap-1.5 rounded-full bg-paper-white/92 px-3 text-[13px] font-semibold backdrop-blur-sm">
          <Clock className="h-4 w-4" />
          {recipe.minutes} min
        </span>
      </div>
      <div className="flex flex-1 flex-col justify-between gap-2 p-5">
        <h3 className="text-[18px] leading-snug font-semibold tracking-[-0.02em] group-hover:underline">{recipe.title}</h3>
        <p className="text-[14px] text-[var(--hm-ink-2)]">
          We bring {recipe.fromBasket} of the {recipe.total} things in it
        </p>
      </div>
    </Link>
  );
  if (!save || !recipe.id) return card;
  return (
    <div className="relative h-full [&>a]:h-full">
      {card}
      <div className="absolute top-1 right-1">
        <SaveRecipeButton recipeId={recipe.id} initialSaved={save.saved} signedIn={save.signedIn} />
      </div>
    </div>
  );
}
