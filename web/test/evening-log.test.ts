import { getContainerRenderer } from "@astrojs/svelte/container-renderer";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { loadRenderers } from "astro:container";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Checkin, daysBefore, nightOf, submittedLabel } from "../src/lib/checkins";
import EveningLogPage from "../src/pages/evening-log/index.astro";
import Index from "../src/pages/index.astro";
import { activeTheme } from "../src/themes";
import { env } from "./stubs/cloudflare-workers";

// The page's requirement is only partly delivered by #73 (the 30-night strip is #144), and the
// traceability test allows a requirement's ID here only once it is implemented. So the tests of the
// page name the issue, and #144 adds the ID. Synthetic questions and answers only.

const { lexicon } = activeTheme();
const words = lexicon.eveningLog;

/** Noon in Dublin on 2026-12-12: the owner's day is that date, and last night is 2026-12-11. */
const NOW = new Date("2026-12-12T12:00:00Z");

const checkin = (extra: Partial<Checkin> = {}): Checkin => ({
  id: 1,
  day: "2026-12-11",
  answers: [
    { question: "Synthetic question one?", answer: "Synthetic answer one." },
    { question: "Synthetic question two?", answer: "Synthetic answer two." },
  ],
  submittedAt: "2026-12-11T23:47:00.000Z",
  ...extra,
});

/** Renders `page` over a stub API that answers with `answer`, and records the calls it gets. */
async function render(
  page: typeof EveningLogPage,
  answer: (url: URL) => Response,
  headers: HeadersInit = {},
) {
  const calls: { url: URL; headers: Headers }[] = [];
  env.API = {
    fetch: async (input: string, init?: RequestInit) => {
      const url = new URL(input);
      calls.push({ url, headers: new Headers(init?.headers) });
      return answer(url);
    },
  } as unknown as Fetcher;
  const container = await AstroContainer.create({
    renderers: await loadRenderers([getContainerRenderer()]),
  });
  const response = await container.renderToResponse(page, {
    request: new Request("https://app.test/evening-log", { headers }),
  });
  return { html: await response.text(), response, calls };
}
const eveningLog = (answer: (url: URL) => Response, headers?: HeadersInit) =>
  render(EveningLogPage, answer, headers);
const nights = (...checkins: Checkin[]) => () => Response.json({ checkins });

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete env.API;
});

