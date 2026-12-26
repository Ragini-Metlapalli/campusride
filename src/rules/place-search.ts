import { z } from "zod";
import { settings } from "@/settings";
import type { Place } from "./places";

/** A place to choose from. The address tells apart places that have the same name. */
export type Suggestion = Place & { address: string };

const { minLetters } = settings.placeSearch;
const tooShort = `Type at least ${minLetters} letters.`;

/** Typed text that is worth a search. The place field starts searching when it fits, and the server checks it again. */
export const searchText = z
  .string(tooShort)
  .trim()
  .max(settings.text.maxPlaceName, "That’s too long. Try just the name of the place.")
  // The vowel signs of Indian scripts (\p{M}) count as letters, too. Otherwise, a short name such as
  // "ಊಟಿ", which is Ooty, would never be long enough.
  .refine((text) => (text.match(/[\p{L}\p{M}\p{N}]/gu)?.length ?? 0) >= minLetters, tooShort);
