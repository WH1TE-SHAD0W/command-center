import { getContainerRenderer } from "@astrojs/svelte/container-renderer";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { loadRenderers } from "astro:container";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { archiveWithConfirm } from "../src/lib/archive";
import type { Recipe } from "../src/lib/kitchen";
import { POST } from "../src/pages/kitchen/[id]/[action]";
import RecipePage from "../src/pages/kitchen/[id].astro";
import { env } from "./stubs/cloudflare-workers";

// Synthetic recipes only (the repository is public). Names and tokens are invented.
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

const ORIGIN = "https://app.test";
// A synthetic id in the shape `crypto.randomUUID()` produces.
const RECIPE = "3f2b8c1e-5d4a-4b7e-9c0a-1a2b3c4d5e6f";

async function page(body: Recipe) {
  env.API = {
    fetch: async () => Response.json(body),
  } as unknown as Fetcher;
  const renderers = await loadRenderers([getContainerRenderer()]);
  const container = await AstroContainer.create({ renderers });
  const response = await container.renderToResponse(RecipePage, {
    request: new Request(`${ORIGIN}/kitchen/r1`),
    params: { id: "r1" },
  });
  return { html: await response.text(), status: response.status };
}

interface Call {
  url: string;
  method: string;
  headers: Headers;
}

function stubApi(status = 200) {
  const calls: Call[] = [];
  env.API = {
    fetch: async (input: string, init?: RequestInit) => {
      calls.push({ url: input, method: init?.method ?? "GET", headers: new Headers(init?.headers) });
      return new Response(null, { status });
    },
  } as unknown as Fetcher;
  return calls;
}

function post(action: string, options: { origin?: string | null; id?: string } = {}) {
  const headers: Record<string, string> = {};
  if (options.origin !== null) headers.origin = options.origin ?? ORIGIN;
  const url = `${ORIGIN}/kitchen/${options.id ?? RECIPE}/${action}`;
  return POST({
    params: { id: options.id ?? RECIPE, action },
    request: new Request(url, { method: "POST", headers }),
    url: new URL(url),
  } as unknown as Parameters<typeof POST>[0]);
}

afterEach(() => {
  delete env.API;
});

