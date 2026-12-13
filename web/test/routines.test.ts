import { getContainerRenderer } from "@astrojs/svelte/container-renderer";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { loadRenderers } from "astro:container";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { render } from "svelte/server";
import { afterEach, describe, expect, it } from "vitest";
import HabitTick from "../src/components/routines/HabitTick.svelte";
import { progressOf, type RoutineHabit, summarise } from "../src/lib/routines";
import { POST } from "../src/pages/routines/[id]/[action]";
import RoutinesPage from "../src/pages/routines/index.astro";
import { activeTheme } from "../src/themes";
import { env } from "./stubs/cloudflare-workers";

// Synthetic habits only (the repository is public). Names and tokens are invented.
const habit = (extra: Partial<RoutineHabit> = {}): RoutineHabit => ({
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

const ORIGIN = "https://app.test";
const { lexicon } = activeTheme();
const labels = {
  tick: lexicon.routines.tick,
  untick: lexicon.routines.untick,
  increase: lexicon.routines.increase,
  decrease: lexicon.routines.decrease,
  increaseSymbol: lexicon.routines.increaseSymbol,
  decreaseSymbol: lexicon.routines.decreaseSymbol,
  failed: lexicon.routines.actionFailed,
};

interface Call {
  url: string;
  method: string;
  headers: Headers;
  body: string | null;
}

/** A stub API that answers today's list with `habits`, and records every call it gets. */
function stubApi(answer: (url: URL) => Response = () => Response.json({ day: "2026-12-12", habits: [] })) {
  const calls: Call[] = [];
  env.API = {
    fetch: async (input: string, init?: RequestInit) => {
      calls.push({
        url: input,
        method: init?.method ?? "GET",
        headers: new Headers(init?.headers),
        body: typeof init?.body === "string" ? init.body : null,
      });
      return answer(new URL(input));
    },
  } as unknown as Fetcher;
  return calls;
}

async function routines(answer?: (url: URL) => Response, path = "/routines", headers: HeadersInit = {}) {
  const calls = stubApi(answer);
  const renderers = await loadRenderers([getContainerRenderer()]);
  const container = await AstroContainer.create({ renderers });
  const response = await container.renderToResponse(RoutinesPage, {
    request: new Request(`${ORIGIN}${path}`, { headers }),
  });
  return { html: await response.text(), status: response.status, calls };
}

const today = (habits: RoutineHabit[]) => () => Response.json({ day: "2026-12-12", habits });

function tickRoute(action: string, id: string, origin: string | null = ORIGIN) {
  const headers: Record<string, string> = origin === null ? {} : { origin };
  return POST({
    params: { id, action },
    request: new Request(`${ORIGIN}/routines/${id}/${action}`, { method: "POST", headers }),
    url: new URL(`${ORIGIN}/routines/${id}/${action}`),
  } as unknown as Parameters<typeof POST>[0]);
}

afterEach(() => {
  delete env.API;
});

describe("#124 routines page", () => {
  it("HAB-015 AC1: lists every active habit for today, each with one tick control", async () => {
    const { html, status, calls } = await routines(
      today([
        habit({ id: 1, name: "Synthetic Stretch" }),
        habit({ id: 2, name: "Synthetic Water", kind: "counted", kindConfig: { target: 8, unit: "glasses" }, count: 6 }),
      ]),
    );
    expect(status).toBe(200);
    expect(calls.map((c) => new URL(c.url).pathname)).toEqual(["/api/habits/today"]);
    expect(html).toContain("Synthetic Stretch");
    expect(html).toContain("Synthetic Water");
    expect(html.match(/>Tick</g)).toHaveLength(1);
    expect(html).toContain("6/8 glasses");
    expect(html).toContain("0/2 complete");
  });

  it("HAB-015 AC1: a done yes/no habit offers an untick, a not-due one shows it", async () => {
    const { html } = await routines(today([habit({ done: true }), habit({ id: 2, name: "Synthetic Weekly", due: false, schedule: "weekdays" })]));
    expect(html).toContain(">Untick<");
    expect(html).toContain(lexicon.routines.notDue);
    expect(html).toContain(lexicon.routines.schedule.weekdays);
    expect(html).toContain("1/2 complete");
  });

  it("HAB-015 AC1: a counted habit has an add and a remove button, and remove is disabled at zero", () => {
    const counted = (count: number) =>
      render(HabitTick, { props: { habitId: 3, counted: true, done: false, count, labels } }).body;
    const add = `aria-label="${labels.increase}"`;
    const remove = `aria-label="${labels.decrease}"`;
    expect(counted(0)).toMatch(new RegExp(`${remove}[^>]*disabled`));
    expect(counted(2)).not.toMatch(new RegExp(`${remove}[^>]*disabled`));
    expect(counted(2)).toContain(add);
    expect(counted(2)).not.toMatch(new RegExp(`${add}[^>]*disabled`));
  });

  it("HAB-015 AC1: a tick sends +1 and an untick -1 to the habit's event route, and the page reloads", async () => {
    const tick = stubApi(() => new Response(null, { status: 201 }));
    const ticked = await tickRoute("tick", "7");
    expect(ticked.status).toBe(204);
    const untick = await tickRoute("untick", "7");
    expect(untick.status).toBe(204);
    expect(tick.map((c) => [c.method, new URL(c.url).pathname, c.body])).toEqual([
      ["POST", "/api/habits/7/events", '{"value":1}'],
      ["POST", "/api/habits/7/events", '{"value":-1}'],
    ]);
  });

  it("HAB-015 AC1: the tick route refuses an unknown action, a bad id and a foreign origin without calling the API", async () => {
    const calls = stubApi();
    expect((await tickRoute("archive", "7")).status).toBe(404);
    expect((await tickRoute("tick", "0")).status).toBe(404);
    expect((await tickRoute("tick", "1.5")).status).toBe(404);
    expect((await tickRoute("tick", "7", "https://elsewhere.example.test")).status).toBe(403);
    expect((await tickRoute("tick", "7", null)).status).toBe(403);
    expect(calls).toEqual([]);
  });

  it("HAB-015 AC1: a refused tick returns the API's status, and a failed call a 502, with no API details", async () => {
    stubApi(() => new Response("synthetic internal detail", { status: 409 }));
    const refused = await tickRoute("tick", "7");
    expect(refused.status).toBe(409);
    expect(await refused.text()).toBe("");
    env.API = {
      fetch: async () => {
        throw new Error("synthetic binding failure");
      },
    } as unknown as Fetcher;
    expect((await tickRoute("tick", "7")).status).toBe(502);
  });

  it("HAB-015 AC1: an API failure shows an error card without the API's details", async () => {
    const failed = await routines(() => new Response("synthetic internal detail", { status: 500 }));
    expect(failed.html).toContain('data-state="error"');
    expect(failed.html).toContain(lexicon.routines.errorTitle);
    expect(failed.html).not.toContain("synthetic internal detail");
    const down = await routines(() => {
      throw new Error("synthetic binding failure");
    });
    expect(down.html).toContain(lexicon.health.unreachable);
    expect(down.html).not.toContain("synthetic binding failure");
  });

  it("HAB-015 AC1: with no active habit the page says so", async () => {
    const { html } = await routines(today([]));
    expect(html).toContain(lexicon.routines.empty);
    expect(html).toContain("0/0 complete");
  });

  it("HAB-015 AC2: the page is framed by the active theme, with the Routines link current", async () => {
    const { html } = await routines(today([habit()]));
    expect(html).toContain('class="shell-brand"');
    expect(html).toMatch(/href="\/routines"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/routines"/);
    expect(html).toContain(lexicon.routines.subtitle);
  });

  it("HAB-015 AC2: the Hermes line is not shown, and the stat and points figures are absent", async () => {
    const { html } = await routines(today([habit()]));
    expect(html).not.toMatch(/<span aria-hidden="true"><\/span>/);
    expect(html).not.toMatch(/\bPTS\b|points/i);
  });

  it("HAB-015 AC2: the page's files take colours from the theme and never insert raw HTML", () => {
    const dir = fileURLToPath(new URL("../src/pages/routines", import.meta.url));
    const files = [
      `${dir}/index.astro`,
      `${dir}/[id]/[action].ts`,
      fileURLToPath(new URL("../src/components/routines/HabitTick.svelte", import.meta.url)),
      fileURLToPath(new URL("../src/lib/routines.ts", import.meta.url)),
    ];
    expect(readdirSync(`${dir}/[id]`)).toEqual(["[action].ts"]);
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      expect(text, file).not.toMatch(/#[0-9a-f]{3,8}\b|\b(rgba?|hsla?)\(/i);
      expect(text, file).not.toMatch(/\{@html|set:html|innerHTML|insertAdjacentHTML/);
    }
  });

  it("HAB-015 AC2: habit names are escaped, not rendered as markup", async () => {
    const { html } = await routines(today([habit({ name: "<img src=x>" })]));
    expect(html).not.toContain("<img src=x>");
    expect(html).toContain("&lt;img src=x&gt;");
  });

  it("HAB-015 AC3: no New routine button, daily points target or closing time is shown", async () => {
    const { html } = await routines(today([habit({ done: true }), habit({ id: 2, name: "Synthetic Read", kind: "counted", kindConfig: { target: 2 }, count: 1 })]));
    expect(html).not.toMatch(/new routine/i);
    expect(html).not.toMatch(/est\.? closing|closing/i);
    expect(html).not.toMatch(/\/\s*60|40 \/|daily target/i);
  });

  it("HAB-015 AC1: the day's done count and progress come from the API, not the page", () => {
    const habits = [habit({ done: true }), habit({ id: 2, kind: "counted", kindConfig: { target: 8 }, count: 3 }), habit({ id: 3 })];
    expect(summarise(habits)).toEqual({ done: 1, total: 3 });
    expect(progressOf(habits[1])).toEqual({ count: 3, target: 8, unit: undefined });
    expect(progressOf(habits[0])).toBeNull();
  });
});
