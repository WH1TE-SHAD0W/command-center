import { getContainerRenderer } from "@astrojs/svelte/container-renderer";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { loadRenderers } from "astro:container";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import Index from "../src/pages/index.astro";
import { activeTheme } from "../src/themes";
import { env } from "./stubs/cloudflare-workers";

// Synthetic habits and answers only (the repository is public). Names and tokens are invented.
const ORIGIN = "https://app.test";
const ASSERTION = "synthetic-access-assertion";
const { lexicon } = activeTheme();

interface Habit {
  id: number;
  name: string;
  description: string | null;
  kind: string;
  kindConfig: { target?: number; unit?: string };
  schedule: string;
  sortPosition: number;
  count: number;
  completion: number;
  done: boolean;
  due: boolean;
}

const habit = (extra: Partial<Habit> = {}): Habit => ({
  id: 1,
  name: "Synthetic Stretch",
  description: null,
  kind: "yes_no",
  kindConfig: {},
  schedule: "every_day",
  sortPosition: 0,
  count: 0,
  completion: 0,
  done: false,
  due: true,
  ...extra,
});

const todayAnswer = (habits: Habit[]) => () => Response.json({ day: "2026-12-13", habits });
const healthy = () => Response.json({ ok: true });

afterEach(() => {
  delete env.API;
});

/**
 * Renders the Bridge with a stub API that answers `/api/habits/today` with `today` and `/api/health`
 * with `health`. Records every call so a test can check what the widget asked for.
 */
async function bridge(
  today: () => Response | Promise<Response>,
  health: () => Response = healthy,
) {
  const calls: { path: string; assertion: string | null }[] = [];
  env.API = {
    fetch: async (input: string, init?: RequestInit) => {
      const url = new URL(input);
      calls.push({ path: url.pathname, assertion: new Headers(init?.headers).get("Cf-Access-Jwt-Assertion") });
      return url.pathname === "/api/habits/today" ? today() : health();
    },
  } as unknown as Fetcher;
  const container = await AstroContainer.create({ renderers: await loadRenderers([getContainerRenderer()]) });
  const response = await container.renderToResponse(Index, {
    request: new Request(`${ORIGIN}/`, { headers: { "Cf-Access-Jwt-Assertion": ASSERTION } }),
  });
  return { html: await response.text(), status: response.status, calls };
}

describe("#127 habits dashboard widget", () => {
  it("HAB-018 AC1: counts the done habits of today's due list and lists them in the owner's order", async () => {
    const { html, calls } = await bridge(
      todayAnswer([
        habit({ id: 1, name: "Synthetic Stretch", sortPosition: 0 }),
        habit({
          id: 2,
          name: "Synthetic Water",
          sortPosition: 1,
          kind: "counted",
          kindConfig: { target: 8, unit: "glasses" },
          count: 6,
          completion: 0.75,
        }),
        habit({ id: 3, name: "Synthetic Weekly", sortPosition: 2, schedule: "weekdays", due: false, done: false }),
        habit({ id: 4, name: "Synthetic Reading", sortPosition: 3, schedule: "weekdays", due: false, done: true, count: 1, completion: 1 }),
        habit({ id: 5, name: "Synthetic Walk", sortPosition: 4, done: true, count: 1, completion: 1 }),
      ]),
    );
    // The widget reads the API's today list, with the Access assertion forwarded.
    expect(calls.filter((c) => c.path === "/api/habits/today").map((c) => c.assertion)).toEqual([ASSERTION]);
    // Due or done today, in the owner's order; a habit that is neither is left out.
    const order = ["Synthetic Stretch", "Synthetic Water", "Synthetic Reading", "Synthetic Walk"].map((name) =>
      html.indexOf(name),
    );
    for (const at of order) expect(at).toBeGreaterThan(-1);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).not.toContain("Synthetic Weekly");
    // Two of the four listed habits are done; the count is taken over the list.
    expect(html).toContain(lexicon.routines.complete(2, 4));
    expect(html).toContain(lexicon.routines.counted(6, 8, "glasses"));
    expect(html.match(/data-done="true"/g)).toHaveLength(2);
    expect(html.match(/data-done="false"/g)).toHaveLength(2);
  });

  it("HAB-018 AC1: with no habit due or done today the widget says so, from the theme", async () => {
    const { html } = await bridge(todayAnswer([habit({ due: false, schedule: "weekdays" })]));
    expect(html).toContain(lexicon.routines.complete(0, 0));
    expect(html).toContain(lexicon.bridge.routines.empty);
    expect(html).toContain(lexicon.bridge.routines.title);
  });

  it("HAB-018 AC1: a habit name is escaped as text, never rendered as markup", async () => {
    const { html } = await bridge(todayAnswer([habit({ name: "Synthetic <img src=x onerror=alert(1)>" })]));
    expect(html).toContain("Synthetic &lt;img src=x onerror=alert(1)&gt;");
    expect(html).not.toContain("<img src=x");
  });

  it("HAB-018 AC1: the widget is built only from the shared component library, with no raw HTML", () => {
    const source = readFileSync(
      fileURLToPath(new URL("../src/components/dashboard/HabitsWidget.astro", import.meta.url)),
      "utf8",
    );
    const imports = [...source.matchAll(/from "([^"]+)"/g)].map((match) => match[1]);
    expect(imports.length).toBeGreaterThan(0);
    for (const path of imports) expect(path, path).toMatch(/^\.\.\/ui\/[A-Za-z]+\.svelte$/);
    expect(source).not.toMatch(/@html|set:html|innerHTML/);
  });

  it("HAB-018 AC1: the widget sits beside the orb, with the Bridge still rendering around it", async () => {
    const { html } = await bridge(todayAnswer([habit()]));
    expect(html).toContain(lexicon.bridge.routines.title);
    expect(html).toContain('data-role="centre"');
    expect(html).toContain(lexicon.bridge.greeting);
  });

  it("HAB-018 AC2: a failing widget shows an error card, and the rest of the Bridge still renders", async () => {
    const { html, status } = await bridge(() => new Response("synthetic internal detail", { status: 500 }));
    expect(status).toBe(200);
    expect(html.match(/data-state="error"/g)).toHaveLength(1);
    expect(html).toContain(lexicon.routines.errorTitle);
    expect(html).toContain(lexicon.health.status(500));
    expect(html).not.toContain("synthetic internal detail");
    // The home page still renders: the health pill, the greeting and the orb.
    expect(html).toContain(lexicon.health.ok);
    expect(html).toContain(lexicon.bridge.greeting);
    expect(html).toContain('data-role="centre"');
  });

  it("HAB-018 AC2: an unreachable or malformed widget answer shows an error card, not a broken page", async () => {
    const down = await bridge(() => {
      throw new Error("synthetic binding failure");
    });
    expect(down.status).toBe(200);
    expect(down.html).toContain(lexicon.health.unreachable);
    expect(down.html).not.toContain("synthetic binding failure");
    expect(down.html).toContain('data-role="centre"');

    // A 200 answer without a habit list is malformed, so the widget shows its error card (2 alerts: widget and nothing else).
    const malformed = await bridge(() => Response.json({ ok: true }));
    expect(malformed.status).toBe(200);
    expect(malformed.html.match(/data-state="error"/g)).toHaveLength(1);
    expect(malformed.html).toContain(lexicon.routines.errorTitle);
    expect(malformed.html).toContain('data-role="centre"');
  });
});