describe("KIT-019 the recipe page offers the archive action", () => {
  it("KIT-019 AC1: shows an archive button for an active dish and no photo upload", async () => {
    const { html, status } = await page(recipe());
    expect(status).toBe(200);
    expect(html).toMatch(/<button[^>]*>\s*Archive dish\s*<\/button>/);
    expect(html).not.toMatch(/type="file"|Add photo|Upload/i);
  });

  it("KIT-019 AC1: an archived dish offers unarchive instead", async () => {
    const { html } = await page(recipe({ archivedAt: "2026-12-01T00:00:00.000Z" }));
    expect(html).toMatch(/<button[^>]*>\s*Unarchive dish\s*<\/button>/);
    expect(html).not.toMatch(/<button[^>]*>\s*Archive dish\s*<\/button>/);
  });

  it("KIT-019 AC1: archive POSTs to the API's existing archive route over the binding", async () => {
    const calls = stubApi();
    const response = await post("archive");
    expect(response.status).toBe(204);
    expect(calls).toHaveLength(1);
    expect(new URL(calls[0].url).pathname).toBe(`/api/kitchen/recipes/${RECIPE}/archive`);
    expect(calls[0].method).toBe("POST");
  });

  it("KIT-019 AC1: unarchive POSTs to the API's existing unarchive route", async () => {
    const calls = stubApi();
    const response = await post("unarchive");
    expect(response.status).toBe(204);
    expect(new URL(calls[0].url).pathname).toBe(`/api/kitchen/recipes/${RECIPE}/unarchive`);
  });

  it("KIT-019 AC1: forwards the Access assertion and nothing else", async () => {
    const calls = stubApi();
    const request = new Request(`${ORIGIN}/kitchen/${RECIPE}/archive`, {
      method: "POST",
      headers: { origin: ORIGIN, "Cf-Access-Jwt-Assertion": "synthetic-assertion", cookie: "x=1" },
    });
    await POST({
      params: { id: RECIPE, action: "archive" },
      request,
      url: new URL(request.url),
    } as unknown as Parameters<typeof POST>[0]);
    expect(calls[0].headers.get("Cf-Access-Jwt-Assertion")).toBe("synthetic-assertion");
    expect(calls[0].headers.get("cookie")).toBeNull();
  });

  it("KIT-019 AC1: an unknown action is not found and calls nothing", async () => {
    const calls = stubApi();
    const response = await post("delete");
    expect(response.status).toBe(404);
    expect(calls).toHaveLength(0);
  });

  it("KIT-019 AC1: a malformed recipe id is not found and nothing is forwarded", async () => {
    const calls = stubApi();
    for (const id of ["r1", "../../admin", "3F2B8C1E-5D4A-4B7E-9C0A-1A2B3C4D5E6F", `${RECIPE}/x`]) {
      const response = await post("archive", { id });
      expect(response.status, id).toBe(404);
    }
    expect(calls).toHaveLength(0);
  });

  it("KIT-019 AC1: a cross-origin POST is refused and calls nothing", async () => {
    const calls = stubApi();
    const response = await post("archive", { origin: "https://evil.example.test" });
    expect(response.status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it("KIT-019 AC1: a POST without an Origin header is refused", async () => {
    const calls = stubApi();
    const response = await post("archive", { origin: null });
    expect(response.status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it("KIT-019 AC1: a duplicate on unarchive is passed on as the API's status", async () => {
    stubApi(409);
    const response = await post("unarchive");
    expect(response.status).toBe(409);
  });

  it("KIT-019 AC1: an unreachable API gives 502", async () => {
    env.API = {
      fetch: async () => {
        throw new Error("synthetic binding failure");
      },
    } as unknown as Fetcher;
    const response = await post("archive");
    expect(response.status).toBe(502);
  });

  it("KIT-019 AC2: archiving sends nothing when the owner cancels the confirm", async () => {
    let sent = false;
    const outcome = await archiveWithConfirm(
      true,
      () => false,
      async () => {
        sent = true;
        return true;
      },
    );
    expect(outcome).toBe("cancelled");
    expect(sent).toBe(false);
  });

  it("KIT-019 AC2: archiving sends after the owner confirms", async () => {
    const order: string[] = [];
    const outcome = await archiveWithConfirm(
      true,
      () => {
        order.push("confirm");
        return true;
      },
      async () => {
        order.push("send");
        return true;
      },
    );
    expect(outcome).toBe("sent");
    expect(order).toEqual(["confirm", "send"]);
  });

  it("KIT-019 AC2: unarchiving needs no confirm", async () => {
    let asked = false;
    const outcome = await archiveWithConfirm(
      false,
      () => {
        asked = true;
        return false;
      },
      async () => true,
    );
    expect(outcome).toBe("sent");
    expect(asked).toBe(false);
  });

  it("KIT-019 AC2: a failed send is reported as failed", async () => {
    const outcome = await archiveWithConfirm(true, () => true, async () => false);
    expect(outcome).toBe("failed");
  });

  it("KIT-019 AC2: the button asks through window.confirm before it sends", () => {
    const source = readFileSync(
      fileURLToPath(new URL("../src/components/kitchen/RecipeArchive.svelte", import.meta.url)),
      "utf8",
    );
    expect(source).toContain("window.confirm(");
    expect(source).not.toMatch(/\bprompt\(|\balert\(/);
    expect(source).not.toMatch(/set:html|@html|innerHTML|insertAdjacentHTML/);
  });

  it("KIT-019 AC2: nothing in the action path deletes the recipe", () => {
    const source = readFileSync(
      fileURLToPath(new URL("../src/pages/kitchen/[id]/[action].ts", import.meta.url)),
      "utf8",
    );
    expect(source).not.toMatch(/DELETE/);
  });
});
