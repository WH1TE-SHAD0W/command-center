import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp, createWorker } from "../src/app";
import { createDb } from "../src/db";
import { createRecipe, createUpload } from "../src/services/kitchen";
import { connect, mcp, rpcResult } from "./helpers/oauth";

// Synthetic bytes and recipes only (the repository is public).
const app = createApp();
const db = createDb(env.DB);

const bytes = (signature: number[], size = 64) => {
  const data = new Uint8Array(size).fill(7);
  data.set(signature);
  return data;
};
const JPEG = bytes([0xff, 0xd8, 0xff, 0xe0]);
const PNG = bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const WEBP = bytes([0x52, 0x49, 0x46, 0x46, 1, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);

const put = (token: string, body: Uint8Array, type = "image/jpeg", length: number | null = body.length) =>
  app.request(
    `/uploads/${token}`,
    {
      method: "PUT",
      headers: { "Content-Type": type, ...(length === null ? {} : { "Content-Length": String(length) }) },
      body: body as BodyInit,
    },
    env,
  );
const stored = async () => (await env.FILES.list({ prefix: "kitchen/" })).objects.length;

const worker = createWorker();
let auth: string;
async function tool(name: string, args: object) {
  const res = await mcp(worker, "tools/call", { name, arguments: args }, auth);
  const { result, error } = await rpcResult<{ content: { text: string }[]; isError?: boolean }>(res);
  return { failed: Boolean(error ?? result?.isError), text: result?.content[0]?.text ?? "" };
}

describe("#23 photo uploads", () => {
  beforeAll(async () => {
    auth = (await connect(worker)).access_token;
  });

  it("KIT-011 AC1: request_upload returns a one-time path that lasts 10 minutes", async () => {
    const before = Date.now();
    const { text } = await tool("request_upload", {});
    const reply = JSON.parse(text);
    expect(reply.path).toMatch(/^\/uploads\/[0-9a-f]{64}$/);
    expect(reply.max_bytes).toBe(20 * 1024 * 1024);
    expect(reply.types).toEqual(["image/jpeg", "image/png", "image/webp"]);
    const lasts = Date.parse(reply.expires_at) - before;
    expect(lasts).toBeGreaterThan(9 * 60_000);
    expect(lasts).toBeLessThanOrEqual(11 * 60_000);
    const rows = await env.DB.prepare("SELECT token_hash FROM kitchen_upload_tokens").all();
    expect(JSON.stringify(rows.results)).not.toContain(reply.path.split("/")[2]);
  });

  it("KIT-011 AC2: each allowed type is stored under kitchen/<uuid>.<ext>, unchanged", async () => {
    for (const [type, data, ext] of [
      ["image/jpeg", JPEG, "jpg"],
      ["image/png", PNG, "png"],
      ["image/webp", WEBP, "webp"],
    ] as const) {
      const res = await put((await createUpload(db)).token, data, type);
      expect(res.status).toBe(201);
      const { key } = (await res.json()) as { key: string };
      expect(key).toMatch(new RegExp(`^kitchen/[0-9a-f-]{36}\\.${ext}$`));
      const object = (await env.FILES.get(key))!;
      expect(new Uint8Array(await object.arrayBuffer())).toEqual(data);
      expect(object.httpMetadata?.contentType).toBe(type);
    }
  });

  it("KIT-011 AC3: unknown, used and expired tokens get 404", async () => {
    const { token } = await createUpload(db);
    expect((await put(token, JPEG)).status).toBe(201);
    const old = await createUpload(db, new Date(Date.now() - 11 * 60_000));
    const before = await stored();
    for (const bad of [token, old.token, "0".repeat(64)]) {
      expect((await put(bad, JPEG)).status).toBe(404);
    }
    expect(await stored()).toBe(before);
  });

  it("KIT-011 AC3: a refused attempt stores nothing and keeps the link usable", async () => {
    const { token } = await createUpload(db);
    const before = await stored();
    expect((await put(token, JPEG, "image/gif")).status).toBe(415);
    expect((await put(token, PNG, "image/jpeg")).status).toBe(415);
    expect((await put(token, new Uint8Array([0xff]), "image/jpeg")).status).toBe(415);
    expect((await put(token, JPEG, "image/jpeg", null)).status).toBe(411);
    expect((await put(token, JPEG, "image/jpeg", 20 * 1024 * 1024 + 1)).status).toBe(413);
    expect(await stored()).toBe(before);
    expect((await put(token, JPEG)).status).toBe(201);
  });

  it("KIT-011 AC2: a body that differs from its declared length is not stored", async () => {
    const { token } = await createUpload(db);
    const before = await stored();
    expect((await put(token, JPEG, "image/jpeg", JPEG.length + 10)).status).toBe(500);
    expect((await put(token, JPEG, "image/jpeg", JPEG.length - 10)).status).toBe(500);
    expect(await stored()).toBe(before);
    expect((await put(token, JPEG)).status).toBe(201);
  });

  it("KIT-011 AC4: attach_photo links a stored key once, and refuses others", async () => {
    const first = await createRecipe(db, { name: "Synthetic Photographed", type: "main" });
    const second = await createRecipe(db, { name: "Synthetic Other Plate", type: "main" });
    const { key } = (await (await put((await createUpload(db)).token, JPEG)).json()) as { key: string };
    const attached = await tool("attach_photo", { id: first.id, key });
    expect(attached.failed).toBe(false);
    expect(await tool("attach_photo", { id: first.id, key })).toEqual(attached);
    expect((await tool("attach_photo", { id: second.id, key })).failed).toBe(true);
    const missing = "kitchen/00000000-0000-0000-0000-000000000000.jpg";
    expect(await tool("attach_photo", { id: first.id, key: missing })).toEqual({
      failed: true,
      text: "Refused: no uploaded photo has this key.",
    });
    expect((await tool("attach_photo", { id: "missing", key })).failed).toBe(true);
    expect((await tool("attach_photo", { id: first.id, key: "../secret" })).failed).toBe(true);
  });
});
