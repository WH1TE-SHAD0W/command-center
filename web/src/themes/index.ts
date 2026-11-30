import type { Theme } from "./types";
import { zora } from "./zora";

/** The theme registry: adding a theme is a folder plus one entry here (THM-003). */
export const themes: Record<string, Theme> = { zora };

export const DEFAULT_THEME = "zora";

export const activeTheme = (): Theme => themes[DEFAULT_THEME];
