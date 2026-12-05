import { getContainerRenderer } from "@astrojs/svelte/container-renderer";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { loadRenderers } from "astro:container";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import type { Recipe } from "../src/lib/kitchen";
import RecipePage from "../src/pages/kitchen/[id].astro";
import { env } from "./stubs/cloudflare-workers";

// Synthetic recipes only (the repository is public). Names and steps are invented.
const recipe = (extra: Partial<Recipe> = {}): Recipe => ({
  id: "r1",
  name: "Synthetic Stew",
  type: "main",
  servings: 4,
  tags: [],
  variant: "",
  sourceUrl: null,
  archivedAt: null,
  ingredients: [],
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

describe("KIT-018 the recipe page shows the preparation steps", () => {
  it("KIT-018 AC1: shows the steps as an ordered list, in the order given", async () => {
    const { html, status } = await page(
      recipe({ steps: ["Synthetic step one.", "Synthetic step two.", "Synthetic step three."] }),
    );
    expect(status).toBe(200);
    expect(html).toContain("<ol");
    // Astro adds scoping attributes to each element, so match the tag name and any attributes.
    const items = [...html.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((match) => match[1].trim());
    expect(items).toEqual(["Synthetic step one.", "Synthetic step two.", "Synthetic step three."]);
  });

  it("KIT-018 AC1: a recipe with no steps shows no steps list", async () => {
    const { html, status } = await page(recipe({ steps: null }));
    expect(status).toBe(200);
    expect(html).toContain("Synthetic Stew");
    expect(html).not.toContain("<ol");
    expect(html).not.toContain("Method");
  });

  it("KIT-018 AC1: a recipe with an empty steps list shows no steps list", async () => {
    const { html } = await page(recipe({ steps: [] }));
    expect(html).not.toContain("<ol");
  });

  it("KIT-018 AC2: source check, the steps markup has no raw-HTML sink", () => {
    const source = readFileSync(
      fileURLToPath(new URL("../src/pages/kitchen/[id].astro", import.meta.url)),
      "utf8",
    );
    expect(source).not.toMatch(/set:html|@html|innerHTML|insertAdjacentHTML/);
  });

  it("KIT-018 AC2: renders a hostile step as escaped text", async () => {
    const { html } = await page(recipe({ steps: ['<img src=x onerror=1>', 'Stir "gently" <script>'] }));
    // Astro's own inline scripts are on the page, so look only inside the list items.
    const items = [...html.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((match) => match[1]);
    expect(items).toHaveLength(2);
    for (const item of items) expect(item).not.toContain("<");
    expect(html).toContain("&lt;img src=x onerror=1&gt;");
    expect(html).toContain("&lt;script&gt;");
  });
});
