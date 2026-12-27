import { env } from "cloudflare:test";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { z } from "zod";
import { createDb } from "../src/db";
import { checkinSubmittedPayload, createEventBus, eventCatalog } from "../src/events";
import type { ListeningModule } from "../src/events/bus";
import { diary } from "../src/schema/checkins";
import {
  CheckinDuplicateError,
  CheckinValidationError,
  submitCheckin,
  updateCheckin,
} from "../src/services/checkins";
import { CHECKIN_LIMITS } from "../src/validation/checkins";

const CHECKIN_TEXT_LIMIT = CHECKIN_LIMITS.text;

// The check-ins submit service (#70). Synthetic questions and answers only (the repository is
// public). The local D1 is shared by the tests in this file, so every test uses its own days and
// external ids, and the clock is passed in so that the day is deterministic.

const db = createDb(env.DB);
const quietBus = createEventBus(eventCatalog, []);

/** A marker that must never appear in a log or an error (CHK-002 AC4). */
const MARKER = "SYNTHETIC-ANSWER-MARKER";

function input(label: string, extra: Record<string, unknown> = {}) {
  return {
    externalId: `synthetic-submit-${label}`,
    answers: [{ question: "Synthetic question one?", answer: "A synthetic answer." }],
    ...extra,
  };
}

async function rowsForDay(day: string) {
  return db.query.diary.findMany({ where: eq(diary.day, day) });
}

async function rowsForExternalId(externalId: string) {
  return db.query.diary.findMany({ where: eq(diary.externalId, externalId) });
}

