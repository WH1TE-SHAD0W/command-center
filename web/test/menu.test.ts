import { getContainerRenderer } from "@astrojs/svelte/container-renderer";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { loadRenderers } from "astro:container";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { groupByCourse, type Dish } from "../src/lib/kitchen";
import Menu from "../src/pages/kitchen/index.astro";
import { env } from "./stubs/cloudflare-workers";

// Synthetic dishes only (the repository is public).
const dish = (id: string, name: string, type: string, extra: Partial<Dish> = {}): Dish => ({
  id,
  name,
  type,
  servings: null,
  tags: [],
  ...extra,
});
const DISHES = [
  dish("m1", "Synthetic Halušky", "main", { servings: 3, tags: ["sunday-dish"] }),
  dish("s1", "Synthetic Broth", "soup"),
];

async function menu(path = "/kitchen", respond?: (url: URL) => Response) {
  const urls: URL[] = [];
  env.API = {
    fetch: async (input: string) => {
      const url = new URL(input);
      urls.push(url);
      return respond ? respond(url) : Response.json({ recipes: url.searchParams.has("q") ? [DISHES[0]] : DISHES });
    },
  } as unknown as Fetcher;
  const renderers = await loadRenderers([getContainerRenderer()]);
  const container = await AstroContainer.create({ renderers });
  const html = await container.renderToString(Menu, { request: new Request(`https://app.test${path}`) });
  return { html, urls };
}
afterEach(() => {
  delete env.API;
});

describe("#25 menu page", () => {
  it("KIT-013 AC1: groups by type in menu order and hides empty groups", () => {
    expect(groupByCourse(DISHES).map((g) => g.type)).toEqual(["soup", "main"]);
    expect(groupByCourse([])).toEqual([]);
  });

  it("KIT-013 AC2: shows name, servings and tags, and links to the recipe", async () => {
    const { html } = await menu();
    expect(html).toContain("Synthetic Halušky");
    expect(html).toContain("serves 3");
    expect(html).toContain("sunday dish");
    expect(html).toContain('href="/kitchen/m1"');
    expect(html.indexOf("Synthetic Broth")).toBeLessThan(html.indexOf("Synthetic Halušky"));
  });

  it("KIT-013 AC3: the search box sends the query to the API's search", async () => {
    const { html, urls } = await menu("/kitchen?q=halusky");
    expect(urls.map((u) => u.searchParams.get("q"))).toEqual([null, "halusky"]);
    expect(html).toContain("Synthetic Halušky");
    expect(html).not.toContain("Synthetic Broth");
  });

  it("KIT-013 AC4: has a one-column phone layout and escapes user content", async () => {
    const source = readFileSync(fileURLToPath(new URL("../src/pages/kitchen/index.astro", import.meta.url)), "utf8");
    expect(source).toMatch(/@media \(max-width: 820px\)/);
    expect(source).not.toMatch(/set:html|@html|innerHTML/);
    const { html } = await menu("/kitchen", () =>
      Response.json({ recipes: [dish("x", "<img src=x>", "main")] }),
    );
    expect(html).not.toContain("<img src=x>");
  });

  it("KIT-013 AC5: shows the dish count and filters by course", async () => {
    const { html } = await menu("/kitchen?course=soup");
    expect(html).toContain("2 programs");
    expect(html).toContain("Synthetic Broth");
    expect(html).not.toContain("Synthetic Halušky");
  });

  it("KIT-013 AC6: says when there are no dishes or no match", async () => {
    const none = await menu("/kitchen", () => Response.json({ recipes: [] }));
    expect(none.html).toContain('data-state="empty"');
    expect(none.html).toContain("No dishes in the replicator yet.");
    const unsearchable = await menu("/kitchen?q=!!", (url) =>
      url.searchParams.has("q") ? new Response("", { status: 400 }) : Response.json({ recipes: DISHES }),
    );
    expect(unsearchable.html).toContain("No dishes match.");
  });

  it("KIT-013 AC6: shows an error without the API's details", async () => {
    const failed = await menu("/kitchen", () => new Response("synthetic internal detail", { status: 500 }));
    expect(failed.html).toContain('data-state="error"');
    expect(failed.html).not.toContain("synthetic internal detail");
    const down = await menu("/kitchen", () => {
      throw new Error("synthetic binding failure");
    });
    expect(down.html).toContain("The API could not be reached.");
    expect(down.html).not.toContain("synthetic binding failure");
  });
});
