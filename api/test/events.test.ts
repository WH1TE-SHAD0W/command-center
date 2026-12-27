import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { AppEnv } from "../src/app";
import { createAppEvents } from "../src/event-bus";
import { createEventBus, EventRefusedError, eventCatalog } from "../src/events";
import type { ListeningModule } from "../src/events/bus";
import { modules, type Module } from "../src/modules";

// A synthetic catalog: the real catalog holds no events yet (PLT-013 AC1 is about the mechanism).
const catalog = {
  "synthetic.ping": z.object({ count: z.number().int() }),
};

describe("PLT-013 #58 typed synchronous events", () => {
  it("PLT-013 AC1: an unknown event name or a payload of the wrong shape fails to typecheck", () => {
    const bus = createEventBus(catalog, []);
    // Never called: these lines exist only so the typechecker proves the two refusals.
    const typeChecks = () => {
      // @ts-expect-error "synthetic.pong" is not in the catalog
      void bus.emit("synthetic.pong", { count: 1 });
      // @ts-expect-error count must be a number
      void bus.emit("synthetic.ping", { count: "one" });
      void bus.emit("synthetic.ping", { count: 1 });
    };
    expect(typeChecks).toBeTypeOf("function");
  });

  it("PLT-013 AC1: an unknown event name is refused at runtime", async () => {
    const bus = createEventBus(catalog, []);
    await expect(bus.emit("synthetic.pong" as never, { count: 1 } as never)).rejects.toBeInstanceOf(
      EventRefusedError,
    );
  });

  it("PLT-013 AC1: a payload of the wrong shape is refused before any listener runs, without echoing it", async () => {
    let ran = false;
    const bus = createEventBus(catalog, [
      {
        name: "synthetic",
        listeners: [{ event: "synthetic.ping", handle: () => void (ran = true) }],
      },
    ]);
    const refused = await bus.emit("synthetic.ping", { count: "one" } as never).catch((e: unknown) => e);
    expect(refused).toBeInstanceOf(EventRefusedError);
    expect((refused as Error).message).toBe("event refused");
    expect(ran).toBe(false);
  });

  it("PLT-013 AC2: a listener of a listed module runs", async () => {
    const seen: number[] = [];
    const listed: ListeningModule<typeof catalog> = {
      name: "listed",
      listeners: [{ event: "synthetic.ping", handle: (p) => void seen.push(p.count) }],
    };
    const bus = createEventBus(catalog, [listed]);
    await bus.emit("synthetic.ping", { count: 1 });
    expect(seen).toEqual([1]);
  });

  it("PLT-013 AC2: a module not listed in modules.ts never runs when the production bus emits", async () => {
    const handle = vi.fn();
    const unlisted: Module = {
      name: "synthetic-unlisted",
      routes: new Hono<AppEnv>(),
      listeners: [{ event: "checkin.submitted", handle }],
    };
    const payload = { checkin_id: 1, day: "2040-01-01", submitted_at: "2040-01-01T21:30:00.000Z" };

    // No argument: the bus of modules.ts, exactly as createApp and createWorker build it.
    await createAppEvents().emit("checkin.submitted", payload);
    expect(handle).not.toHaveBeenCalled();

    // Listing the module is the only thing that makes the same listener run.
    await createAppEvents([...modules, unlisted]).emit("checkin.submitted", payload);
    expect(handle).toHaveBeenCalledExactlyOnceWith(payload);
  });

  it("PLT-013 AC2: with no listener registered, emitting still succeeds", async () => {
    const bus = createEventBus(catalog, [{ name: "empty" }]);
    expect(await bus.emit("synthetic.ping", { count: 1 })).toEqual({ failures: [] });
  });

  it("PLT-013 AC2: a listener for an event that is not in the catalog is a startup error", () => {
    expect(() =>
      createEventBus(catalog, [
        { name: "broken", listeners: [{ event: "synthetic.pong" as never, handle: () => {} }] },
      ]),
    ).toThrow("not in the catalog");
  });

  it("PLT-013 AC3: listeners run in registration order, and emit waits for each", async () => {
    const order: string[] = [];
    const bus = createEventBus(catalog, [
      {
        name: "first",
        listeners: [
          {
            event: "synthetic.ping",
            handle: async () => {
              await new Promise((resolve) => setTimeout(resolve, 10));
              order.push("first");
            },
          },
        ],
      },
      {
        name: "second",
        listeners: [{ event: "synthetic.ping", handle: () => void order.push("second") }],
      },
    ]);
    await bus.emit("synthetic.ping", { count: 1 });
    expect(order).toEqual(["first", "second"]);
  });

  it("PLT-013 AC5: a throwing listener is recorded and isolated; the others still run", async () => {
    const ran: string[] = [];
    const bus = createEventBus(catalog, [
      {
        name: "broken",
        listeners: [
          {
            event: "synthetic.ping",
            handle: () => {
              throw new Error("synthetic failure");
            },
          },
          {
            event: "synthetic.ping",
            handle: async () => {
              throw new TypeError("synthetic async failure");
            },
          },
        ],
      },
      {
        name: "healthy",
        listeners: [{ event: "synthetic.ping", handle: () => void ran.push("healthy") }],
      },
    ]);
    const result = await bus.emit("synthetic.ping", { count: 2 });
    expect(ran).toEqual(["healthy"]);
    expect(result.failures).toEqual([
      { module: "broken", event: "synthetic.ping", error: "Error" },
      { module: "broken", event: "synthetic.ping", error: "TypeError" },
    ]);
  });

  it("PLT-013 AC5: the emitting action succeeds and keeps what it already wrote", async () => {
    const written: number[] = [];
    const bus = createEventBus(catalog, [
      {
        name: "broken",
        listeners: [
          {
            event: "synthetic.ping",
            handle: () => {
              throw new Error("synthetic failure");
            },
          },
        ],
      },
    ]);
    // A synthetic emitter: it writes first, then emits, the order the services use.
    async function recordAndEmit(count: number) {
      written.push(count);
      return bus.emit("synthetic.ping", { count });
    }
    const result = await recordAndEmit(3);
    expect(written).toEqual([3]);
    expect(result.failures).toHaveLength(1);
  });

  it("PLT-013 AC5: a failure records the error's name, never its message or a non-error value's content", async () => {
    const bus = createEventBus(catalog, [
      {
        name: "broken",
        listeners: [
          {
            event: "synthetic.ping",
            handle: () => {
              throw new Error("synthetic personal text: someone@example.test");
            },
          },
          {
            event: "synthetic.ping",
            handle: () => {
              throw "synthetic raw value";
            },
          },
        ],
      },
    ]);
    const result = await bus.emit("synthetic.ping", { count: 4 });
    const recorded = JSON.stringify(result.failures);
    expect(recorded).not.toContain("personal");
    expect(recorded).not.toContain("example.test");
    expect(recorded).not.toContain("raw value");
    expect(result.failures.map((f) => f.error)).toEqual(["Error", "NonError"]);
  });

  it("PLT-013 AC6: every listener declared in a modules.ts entry is for an event in the catalog", () => {
    // The catalog is empty today, so the declared listener type is `never`; read the event name as a string.
    const declared = modules.flatMap((m) =>
      (m.listeners ?? []).map((l: { event: string }) => ({ module: m.name, event: l.event })),
    );
    const unknown = declared.filter((d) => !Object.hasOwn(eventCatalog, d.event));
    expect(unknown).toEqual([]);
    expect(() => createEventBus(eventCatalog, modules)).not.toThrow();
  });
});
