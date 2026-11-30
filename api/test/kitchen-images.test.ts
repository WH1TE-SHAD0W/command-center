import { createExecutionContext, createMessageBatch, env, getQueueResult } from "cloudflare:test";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import { createDb } from "../src/db";
import { attachPhoto, createRecipe, resizePhoto, variantKey } from "../src/services/kitchen";
import worker from "../src/worker";
import { accessHeaders } from "./helpers/access";

// Synthetic images and recipes only (the repository is public).
const app = createApp();
const db = createDb(env.DB);
let auth: Record<string, string>;
beforeAll(async () => {
  auth = await accessHeaders(env.OAUTH_KV);
});

const crc = (data: Uint8Array) => {
  let value = 0xffffffff;
  for (const byte of data) {
    value ^= byte;
    for (let i = 0; i < 8; i++) value = (value >>> 1) ^ (0xedb88320 & -(value & 1));
  }
  return (value ^ 0xffffffff) >>> 0;
};

function chunk(type: string, data: Uint8Array) {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc(out.subarray(4, 8 + data.length)));
  return out;
}

/** A real grey PNG of the given size. */
async function png(width: number, height: number) {
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 0, 0, 0, 0], 8);
  const rows = new Uint8Array((width + 1) * height);
  const packed = new Blob([rows]).stream().pipeThrough(new CompressionStream("deflate"));
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", new Uint8Array(await new Response(packed).arrayBuffer())),
    chunk("IEND", new Uint8Array()),
  ];
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

async function original(width = 700) {
  const key = `kitchen/${crypto.randomUUID()}.png`;
  const data = await png(width, 20);
  await env.FILES.put(key, data, { httpMetadata: { contentType: "image/png" } });
  return { key, data };
}
const widthOf = async (key: string) => {
  const info = await env.IMAGES.info((await env.FILES.get(key))!.body);
  return "width" in info ? info.width : undefined;
};
const bytesOf = async (key: string) => new Uint8Array(await (await env.FILES.get(key))!.arrayBuffer());
const get = (path: string, headers = auth) => app.request(path, { headers }, env);

describe("#24 resized photos", () => {
  it("KIT-016 AC1: attach_photo queues the resize and does not resize itself", async () => {
    const recipe = await createRecipe(db, { name: "Synthetic Queued", type: "main" });
    const { key } = await original();
    const send = vi.fn(async () => undefined);
    await attachPhoto(db, env.FILES, { send } as never, recipe.id, { key });
    expect(send).toHaveBeenCalledWith({ key });
    expect(await env.FILES.head(variantKey(key, 320))).toBeNull();
  });

  it("KIT-016 AC2: the consumer stores four WebP copies, never enlarged, and keeps the original", async () => {
    const { key, data } = await original(700);
    const batch = createMessageBatch("command-center-photo-resize", [
      { id: "1", timestamp: new Date(), attempts: 1, body: { key } },
    ]);
    await worker.queue(batch, env);
    expect((await getQueueResult(batch, createExecutionContext())).explicitAcks).toEqual(["1"]);
    for (const [width, expected] of [[320, 320], [640, 640], [960, 700], [1280, 700]]) {
      const copy = variantKey(key, width);
      expect(await widthOf(copy)).toBe(expected);
      expect((await env.FILES.head(copy))!.httpMetadata?.contentType).toBe("image/webp");
    }
    expect(await bytesOf(key)).toEqual(data);
  });

  it("KIT-016 AC3: a failed job is retried, and a rerun keeps the copies already stored", async () => {
    const key = `kitchen/${crypto.randomUUID()}.png`;
    await env.FILES.put(key, "not an image");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const batch = createMessageBatch("command-center-photo-resize", [
      { id: "2", timestamp: new Date(), attempts: 1, body: { key } },
    ]);
    await worker.queue(batch, env);
    expect((await getQueueResult(batch, createExecutionContext())).retryMessages).toMatchObject([{ msgId: "2" }]);
    log.mockRestore();

    const good = await original();
    await env.FILES.put(variantKey(good.key, 320), "kept");
    await resizePhoto(env.FILES, env.IMAGES, { key: good.key });
    expect(new TextDecoder().decode(await bytesOf(variantKey(good.key, 320)))).toBe("kept");
    expect(await env.FILES.head(variantKey(good.key, 640))).not.toBeNull();
  });

  it("KIT-012 AC1, AC4: serves the original uncached until the copy exists, then the copy", async () => {
    const { key, data } = await original();
    const before = await get(`/img/${key}?w=320`);
    expect(before.headers.get("Cache-Control")).toBe("no-store");
    expect(new Uint8Array(await before.arrayBuffer())).toEqual(data);

    await resizePhoto(env.FILES, env.IMAGES, { key });
    const after = await get(`/img/${key}?w=320`);
    expect(after.status).toBe(200);
    expect(after.headers.get("Content-Type")).toBe("image/webp");
    expect(after.headers.get("Cache-Control")).toContain("immutable");
    expect(new Uint8Array(await after.arrayBuffer())).toEqual(await bytesOf(variantKey(key, 320)));
  });

  it("KIT-012 AC2: an unknown key gets 404, a missing or other width 400", async () => {
    const { key } = await original();
    expect((await get(`/img/kitchen/${crypto.randomUUID()}.png?w=320`)).status).toBe(404);
    expect((await get("/img/kitchen/other.txt?w=320")).status).toBe(404);
    for (const query of ["", "?w=100", "?w=320&x=1"]) {
      expect((await get(`/img/${key}${query}`)).status, query).toBe(400);
    }
  });

  it("KIT-012 AC3: without an Access JWT an image gets 401", async () => {
    const { key } = await original();
    expect((await get(`/img/${key}?w=320`, {})).status).toBe(401);
  });
});
