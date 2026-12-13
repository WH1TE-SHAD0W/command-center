import { getContainerRenderer } from "@astrojs/svelte/container-renderer";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { loadRenderers } from "astro:container";
import { afterEach, describe, expect, it } from "vitest";
import Index from "../src/pages/index.astro";
import { BRIDGE_NODES, HERMES_LINE } from "../src/lib/bridge";
import { activeTheme } from "../src/themes";
import { env } from "./stubs/cloudflare-workers";

// Synthetic API answers only; the Bridge reads nothing else.
async function bridge(respond: () => Response) {
  env.API = { fetch: async () => respond() } as unknown as Fetcher;
  return (await AstroContainer.create({ renderers: await loadRenderers([getContainerRenderer()]) })).renderToString(Index);
}
const healthy = () => Response.json({ ok: true });
const { lexicon } = activeTheme();

afterEach(() => {
  delete env.API;
});

describe("#135 the Bridge at the centre", () => {
  it("THM-005 AC1: Zora sits at the centre, and the six modules of the design stand around it", async () => {
    const html = await bridge(healthy);
    expect(html).toMatch(new RegExp(`data-role="centre"[\\s\\S]*${lexicon.agent}`));
    expect(BRIDGE_NODES.map((node) => node.key)).toEqual([
      "routines",
      "record",
      "eveningLog",
      "replicator",
      "systems",
      "tasks",
    ]);
    for (const node of BRIDGE_NODES) {
      expect(html).toContain(lexicon.nav[node.key]);
    }
    expect(html).not.toContain(lexicon.nav.starChart);
  });

  it("THM-005 AC2: a fault is shown above the orb, so it is visible without scrolling", async () => {
    const html = await bridge(() => new Response("", { status: 503 }));
    expect(html).toContain('role="alert"');
    expect(html.indexOf('role="alert"')).toBeLessThan(html.indexOf('data-role="centre"'));
  });

  it("THM-005 AC3: the Bridge writes no line from Hermes", async () => {
    expect(HERMES_LINE).toBeUndefined();
    expect(await bridge(healthy)).not.toContain('<span aria-hidden="true"></span>');
  });

  it("THM-005 AC4: a fixed greeting from the theme sits above the centre, not from Hermes", async () => {
    const html = await bridge(healthy);
    expect(html).toContain(lexicon.bridge.greeting);
    expect(html.indexOf(lexicon.bridge.greeting)).toBeLessThan(html.indexOf('data-role="centre"'));
    expect(html).not.toContain('<span aria-hidden="true"></span>');
  });

  it("PLT-010 AC2: the API ok status stays in the Bridge frame, above the orb", async () => {
    const html = await bridge(healthy);
    expect(html).toContain(lexicon.health.ok);
    expect(html.indexOf(lexicon.health.ok)).toBeLessThan(html.indexOf('data-role="centre"'));
  });

  it("a node links only to a page that exists, and stays empty until its widget lands", async () => {
    const html = await bridge(healthy);
    expect(html).toContain('href="/routines"');
    expect(html).toContain('href="/kitchen"');
    expect(html).not.toContain('href="/tasks"');
    expect(html.match(/data-state="empty"/g)).toHaveLength(BRIDGE_NODES.length);
  });
});
