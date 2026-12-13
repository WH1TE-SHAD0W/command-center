import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { getContainerRenderer } from "@astrojs/svelte/container-renderer";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { loadRenderers } from "astro:container";
import { afterEach, describe, expect, it } from "vitest";
import Index from "../src/pages/index.astro";
import { activeTheme, DEFAULT_THEME, themes } from "../src/themes";
import { NAV_KEYS } from "../src/themes/types";
import { stardate } from "../src/themes/zora/stardate";
import { env } from "./stubs/cloudflare-workers";

const src = fileURLToPath(new URL("../src", import.meta.url));

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? files(path) : [path];
  });
}
const outsideThemes = () =>
  files(src)
    .map((path) => ({ file: relative(src, path).replaceAll("\\", "/"), text: readFileSync(path, "utf8") }))
    .filter(({ file }) => !file.startsWith("themes/"));

const RAW_COLOUR = /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|oklch)\(|(color|background):\s*(white|black|red|green|blue|cyan|gold|gray|grey)\b/i;

/** The user-visible strings written into a component's markup. */
function literals(source: string): string[] {
  const markup = source
    .replace(/^---[\s\S]*?\n---/, "")
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/g, "")
    .replace(/<!--[\s\S]*?-->|\{\/\*[\s\S]*?\*\/\}/g, "");
  // Tags are emptied first, so braces and names inside them are not read as text.
  const bare = markup.replace(/<(\/?[\w:.-]+)(?:\{[^{}]*\}|"[^"]*"|[^<>{}"])*>/g, "<$1>");
  const text = bare.matchAll(/(?<![=-])[>}]([^<>{}]*\p{L}[^<>{}]*)(?=[<{])/gu);
  const attributes = markup.matchAll(/\s(?:aria-label|placeholder|title|alt)="([^"{}]*\p{L}[^"{}]*)"/gu);
  return [...text, ...attributes].map((match) => match[1].trim());
}

async function home() {
  env.API = { fetch: async () => Response.json({ ok: true }) } as unknown as Fetcher;
  return (await AstroContainer.create({ renderers: await loadRenderers([getContainerRenderer()]) })).renderToString(Index);
}
afterEach(() => {
  delete env.API;
});

describe("#92 theme layer", () => {
  it("THM-001 AC1: a theme folder supplies tokens, a lexicon, glyphs and a shell", () => {
    expect(files(join(src, "themes/zora")).map((f) => relative(join(src, "themes/zora"), f))).toEqual(
      expect.arrayContaining(["Shell.astro", "glyphs.ts", "lexicon.ts", "tokens.css", "index.ts"]),
    );
  });

  it("THM-001 AC2: a page is framed and worded by the active theme", async () => {
    const html = await home();
    const { lexicon } = activeTheme();
    expect(html).toContain(lexicon.agent);
    expect(html).toContain(lexicon.footer(lexicon.nav.bridge).replaceAll("'", "&#39;"));
  });

  it("THM-001 AC3: fonts come from @fontsource packages and nothing from an external host", () => {
    const shell = readFileSync(join(src, "themes/zora/Shell.astro"), "utf8");
    for (const font of ["space-grotesk", "inter", "jetbrains-mono", "exo-2"]) {
      expect(shell).toContain(`@fontsource/${font}/`);
    }
    for (const file of files(join(src, "themes"))) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(/(https?:)?\/\/[\w-]+\.\w/);
    }
  });

  it("THM-002 AC1: failures reach the page as values, worded by the theme", async () => {
    env.API = { fetch: async () => new Response("", { status: 503 }) } as unknown as Fetcher;
    const html = await (await AstroContainer.create({ renderers: await loadRenderers([getContainerRenderer()]) })).renderToString(Index);
    expect(html).toContain(activeTheme().lexicon.health.status(503));
  });

  it("THM-002 AC2: no raw colour or user-visible string outside a theme folder", () => {
    for (const { file, text } of outsideThemes()) {
      expect(text, file).not.toMatch(RAW_COLOUR);
      if (/\.(astro|svelte)$/.test(file)) expect(literals(text), file).toEqual([]);
    }
  });

  it("THM-002 AC2: the check catches a colour, a text and a labelled attribute", () => {
    expect("a { color: #fff }").toMatch(RAW_COLOUR);
    expect(literals('<p>Hello</p><input placeholder="Find" />')).toEqual(["Hello", "Find"]);
  });

  it("THM-003 AC1: pages reach a theme only through the registry", () => {
    for (const { file, text } of outsideThemes()) {
      expect(text, file).not.toMatch(/themes\/zora/);
    }
  });

  it("THM-003 AC2: pages render with only the default theme registered", async () => {
    expect(Object.keys(themes)).toEqual([DEFAULT_THEME]);
    expect(await home()).toContain('data-state="ok"');
  });

  it("THM-004 AC1: the Zora theme is the default", () => {
    expect(DEFAULT_THEME).toBe("zora");
  });

  it("THM-004 AC2: near-black field, cyan structure, gold highlights, red for faults", () => {
    const tokens = readFileSync(join(src, "themes/zora/tokens.css"), "utf8");
    for (const token of ["--bg: #09090b", "--cyan: #4fd8ff", "--gold: #f2c14e", "--error: #ff6b7a"]) {
      expect(tokens).toContain(token);
    }
  });

  it("THM-004 AC3: the theme calls the ship's intelligence Zora, in the header", async () => {
    expect(await home()).toMatch(/class="shell-brand"[^>]*>Zora</);
  });

  it("THM-006 AC1, AC2, AC3: flat layers, reduced motion respected, a phone layout", () => {
    const tokens = readFileSync(join(src, "themes/zora/tokens.css"), "utf8");
    const shell = readFileSync(join(src, "themes/zora/Shell.astro"), "utf8");
    expect(shell + tokens).not.toMatch(/perspective|rotate3d|translateZ/);
    expect(tokens).toMatch(/prefers-reduced-motion: reduce[\s\S]*animation: none/);
    expect(shell).toMatch(/@media \(max-width: 40rem\)/);
  });

  it("THM-008 AC1, AC3: starship terms in order, and only existing pages are linked", async () => {
    const { nav } = activeTheme().lexicon;
    expect(NAV_KEYS.map((key) => nav[key])).toEqual([
      "Bridge",
      "Routines",
      "Captain's Record",
      "Evening Log",
      "Replicator",
      "Systems",
      "Tasks",
      "Star Chart",
    ]);
    const html = await home();
    expect(html).toContain('href="/"');
    expect(html).not.toContain(nav.starChart);
  });

  it("THM-008 AC2, AC4: the stardate stands next to the real UTC date and time", async () => {
    expect(stardate(new Date("2026-01-01T00:00:00Z"))).toBe("80000.0");
    expect(stardate(new Date("2026-11-30T12:00:00Z"))).toBe("80913.7");
    expect(await home()).toMatch(/\d{5}\.\d · \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC/);
  });
});
