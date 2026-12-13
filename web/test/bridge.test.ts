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

// Synthetic habits for the Routines node (THM-005 AC5). Names are invented.
interface NodeHabit {
  id: number;
  name: string;
  due: boolean;
  done: boolean;
}

const nodeHabit = (extra: NodeHabit): Record<string, unknown> => ({
  description: null,
  kind: "yes_no",
  kindConfig: {},
  schedule: "every_day",
  sortPosition: extra.id,
  count: extra.done ? 1 : 0,
  completion: extra.done ? 1 : 0,
  ...extra,
});

/** Renders the Bridge; `/api/habits/today` answers `today`, every other API path is healthy. */
async function bridgeWithToday(today: () => Response) {
  env.API = {
    fetch: async (input: string) =>
      new URL(input).pathname === "/api/habits/today" ? today() : healthy(),
  } as unknown as Fetcher;
  const container = await AstroContainer.create({ renderers: await loadRenderers([getContainerRenderer()]) });
  return (await container.renderToResponse(Index, { request: new Request("https://app.test/") })).text();
}

/** The Bridge's module nodes, each as the markup between two node openings. */
const nodesOf = (html: string) => html.split('class="node').slice(1);

describe("THM-005 AC5: the Routines node shows done over due", () => {
  it("THM-005 AC5: the node shows the widget's done and total from the same habits, in the module's name", async () => {
    // Eight due habits, five done today, and one habit that is neither due nor done (left out, as HAB-018 does).
    const habits = [
      ...[1, 2, 3, 4, 5, 6, 7, 8].map((id) => nodeHabit({ id, name: `Synthetic ${id}`, due: true, done: id <= 5 })),
      nodeHabit({ id: 9, name: "Synthetic Spare", due: false, done: false }),
    ];
    const html = await bridgeWithToday(() => Response.json({ day: "2026-12-13", habits }));
    // The widget's summary is taken over the same list the node reads (HAB-018 AC1).
    expect(html).toContain(lexicon.routines.complete(5, 8));
    const counted = nodesOf(html).filter((node) => node.includes('data-role="count"'));
    expect(counted).toHaveLength(1);
    expect(counted[0]).toContain('href="/routines"');
    expect(counted[0]).toContain(">5/8<");
    // The link's name still names the module, with the words the widget uses.
    expect(counted[0]).toContain(`aria-label="${lexicon.nav.routines}, ${lexicon.routines.complete(5, 8)}"`);
  });

  it("THM-005 AC5: when the Routines read fails, the node shows no count", async () => {
    const html = await bridgeWithToday(() => new Response("", { status: 503 }));
    expect(html).not.toContain('data-role="count"');
  });

  it("THM-005 AC5: the other nodes show no count", async () => {
    const habits = [nodeHabit({ id: 1, name: "Synthetic 1", due: true, done: true })];
    const html = await bridgeWithToday(() => Response.json({ day: "2026-12-13", habits }));
    const nodes = nodesOf(html);
    expect(nodes).toHaveLength(BRIDGE_NODES.length);
    const others = nodes.filter((node) => !node.includes('href="/routines"'));
    expect(others).toHaveLength(BRIDGE_NODES.length - 1);
    for (const node of others) expect(node).not.toContain('data-role="count"');
  });
});
