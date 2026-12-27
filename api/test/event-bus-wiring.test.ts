import { env } from "cloudflare:test";
import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppEnv } from "../src/app";
import type { Module } from "../src/modules";
import { accessHeaders } from "./helpers/access";
import { connect, mcp } from "./helpers/oauth";

// Synthetic modules stand in for modules.ts, and the app is loaded on top of them. No test passes a
// module list, so what runs is the default wiring of createApp and createWorker.

const payload = { checkin_id: 1, day: "2040-01-01", submitted_at: "2040-01-01T21:30:00.000Z" };

const emitter: Module = {
  name: "synthetic-emitter",
  routes: new Hono<AppEnv>().post("/api/synthetic/emit", async (c) =>
    c.json(await c.var.events.emit("checkin.submitted", payload)),
  ),
  mcp: (server, context) =>
    void server.registerTool("synthetic_emit", { description: "Emits a synthetic event." }, async () => {
      await context.events.emit("checkin.submitted", payload);
      return { content: [{ type: "text", text: "emitted" }] };
    }),
};

const handle = vi.fn();
const listener: Module = {
  name: "synthetic-listener",
  routes: new Hono<AppEnv>(),
  listeners: [{ event: "checkin.submitted", handle }],
};

/** Loads the app with `list` as the content of modules.ts. */
async function appWithRegistry(list: readonly Module[]) {
  vi.resetModules();
  vi.doMock("../src/modules", () => ({ modules: list }));
  return import("../src/app");
}

afterEach(() => {
  vi.doUnmock("../src/modules");
  vi.resetModules();
  handle.mockClear();
});

describe("PLT-013 #205 every emitter uses the bus built from modules.ts", () => {
  it("PLT-013 AC2: a route's event reaches a listener only while its module is in modules.ts", async () => {
    const headers = await accessHeaders(env.OAUTH_KV);
    const emit = async (list: readonly Module[]) => {
      const { createApp } = await appWithRegistry(list);
      const res = await createApp().request("/api/synthetic/emit", { method: "POST", headers }, env);
      expect(res.status).toBe(200);
    };

    await emit([emitter]);
    expect(handle).not.toHaveBeenCalled();
    await emit([emitter, listener]);
    expect(handle).toHaveBeenCalledExactlyOnceWith(payload);
  });

  it("PLT-013 AC2: an MCP tool's event reaches a listener only while its module is in modules.ts", async () => {
    const emit = async (list: readonly Module[]) => {
      const { createWorker } = await appWithRegistry(list);
      const worker = createWorker();
      const { access_token } = await connect(worker);
      const res = await mcp(worker, "tools/call", { name: "synthetic_emit", arguments: {} }, access_token);
      expect(await res.text()).toContain("emitted");
    };

    await emit([emitter]);
    expect(handle).not.toHaveBeenCalled();
    await emit([emitter, listener]);
    expect(handle).toHaveBeenCalledExactlyOnceWith(payload);
  });
});