/** The field names a refused input reports; the message itself is checked separately. */
async function refusedFields(run: () => Promise<unknown>): Promise<string[]> {
  try {
    await run();
  } catch (error) {
    if (error instanceof CheckinValidationError) return Object.keys(error.fields).sort();
    throw error;
  }
  throw new Error("expected the input to be refused");
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("check-in submit: the input and the one-per-day rule", () => {
  it("CHK-002 AC1: a valid submission is stored with its answers unchanged and acknowledged", async () => {
    const now = new Date("2040-01-15T12:00:00Z");
    const data = input("ac1-valid", { day: "2040-01-10" });
    const ack = await submitCheckin(db, quietBus, data, now);

    expect(ack).toEqual({ id: expect.any(Number), day: "2040-01-10", duplicate: false });
    const [stored] = await rowsForDay("2040-01-10");
    expect(stored.answers).toEqual(data.answers);
    expect(stored.externalId).toBe("synthetic-submit-ac1-valid");
  });

  it("CHK-002 AC1: a missing external id, an empty answer list and habit ticks are refused", async () => {
    const now = new Date("2040-01-15T12:00:00Z");
    expect(await refusedFields(() => submitCheckin(db, quietBus, input("ac1-blank", { externalId: "  " }), now))).toEqual(["externalId"]);
    expect(await refusedFields(() => submitCheckin(db, quietBus, input("ac1-none", { answers: [] }), now))).toEqual(["answers"]);
    expect(
      await refusedFields(() =>
        submitCheckin(db, quietBus, input("ac1-ticks", { day: "2040-01-11", ticks: [{ habit: 1 }] }), now),
      ),
    ).toEqual(["input"]);
    expect(await rowsForDay("2040-01-11")).toEqual([]);
  });

  it("CHK-002 AC2: a second check-in for the same day is refused with the first one's id and day", async () => {
    const now = new Date("2040-01-15T12:00:00Z");
    const first = await submitCheckin(db, quietBus, input("ac2-first", { day: "2040-01-12" }), now);

    const refused = await submitCheckin(db, quietBus, input("ac2-second", { day: "2040-01-12" }), now).catch(
      (error: unknown) => error,
    );

    expect(refused).toBeInstanceOf(CheckinDuplicateError);
    expect((refused as CheckinDuplicateError).checkinId).toBe(first.id);
    expect((refused as CheckinDuplicateError).day).toBe("2040-01-12");
    expect(await rowsForDay("2040-01-12")).toHaveLength(1);
  });

  it("CHK-002 AC3: a retry with the same external id stores nothing and returns the original acknowledgement", async () => {
    const first = await submitCheckin(
      db,
      quietBus,
      input("ac3-retry", { day: "2040-01-13" }),
      new Date("2040-01-15T12:00:00Z"),
    );

    // A retry sent later, with no day: the original day still wins.
    const retry = await submitCheckin(db, quietBus, input("ac3-retry"), new Date("2040-01-20T12:00:00Z"));

    expect(retry).toEqual({ id: first.id, day: "2040-01-13", duplicate: true });
    expect(await rowsForExternalId("synthetic-submit-ac3-retry")).toHaveLength(1);
    expect(await rowsForDay("2040-01-20")).toEqual([]);
  });

  it("CHK-002 AC4: answers never appear in an error or in a log", async () => {
    const now = new Date("2040-01-15T12:00:00Z");
    const logged: unknown[][] = [];
    for (const method of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
        logged.push(args);
      });
    }

    // A refused answer that carries the marker.
    const tooLong = input("ac4-long", {
      day: "2040-01-14",
      answers: [{ question: "Synthetic question?", answer: `${MARKER} ${"x".repeat(2001)}` }],
    });
    const refused = await submitCheckin(db, quietBus, tooLong, now).catch((error: unknown) => error);
    expect(JSON.stringify(refused)).not.toContain(MARKER);
    expect(String((refused as Error).message)).not.toContain(MARKER);

    // A successful submit with the marker, then a duplicate for the same day.
    await submitCheckin(
      db,
      quietBus,
      input("ac4-ok", { day: "2040-01-14", answers: [{ question: "Q?", answer: MARKER }] }),
      now,
    );
    const duplicate = await submitCheckin(
      db,
      quietBus,
      input("ac4-dup", { day: "2040-01-14", answers: [{ question: "Q?", answer: MARKER }] }),
      now,
    ).catch((error: unknown) => error);
    expect(duplicate).toBeInstanceOf(CheckinDuplicateError);
    expect(JSON.stringify(duplicate)).not.toContain(MARKER);

    expect(JSON.stringify(logged)).not.toContain(MARKER);
  });

  it("CHK-002 AC5: 20 answers and 2000 characters are accepted; more is refused with field errors", async () => {
    // The clock is past the days used below, so none of them is a future day.
    const now = new Date("2040-01-30T12:00:00Z");
    const twenty =Array.from({ length: 20 }, (_, i) => ({ question: `Synthetic question ${i}?`, answer: "a" }));
    const ack = await submitCheckin(db, quietBus, input("ac5-twenty", { day: "2040-01-21", answers: twenty }), now);
    expect(ack.duplicate).toBe(false);

    const twentyOne = Array.from({ length: 21 }, (_, i) => ({ question: `Q${i}?`, answer: "a" }));
    expect(await refusedFields(() => submitCheckin(db, quietBus, input("ac5-21", { day: "2040-01-23", answers: twentyOne }), now))).toEqual(["answers"]);

    const exact = "q".repeat(CHECKIN_TEXT_LIMIT);
    const exactAck = await submitCheckin(
      db,
      quietBus,
      input("ac5-exact", { day: "2040-01-22", answers: [{ question: exact, answer: exact }] }),
      now,
    );
    expect(exactAck.duplicate).toBe(false);

    expect(
      await refusedFields(() =>
        submitCheckin(db, quietBus, input("ac5-q", { day: "2040-01-24", answers: [{ question: "q".repeat(CHECKIN_TEXT_LIMIT + 1), answer: "a" }] }), now),
      ),
    ).toEqual(["answers.0.question"]);
    expect(
      await refusedFields(() =>
        submitCheckin(db, quietBus, input("ac5-a", { day: "2040-01-25", answers: [{ question: "Q?", answer: "a".repeat(CHECKIN_TEXT_LIMIT + 1) }] }), now),
      ),
    ).toEqual(["answers.0.answer"]);
    expect(
      await refusedFields(() =>
        submitCheckin(db, quietBus, input("ac5-blank", { day: "2040-01-26", answers: [{ question: "   ", answer: "a" }] }), now),
      ),
    ).toEqual(["answers.0.question"]);
  });
});

describe("check-in submit: the day (CHK-003)", () => {
  it("CHK-003 AC1: without a day, a check-in at 01:30 Dublin time counts for the previous day", async () => {
    // January is on GMT, so 01:30 UTC is 01:30 in Dublin, before the 03:00 cutoff.
    const early = await submitCheckin(db, quietBus, input("ac1-early"), new Date("2040-01-16T01:30:00Z"));
    expect(early.day).toBe("2040-01-15");

    // 03:00 is the cutoff itself, so that check-in counts for the day it was made on.
    const cutoff = await submitCheckin(db, quietBus, input("ac1-cutoff"), new Date("2040-01-16T03:00:00Z"));
    expect(cutoff.day).toBe("2040-01-16");
  });

  it("CHK-003 AC2: a future day is refused, today and a past backfill are accepted", async () => {
    const now = new Date("2040-01-18T12:00:00Z");
    expect(await refusedFields(() => submitCheckin(db, quietBus, input("ac2-future", { day: "2040-01-19" }), now))).toEqual(["day"]);
    expect(await rowsForDay("2040-01-19")).toEqual([]);

    const today = await submitCheckin(db, quietBus, input("ac2-today", { day: "2040-01-18" }), now);
    expect(today).toEqual({ id: expect.any(Number), day: "2040-01-18", duplicate: false });

    const backfill = await submitCheckin(db, quietBus, input("ac2-backfill", { day: "2040-01-03" }), now);
    expect(backfill.day).toBe("2040-01-03");
  });

  it("CHK-003 AC2: a day that is not a real YYYY-MM-DD date is refused", async () => {
    const now = new Date("2040-01-18T12:00:00Z");
    expect(await refusedFields(() => submitCheckin(db, quietBus, input("ac2-feb30", { day: "2040-02-30" }), now))).toEqual(["day"]);
    expect(await refusedFields(() => submitCheckin(db, quietBus, input("ac2-shape", { day: "18/01/2040" }), now))).toEqual(["day"]);
  });
});

