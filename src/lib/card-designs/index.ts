import { classic } from "./classic";
import { crest } from "./crest";
import { GOLD, type Design, type DesignId } from "./pen";
import { portrait } from "./portrait";
import { stripes } from "./stripes";

export { DESIGN_IDS, isDesignId, type CardFace, type DesignId, type FaceSchool } from "./pen";

export const DESIGNS: Record<DesignId, Design> = { classic, portrait, crest, stripes };

/** The plain fills behind the house colours a school picks on its website (website-sections.ts). */
const HOUSE_HEX: Record<string, string> = {
  gold: GOLD,
  blue: "#1E4FB8",
  red: "#B42318",
  green: "#1B7F44",
  purple: "#6D28D9",
  orange: "#C2410C",
  black: "#13202F",
};

/**
 * The colours for a card's house stripes: the school's own houses when it has two or more,
 * otherwise the school colour with gold, blue and red.
 */
export function houseColours(houses: { colour: string }[] | null | undefined, brand: string): string[] {
  const own = (houses ?? []).map((h) => (h.colour === "brand" ? brand : HOUSE_HEX[h.colour])).filter(Boolean);
  return own.length >= 2 ? own : [brand, GOLD, HOUSE_HEX.blue, HOUSE_HEX.red];
}
