import { getContainerRenderer } from "@astrojs/svelte/container-renderer";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { loadRenderers } from "astro:container";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { type Recipe, sourceLink } from "../src/lib/kitchen";
import RecipePage from "../src/pages/kitchen/[id].astro";
import { env } from "./stubs/cloudflare-workers";

// Synthetic recipes only (the repository is public). Keys and hosts are invented.
const recipe = (extra: Partial<Recipe> = {}): Recipe => ({
  id: "r1",
  name: "Synthetic Stew",
  type: "main",
  servings: 4,
  tags: ["sunday-dish"],
  variant: "",
  sourceUrl: "https://recipes.example.test/synthetic-stew",
  archivedAt: null,
  ingredients: [],
  steps: null,
  photos: [],
  ...extra,
});

const photo = (id: string, createdAt: string) => ({
  id,
  r2Key: `kitchen/synthetic-${id}.jpg`,
  createdAt,
});

async function page(
  body: Recipe | null | "unreachable" | { status: number; text: string },
  path = "/kitchen/r1",
  id = "r1",
) {
  const urls: URL[] = [];
  env.API = {
    fetch: async (input: string) => {
      urls.push(new URL(input));
      if (body === "unreachable") throw new Error("synthetic binding failure");
      if (body && "status" in body) return new Response(body.text, { status: body.status });
      if (body === null) return new Response("", { status: 404 });
      return Response.json(body);
    },
  } as unknown as Fetcher;
  const renderers = await loadRenderers([getContainerRenderer()]);
  const container = await AstroContainer.create({ renderers });
  const response = await container.renderToResponse(RecipePage, {
    request: new Request(`https://app.test${path}`),
    params: { id },
  });
  return { html: await response.text(), status: response.status, urls };
}

afterEach(() => {
  delete env.API;
});

