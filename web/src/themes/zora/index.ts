import type { Theme } from "../types";
import { glyphs } from "./glyphs";
import { lexicon } from "./lexicon";
import Shell from "./Shell.astro";
import { stardate } from "./stardate";

export const zora: Theme = { lexicon, glyphs, Shell, stardate };
