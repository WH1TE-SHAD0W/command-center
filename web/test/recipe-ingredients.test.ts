import { getContainerRenderer } from "@astrojs/svelte/container-renderer";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { loadRenderers } from "astro:container";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import type { Recipe } from "../src/lib/kitchen";
import RecipePage from "../src/pages/kitchen/[id].astro";
import { env } from "./stubs/cloudflare-workers";

// Synthetic recipes only (the repository is public). Names and hosts are invented.
const recipe = (extra: Partial<Recipe> = {}): Recipe => ({
  id: "r1",
  name: "Synthetic Stew",
  type: "main",
  servings: 4,
  tags: [],
  variant: "",
  sourceUrl: null,
  archivedAt: null,
  ingredients: [
    { name: "Synthetic beans", amount: 400, unit: "g", note: null },
    { name: "Synthetic onion", amount: 2, unit: "pcs", note: "finely chopped" },
    { name: "Synthetic salt", amount: null, unit: null, note: "to taste" },
  ],
  steps: null,
  photos: [],
  ...extra,
});

async function page(body: Recipe) {
  env.API = {
    fetch: async () => Response.json(body),
  } as unknown as Fetcher;
  const renderers = await loadRenderers([getContainerRenderer()]);
  const container = await AstroContainer.create({ renderers });
  const response = await container.renderToResponse(RecipePage, {
    request: new Request("https://app.test/kitchen/r1"),
    params: { id: "r1" },
  });
  return { html: await response.text(), status: response.status };
}

afterEach(() => {
  delete env.API;
});

describe("KIT-017 the recipe page shows the ingredients table", () => {
  it("KIT-017 AC1: shows each ingredient's amount, unit, name and note in a table, in order", async () => {
    const { html, status } = await page(recipe());
    expect(status).toBe(200);
    expect(html).toContain("<table");
    for (const heading of ["Amount", "Unit", "Name", "Note"]) {
      expect(html).toContain(`>${heading}<`);
    }
    // Astro adds scoping attributes to each element, so match the tag name and any attributes.
    const rows = [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map((match) => match[1]);
    // The first <tr> is the header row; the rest are the ingredients in the order given.
    const body = rows.slice(1).map((row) =>
      [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((cell) => cell[1].trim()),
    );
    expect(body).toEqual([
      ["400", "g", "Synthetic beans", ""],
      ["2", "pcs", "Synthetic onion", "finely chopped"],
      ["", "", "Synthetic salt", "to taste"],
    ]);
  });

  it("KIT-017 AC1: shows no mass total and no stock verification footer", async () => {
    const { html } = await page(recipe());
    expect(html).not.toMatch(/mass total/i);
    expect(html).not.toMatch(/stock verified/i);
    expect(html).not.toMatch(/\bkg\b/i);
  });

  it("KIT-017 AC1: a recipe with no ingredients shows no table", async () => {
    const { html, status } = await page(recipe({ ingredients: [] }));
    expect(status).toBe(200);
    expect(html).toContain("Synthetic Stew");
    expect(html).not.toContain("<table");
    expect(html).not.toContain("Bill of materials");
  });

  it("KIT-017 AC1: the table sits under the overview panel", async () => {
    const { html } = await page(recipe());
    const overview = html.indexOf('class="overview"');
    const table = html.indexOf("<table");
    expect(overview).toBeGreaterThan(-1);
    expect(table).toBeGreaterThan(overview);
  });

  // Source check (labelled): the table markup escapes user content and uses no raw-HTML sink.
  // It is not a rendering test; the rendered escaping is checked below.
  it("KIT-017 AC2: source check, the ingredients markup has no raw-HTML sink", () => {
    const source = readFileSync(
      fileURLToPath(new URL("../src/pages/kitchen/[id].astro", import.meta.url)),
      "utf8",
    );
    expect(source).not.toMatch(/set:html|@html|innerHTML|insertAdjacentHTML/);
  });

  it("KIT-017 AC2: renders a hostile ingredient name and note as escaped text", async () => {
    const { html } = await page(
      recipe({
        ingredients: [
          { name: "<img src=x onerror=1>", amount: 1, unit: "<b>", note: '"quoted" <script>' },
        ],
      }),
    );
    expect(html).not.toMatch(/<img\b/);
    // Astro's own inline scripts are on the page now (KIT-019), so look only inside the table cells.
    const cells = [...html.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map((match) => match[1]);
    for (const cell of cells) expect(cell).not.toContain("<");
    expect(html).not.toMatch(/<b>/);
    expect(html).toContain("&lt;img src=x onerror=1&gt;");
    expect(html).toContain("&lt;script&gt;");
  });

  // NOTE: the phone layout is NOT tested here. The table scrolls sideways inside its wrapper on a
  // narrow screen; this needs a manual check on a phone-sized viewport.
});