describe("check-in submit: the event after a submission (PLT-013)", () => {
  it("the event carries the check-in's id, day and submission time, and never the answers", async () => {
    const seen: z.output<typeof checkinSubmittedPayload>[] = [];
    const listening: ListeningModule<typeof eventCatalog> = {
      name: "synthetic-listener",
      listeners: [{ event: "checkin.submitted", handle: (payload) => void seen.push(payload) }],
    };
    const bus = createEventBus(eventCatalog, [listening]);

    const ack = await submitCheckin(db, bus, input("event-payload", { day: "2040-02-01" }), new Date("2040-02-01T20:00:00Z"));

    expect(seen).toHaveLength(1);
    expect(Object.keys(seen[0]).sort()).toEqual(["checkin_id", "day", "submitted_at"]);
    expect(seen[0]).toEqual({ checkin_id: ack.id, day: "2040-02-01", submitted_at: "2040-02-01T20:00:00.000Z" });
  });

  it("a submission with no listener registered still succeeds", async () => {
    const ack = await submitCheckin(db, quietBus, input("event-none", { day: "2040-02-02" }), new Date("2040-02-02T20:00:00Z"));
    expect(ack.duplicate).toBe(false);
    expect(await rowsForDay("2040-02-02")).toHaveLength(1);
  });

  it("a listener that throws does not fail the submission, and nothing sensitive is logged", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const listening: ListeningModule<typeof eventCatalog> = {
      name: "synthetic-failing",
      listeners: [
        {
          event: "checkin.submitted",
          handle: () => {
            throw new Error(`failing with ${MARKER}`);
          },
        },
      ],
    };
    const bus = createEventBus(eventCatalog, [listening]);

    const ack = await submitCheckin(
      db,
      bus,
      input("event-throws", { day: "2040-02-03", answers: [{ question: "Q?", answer: MARKER }] }),
      new Date("2040-02-03T20:00:00Z"),
    );

    expect(ack.duplicate).toBe(false);
    expect(await rowsForDay("2040-02-03")).toHaveLength(1);
    expect(JSON.stringify(errors.mock.calls)).not.toContain(MARKER);
  });

  it("a retry with the same external id does not dispatch the event again", async () => {
    const seen: unknown[] = [];
    const listening: ListeningModule<typeof eventCatalog> = {
      name: "synthetic-counter",
      listeners: [{ event: "checkin.submitted", handle: (payload) => void seen.push(payload) }],
    };
    const bus = createEventBus(eventCatalog, [listening]);

    await submitCheckin(db, bus, input("event-retry", { day: "2040-02-04" }), new Date("2040-02-04T20:00:00Z"));
    const retry = await submitCheckin(db, bus, input("event-retry"), new Date("2040-02-05T20:00:00Z"));

    expect(retry.duplicate).toBe(true);
    expect(seen).toHaveLength(1);
  });
});

describe("check-in update: a failing database (CHK-005)", () => {
  it("CHK-005 AC2: a failed update throws an error that does not carry the answers", async () => {
    // A trigger makes the real driver fail, so its message has the shape production would see.
    const ack = await submitCheckin(db, quietBus, input("update-fails", { day: "2040-03-01" }), new Date("2040-03-01T20:00:00Z"));
    await env.DB.prepare(
      "CREATE TRIGGER synthetic_refuse BEFORE UPDATE ON diary BEGIN SELECT RAISE(ABORT, 'synthetic refusal'); END",
    ).run();
    try {
      const error = await updateCheckin(db, { id: ack.id, answers: [{ question: "Q?", answer: MARKER }] }).catch(
        (e: unknown) => e as Error,
      );
      expect(error).toBeInstanceOf(Error);
      expect(`${(error as Error).message} ${String((error as Error).cause)}`).not.toContain(MARKER);
      expect((error as Error).message).toBe("check-in could not be stored");
    } finally {
      await env.DB.prepare("DROP TRIGGER synthetic_refuse").run();
    }
  });
});