describe("#73 Evening Log page", () => {
  it("shows the latest check-in with all its questions and answers, in order", async () => {
    const { html, response } = await eveningLog(
      nights(
        checkin(),
        checkin({ id: 2, day: "2026-12-10", answers: [{ question: "Older?", answer: "Older." }] }),
      ),
    );
    expect(response.status).toBe(200);
    const texts = ["question one?", "answer one.", "question two?", "answer two."];
    const places = texts.map((text) => html.indexOf(`Synthetic ${text}`));
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(html).not.toContain("Older");
    expect(html).toContain(words.night.last);
    expect(html).toContain("2026-12-11");
  });

  it("shows when the check-in was submitted, and that its day is closed", async () => {
    const { html } = await eveningLog(nights(checkin()));
    expect(html).toContain(words.submitted("23:47"));
    expect(html).toContain('datetime="2026-12-11T23:47:00.000Z"');
    expect(html).toContain(words.dayClosed);
  });

  it("tonight's check-in is titled as tonight's, and its day is still open until 03:00", async () => {
    vi.setSystemTime(new Date("2026-12-12T02:59:00Z"));
    const { html } = await eveningLog(nights(checkin()));
    expect(html).toContain(`>${words.night.tonight}<`);
    expect(html).not.toContain(words.dayClosed);
    vi.setSystemTime(new Date("2026-12-12T03:00:00Z"));
    const closed = await eveningLog(nights(checkin()));
    expect(closed.html).toContain(`>${words.night.last}<`);
    expect(closed.html).toContain(words.dayClosed);
  });

  it("a check-in older than last night is not called last night's", () => {
    expect(nightOf("2026-12-12", "2026-12-12")).toBe("tonight");
    expect(nightOf("2026-12-11", "2026-12-12")).toBe("last");
    expect(nightOf("2026-12-10", "2026-12-12")).toBe("earlier");
    expect(nightOf("2026-12-31", "2027-01-01")).toBe("last");
  });

  it("the submitted time is on the owner's clock, with the date only for a backfill", () => {
    const at = (submittedAt: string, day: string) => submittedLabel(checkin({ submittedAt, day }));
    expect(at("2026-07-01T22:47:00Z", "2026-07-01")).toBe("23:47");
    expect(at("2026-12-12T00:40:00Z", "2026-12-11")).toBe("00:40");
    expect(at("2026-12-12T10:15:00Z", "2026-12-11")).toBe("2026-12-12 10:15");
  });

  it("an answer left empty is marked, not shown as a blank", async () => {
    const { html } = await eveningLog(
      nights(checkin({ answers: [{ question: "Synthetic question?", answer: "" }] })),
    );
    expect(html).toContain(words.noAnswer);
  });

  it("CHK-006 AC1: reads the last 30 nights only, over the binding, with the Access assertion", async () => {
    const { calls } = await eveningLog(nights(checkin()), {
      "Cf-Access-Jwt-Assertion": "synthetic-assertion",
      Cookie: "synthetic=1",
    });
    expect(calls.map((call) => call.url.pathname + call.url.search)).toEqual([
      "/api/checkins?from=2026-11-12&to=2026-12-12",
    ]);
    expect(Object.fromEntries(calls[0].headers)).toEqual({
      "cf-access-jwt-assertion": "synthetic-assertion",
    });
  });

  it("CHK-006 AC1: without a recent check-in it finds an older one within the API's 366 days", async () => {
    const { html, calls } = await eveningLog((url) =>
      Response.json({
        checkins: url.searchParams.get("to") === "2026-12-12" ? [] : [checkin({ day: "2026-10-01" })],
      }),
    );
    expect(calls.map((call) => call.url.search)).toEqual([
      "?from=2026-11-12&to=2026-12-12",
      "?from=2025-12-12&to=2026-11-11",
    ]);
    expect(html).toContain(words.night.earlier);
    expect(html).toContain("2026-10-01");
    // Both ends count, so this is 366 days in all.
    expect(daysBefore("2026-12-12", 365)).toBe("2025-12-12");
  });

  it("without any check-in it shows the empty state, not an error", async () => {
    const { html, response } = await eveningLog(nights());
    expect(response.status).toBe(200);
    expect(html).toContain('data-state="empty"');
    expect(html).toContain(words.empty);
    expect(html).not.toContain('role="alert"');
  });

  it("a failed read shows the shared error card, not the empty state, and none of the API's details", async () => {
    const failed = await eveningLog(() => new Response("synthetic internal detail", { status: 500 }));
    expect(failed.html).toContain('role="alert"');
    expect(failed.html).toContain(words.errorTitle);
    expect(failed.html).toContain(lexicon.health.status(500));
    expect(failed.html).not.toContain('data-state="empty"');
    expect(failed.html).not.toContain("synthetic internal detail");
    const down = await eveningLog(() => {
      throw new Error("synthetic binding failure");
    });
    expect(down.html).toContain(lexicon.health.unreachable);
    expect(down.html).not.toContain("synthetic binding failure");
  });

  it("a failed read of the older check-ins is an error too", async () => {
    const { html } = await eveningLog((url) =>
      url.searchParams.get("to") === "2026-12-12" ? Response.json({ checkins: [] }) : new Response("", { status: 503 }),
    );
    expect(html).toContain(lexicon.health.status(503));
    expect(html).not.toContain('data-state="empty"');
  });

  it.each([
    ["no list", {}],
    ["null", null],
    ["a check-in without answers", { checkins: [{ ...checkin(), answers: undefined }] }],
    ["an unreadable time", { checkins: [checkin({ submittedAt: "synthetic" })] }],
  ])("a malformed answer (%s) shows the error card", async (_name, body) => {
    const { html, response } = await eveningLog(() => Response.json(body));
    expect(response.status).toBe(200);
    expect(html).toContain('role="alert"');
    expect(html).not.toContain('data-state="empty"');
  });

  it("markup in a question or an answer is shown as text", async () => {
    const { html } = await eveningLog(
      nights(
        checkin({
          answers: [{ question: "<b>Synthetic?</b>", answer: '<script>alert(1)</script><img src=x onerror="x">' }],
        }),
      ),
    );
    expect(html).toContain("&lt;b&gt;Synthetic?&lt;/b&gt;");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;&lt;img src=x");
    expect(html).not.toContain("<script>alert(1)");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<b>");
  });

  it("the page's files never insert raw HTML and never log", () => {
    for (const file of [
      "pages/evening-log/index.astro",
      "components/evening-log/NightPanel.astro",
      "lib/checkins.ts",
    ]) {
      const text = readFileSync(fileURLToPath(new URL(`../src/${file}`, import.meta.url)), "utf8");
      expect(text, file).not.toMatch(/\{@html|set:html|innerHTML|insertAdjacentHTML|console\./);
    }
  });

  it("nothing about a check-in is logged when a read fails or is malformed", async () => {
    const spies = (["log", "info", "warn", "error"] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation(() => {}),
    );
    await eveningLog(() => Response.json({ checkins: [checkin({ submittedAt: "synthetic" })] }));
    await eveningLog(() => new Response("", { status: 500 }));
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  it("the page is never cached", async () => {
    const { response } = await eveningLog(nights(checkin()));
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("THM-001 AC2: the page is framed by the theme, with no line from Hermes", async () => {
    const { html } = await eveningLog(nights(checkin()));
    expect(html).toContain('class="shell-brand"');
    expect(html).toMatch(new RegExp(`<h1[^>]*>${lexicon.nav.eveningLog}</h1>`));
    expect(html).not.toMatch(/<span aria-hidden="true"[^>]*><\/span>/);
  });

  it("THM-008 AC3: the navigation links the page and marks it current", async () => {
    const { html } = await eveningLog(nights(checkin()));
    expect(html).toMatch(/<a href="\/evening-log" aria-current="page"/);
  });

  it("THM-005: the Bridge's Evening Log node opens the page and stays empty", async () => {
    const { html } = await render(Index, (url) =>
      Response.json(url.pathname === "/api/health" ? { ok: true } : { day: "2026-12-12", habits: [] }),
    );
    const node = html.split('class="node').find((part) => part.includes(lexicon.nav.eveningLog))!;
    expect(node).toContain('href="/evening-log"');
    expect(html).toMatch(/data-state="empty" style="left: 92%; top: 50%;"/);
  });
});