describe("#26 recipe page", () => {
  it("KIT-014 AC1: shows the name, variant, type, servings, tags and a source link", async () => {
    const { html, status } = await page(recipe({ variant: "vegetarian" }));
    expect(status).toBe(200);
    expect(html).toContain("Synthetic Stew");
    expect(html).toContain("Variant · vegetarian");
    expect(html).toContain("Mains");
    expect(html).toContain("Servings");
    expect(html).toContain(">4<");
    expect(html).toContain("sunday dish");
    expect(html).toContain('href="https://recipes.example.test/synthetic-stew"');
    expect(html).toContain(">recipes.example.test<");
    expect(html).toMatch(/target="_blank"[^>]*rel="noopener noreferrer"|rel="noopener noreferrer"[^>]*target="_blank"/);
  });

  it("KIT-014 AC1: shows no variant, servings or source when they are not set", async () => {
    const { html } = await page(recipe({ servings: null, sourceUrl: null, variant: "" }));
    expect(html).not.toContain("Variant ·");
    expect(html).not.toContain("Servings");
    expect(html).not.toContain("Source");
  });

  it("KIT-014 AC1: a recipe with steps and one without both render the overview", async () => {
    const withSteps = await page(recipe({ steps: ["Synthetic step one."] }));
    const without = await page(recipe({ steps: null }));
    expect(withSteps.status).toBe(200);
    expect(without.status).toBe(200);
    expect(withSteps.html).toContain("Synthetic Stew");
    expect(without.html).toContain("Synthetic Stew");
  });

  it("KIT-014 AC1: shows photos newest first, with a photo switcher when there are several", async () => {
    const { html } = await page(
      recipe({
        photos: [
          photo("newest", "2026-12-03T10:00:00.000Z"),
          photo("oldest", "2026-11-01T10:00:00.000Z"),
        ],
      }),
    );
    const first = html.indexOf("synthetic-newest.jpg");
    const second = html.indexOf("synthetic-oldest.jpg");
    expect(first).toBeGreaterThan(-1);
    expect(second).toBeGreaterThan(first);
    expect(html).toContain("/img/kitchen/synthetic-newest.jpg?w=960");
    expect(html).toContain("Show photo 2");
    expect(html).toContain("Photo 1 of 2");
  });

  it("KIT-014 AC1: shows no photo placeholder when the recipe has none", async () => {
    const { html } = await page(recipe({ photos: [] }));
    expect(html).not.toContain("/img/");
    expect(html).not.toContain("Photo 1 of");
  });

  it("KIT-014 AC2: reads the recipe by id from the API over the binding", async () => {
    const { urls } = await page(recipe());
    expect(urls.map((u) => u.pathname)).toEqual(["/api/kitchen/recipes/r1"]);
  });

  it("KIT-014 AC3: the rendered page has no HermesLine text element", async () => {
    const { html } = await page(recipe());
    // HermesLine renders `<p><span aria-hidden="true"></span>text</p>` only when it has text.
    const paragraphs = [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map((match) => match[1]);
    expect(paragraphs.filter((inner) => inner.includes('<span aria-hidden="true"'))).toEqual([]);
    expect(html).not.toContain("Cooked");
    expect(html).not.toContain("Last time");
  });

  it("KIT-014 AC3: the HermesLine marker is detectable when it has text", async () => {
    // Positive control: proves the check above can fail.
    const renderers = await loadRenderers([getContainerRenderer()]);
    const container = await AstroContainer.create({ renderers });
    const { default: HermesLine } = await import("../src/components/ui/HermesLine.svelte");
    const html = await container.renderToString(HermesLine, { props: { text: "Synthetic line" } });
    expect(html).toContain('<span aria-hidden="true"');
  });

  it("KIT-014 AC4: an archived recipe still opens, marked archived", async () => {
    const { html, status } = await page(recipe({ archivedAt: "2026-12-01T00:00:00.000Z" }));
    expect(status).toBe(200);
    expect(html).toContain('data-state="archived"');
    expect(html).toContain("Archived");
    expect(html).toContain("Synthetic Stew");
  });

  it("KIT-014 AC4: an unknown id shows a 404 page", async () => {
    const { html, status } = await page(null, "/kitchen/synthetic-unknown", "synthetic-unknown");
    expect(status).toBe(404);
    expect(html).toContain('data-state="error"');
    expect(html).toContain("No dish has this id.");
  });

  it("KIT-014 AC4: an API failure shows an error without the API's details", async () => {
    const failed = await page({ status: 500, text: "synthetic internal detail" });
    expect(failed.status).toBe(200);
    expect(failed.html).toContain('data-state="error"');
    expect(failed.html).not.toContain("synthetic internal detail");
    const down = await page("unreachable");
    expect(down.html).toContain("The API could not be reached.");
    expect(down.html).not.toContain("synthetic binding failure");
  });

  // NOTE: the phone layout (AC5, "easy to use on a phone screen") is NOT tested here. It needs a
  // manual check on a real phone-sized viewport. The source grep below only confirms that a
  // max-width media rule exists in the page; it does not check how the layout looks.
  it("KIT-014 AC5: escapes user content, never {@html} (source grep for a max-width rule only)", async () => {
    const pageSource = readFileSync(
      fileURLToPath(new URL("../src/pages/kitchen/[id].astro", import.meta.url)),
      "utf8",
    );
    const gallerySource = readFileSync(
      fileURLToPath(new URL("../src/components/kitchen/RecipePhotos.svelte", import.meta.url)),
      "utf8",
    );
    expect(pageSource).toMatch(/@media \(max-width: 820px\)/);
    for (const source of [pageSource, gallerySource]) {
      expect(source).not.toMatch(/set:html|@html|innerHTML/);
    }
    const { html } = await page(recipe({ name: '<img src=x onerror=1>"q"' }));
    // The name sits in the heading (escaped) and in aria-label (quotes escaped). Strip the
    // attribute value first: no element may be created from the name.
    const markup = html.replace(/aria-label="[^"]*"/g, "");
    expect(markup).not.toMatch(/<img\b/);
    expect(html).toContain("&lt;img src=x onerror=1&gt;");
    expect(html).toContain("&quot;q&quot;");
  });

  it("KIT-014 AC1: links only http and https sources, showing the hostname", () => {
    expect(sourceLink("https://recipes.example.test/a")).toEqual({
      href: "https://recipes.example.test/a",
      host: "recipes.example.test",
    });
    expect(sourceLink("javascript:alert(1)")).toBeNull();
    expect(sourceLink("not a url")).toBeNull();
    expect(sourceLink(null)).toBeNull();
  });
});
