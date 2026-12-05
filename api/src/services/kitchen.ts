import { and, asc, desc, eq, gt, isNull, sql } from "drizzle-orm";
import type { z } from "zod";
import type { Db } from "../db";
import { ImageWidth } from "../enums/image-width";
import { PhotoType } from "../enums/photo-type";
import {
  kitchenRecipePhotos,
  kitchenRecipes,
  kitchenUploadTokens,
  type KitchenRecipe,
  type KitchenRecipePhoto,
  type NewKitchenRecipe,
} from "../schema/kitchen";
import {
  attachPhotoSchema,
  photoQuerySchema,
  UPLOAD_MAX_BYTES,
  UPLOAD_TTL_MS,
  createRecipeSchema,
  searchRecipesSchema,
  unarchiveRecipeSchema,
  updateRecipeSchema,
} from "../validation/kitchen";

/** The kitchen's logic, and the only place that queries its tables (ADR 0011). */

/** Invalid input, as messages per field path (`ingredients.0.name`). The input is never echoed. */
export class RecipeValidationError extends Error {
  constructor(readonly fields: Record<string, string[]>) {
    super("invalid recipe input");
    this.name = "RecipeValidationError";
  }
}

/** An active recipe already has this name and variant (KIT-005). */
export class DuplicateRecipeError extends Error {
  constructor(readonly existing: { id: string; name: string }) {
    super("a recipe with this name and variant already exists");
    this.name = "DuplicateRecipeError";
  }
}

export class RecipeNotFoundError extends Error {
  constructor(readonly id: string) {
    super("recipe not found");
    this.name = "RecipeNotFoundError";
  }
}

/**
 * What may be logged about an unexpected failure: its type, the SQLite code and a missing table's
 * name. Never the message itself, which can carry recipe values.
 */
export function failureReason(error: unknown): string {
  if (!(error instanceof Error)) return "unknown";
  const detail = String(error.cause ?? error.message).match(/no such table: \w+|SQLITE_[A-Z_]+/g);
  return [error.name, ...(detail ?? [])].join(", ");
}

export function parseInput<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const parsed = schema.safeParse(input);
  if (parsed.success) return parsed.data;
  const fields: Record<string, string[]> = {};
  for (const issue of parsed.error.issues) {
    const path = issue.path.join(".") || "input";
    (fields[path] ??= []).push(issue.message);
  }
  throw new RecipeValidationError(fields);
}

/**
 * Folds a name or variant label for comparison: no case, no accents, single spaces. Only the
 * combining accents U+0300-U+036F are dropped, so marks that change a letter in other scripts
 * (Japanese kana) stay, and NFC puts decomposed syllables (Korean) back together.
 */
export function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function foldName(name: string): string {
  const folded = fold(name);
  if (!folded) throw new RecipeValidationError({ name: ["name must contain visible characters"] });
  return folded;
}

async function findActive(db: Db, nameNormalized: string, variant: string) {
  const [row] = await db
    .select({ id: kitchenRecipes.id, name: kitchenRecipes.name })
    .from(kitchenRecipes)
    .where(
      and(
        eq(kitchenRecipes.nameNormalized, nameNormalized),
        eq(kitchenRecipes.variant, variant),
        isNull(kitchenRecipes.archivedAt),
      ),
    )
    .limit(1);
  return row;
}

/**
 * Runs a write that would make `(nameNormalized, variant)` an active recipe, refusing a duplicate.
 * `ownId` is the recipe being written, which does not count against itself. The unique index
 * settles two writes racing past the first check.
 */
async function guardDuplicate<T>(
  db: Db,
  nameNormalized: string,
  variant: string,
  ownId: string | null,
  write: () => Promise<T>,
): Promise<T> {
  const refuse = async () => {
    const existing = await findActive(db, nameNormalized, variant);
    if (existing && existing.id !== ownId) throw new DuplicateRecipeError(existing);
  };
  await refuse();
  try {
    return await write();
  } catch (error) {
    await refuse();
    throw error;
  }
}

export async function createRecipe(db: Db, input: unknown): Promise<KitchenRecipe> {
  const data = parseInput(createRecipeSchema, input);
  const nameNormalized = foldName(data.name);
  const variant = fold(data.variant ?? "");

  return guardDuplicate(db, nameNormalized, variant, null, async () => {
    const [created] = await db
      .insert(kitchenRecipes)
      .values({ ...data, nameNormalized, variant, tags: [...new Set(data.tags ?? [])] })
      .returning();
    return created;
  });
}

/**
 * Active recipes matching every word of the query as the start of a word in the name, a tag or an
 * ingredient name, ignoring case and accents (KIT-008). Only letters and digits reach the FTS
 * expression, each quoted, and it is bound as a parameter. Raw SQL is for FTS5 only (ADR 0010).
 */
export async function searchRecipes(db: Db, input: unknown): Promise<KitchenRecipe[]> {
  const { q } = parseInput(searchRecipesSchema, input);
  const match = fold(q)
    .match(/[\p{L}\p{N}]+/gu)!
    .map((word) => `"${word}"*`)
    .join(" ");

  return db
    .select()
    .from(kitchenRecipes)
    .where(
      and(
        isNull(kitchenRecipes.archivedAt),
        sql`${kitchenRecipes.id} IN (SELECT recipe_id FROM kitchen_recipes_fts WHERE kitchen_recipes_fts MATCH ${match})`,
      ),
    )
    .orderBy(asc(kitchenRecipes.nameNormalized), asc(kitchenRecipes.variant));
}

/** One recipe by id, archived ones included (KIT-007). */
export async function getRecipe(db: Db, id: string): Promise<KitchenRecipe> {
  const [row] = await db.select().from(kitchenRecipes).where(eq(kitchenRecipes.id, id)).limit(1);
  if (!row) throw new RecipeNotFoundError(id);
  return row;
}

/**
 * One recipe with its active photos, newest first (KIT-014 AC2). The MCP `get_recipe` tool keeps
 * using `getRecipe`, so it does not return photos.
 */
export async function getRecipeWithPhotos(db: Db, id: string) {
  const recipe = await getRecipe(db, id);
  const photos = await db
    .select({
      id: kitchenRecipePhotos.id,
      r2Key: kitchenRecipePhotos.r2Key,
      createdAt: kitchenRecipePhotos.createdAt,
    })
    .from(kitchenRecipePhotos)
    .where(and(eq(kitchenRecipePhotos.recipeId, id), isNull(kitchenRecipePhotos.archivedAt)))
    .orderBy(desc(kitchenRecipePhotos.createdAt), desc(kitchenRecipePhotos.id));
  return { ...recipe, photos };
}

/** Recipes by name; archived ones only on request (KIT-007). */
export async function listRecipes(
  db: Db,
  { includeArchived = false }: { includeArchived?: boolean } = {},
): Promise<KitchenRecipe[]> {
  return db
    .select()
    .from(kitchenRecipes)
    .where(includeArchived ? undefined : isNull(kitchenRecipes.archivedAt))
    .orderBy(asc(kitchenRecipes.nameNormalized), asc(kitchenRecipes.variant));
}

async function write(db: Db, id: string, values: Partial<NewKitchenRecipe>): Promise<KitchenRecipe> {
  const [row] = await db.update(kitchenRecipes).set(values).where(eq(kitchenRecipes.id, id)).returning();
  return row;
}

/** Changes only the given fields (KIT-006). */
export async function updateRecipe(db: Db, id: string, input: unknown): Promise<KitchenRecipe> {
  const data = parseInput(updateRecipeSchema, input);
  const current = await getRecipe(db, id);
  if (Object.keys(data).length === 0) return current;

  const nameNormalized = data.name === undefined ? current.nameNormalized : foldName(data.name);
  const variant = data.variant === undefined ? current.variant : fold(data.variant);
  const values = {
    ...data,
    nameNormalized,
    variant,
    ...(data.tags ? { tags: [...new Set(data.tags)] } : {}),
  };

  // An archived recipe cannot collide: only active ones are unique (KIT-003).
  if (current.archivedAt) return write(db, id, values);
  return guardDuplicate(db, nameNormalized, variant, id, () => write(db, id, values));
}

/** Archives, never removes (ADR 0009). Archiving again keeps the first time. */
export async function archiveRecipe(db: Db, id: string): Promise<KitchenRecipe> {
  const current = await getRecipe(db, id);
  if (current.archivedAt) return current;
  return write(db, id, { archivedAt: new Date() });
}

/** Makes a recipe active again, unless an active one has its name and variant (KIT-007 AC4). */
export async function unarchiveRecipe(db: Db, id: string, input: unknown = {}): Promise<KitchenRecipe> {
  const data = parseInput(unarchiveRecipeSchema, input);
  const current = await getRecipe(db, id);
  if (!current.archivedAt) return current;

  const variant = data.variant === undefined ? current.variant : fold(data.variant);
  return guardDuplicate(db, current.nameNormalized, variant, id, () =>
    write(db, id, { archivedAt: null, variant }),
  );
}

/** A refused upload or attachment (KIT-011), with the HTTP status that says why. */
export class UploadError extends Error {
  constructor(
    readonly status: 404 | 409 | 411 | 413 | 415,
    message: string,
  ) {
    super(message);
    this.name = "UploadError";
  }
}

const hex = (bytes: ArrayBuffer) =>
  [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");

const hashToken = async (token: string) =>
  hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));

/** A new one-time upload token. Only its hash is stored. */
export async function createUpload(db: Db, now = new Date()) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
  const expiresAt = new Date(now.getTime() + UPLOAD_TTL_MS);
  await db.insert(kitchenUploadTokens).values({ tokenHash: await hashToken(token), expiresAt });
  return { token, expiresAt };
}

const startsWith = (bytes: Uint8Array, signature: number[], at = 0) =>
  signature.every((byte, index) => bytes[at + index] === byte);

/** What each allowed type's file begins with, and its extension. */
const PHOTO_FORMATS: Record<PhotoType, { ext: string; matches: (head: Uint8Array) => boolean }> = {
  [PhotoType.Jpeg]: { ext: "jpg", matches: (head) => startsWith(head, [0xff, 0xd8, 0xff]) },
  [PhotoType.Png]: {
    ext: "png",
    matches: (head) => startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
  [PhotoType.Webp]: {
    ext: "webp",
    // "RIFF", four bytes of length, "WEBP".
    matches: (head) =>
      startsWith(head, [0x52, 0x49, 0x46, 0x46]) && startsWith(head, [0x57, 0x45, 0x42, 0x50], 8),
  },
};

const SIGNATURE_BYTES = 12;

export interface Upload {
  contentType: string | undefined;
  contentLength: string | undefined;
  body: ReadableStream<Uint8Array> | null;
}

/** Reads until the signature can be checked; returns the chunks read so they can be replayed. */
async function readHead(reader: ReadableStreamDefaultReader<Uint8Array>) {
  const chunks: Uint8Array[] = [];
  const head = new Uint8Array(SIGNATURE_BYTES);
  let size = 0;
  while (size < SIGNATURE_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    head.set(value.subarray(0, SIGNATURE_BYTES - Math.min(size, SIGNATURE_BYTES)), size);
    size += value.length;
    chunks.push(value);
  }
  return { chunks, head };
}

/**
 * Streams one upload into R2 and returns its key. Everything is checked before the token is
 * claimed, and a failed write gives it back, so only a successful upload uses it up (KIT-011).
 * The claim is one conditional update, so two uploads cannot both use a token.
 */
export async function storeUpload(db: Db, files: R2Bucket, token: string, upload: Upload) {
  const tokenHash = await hashToken(token);
  const usable = () =>
    and(
      eq(kitchenUploadTokens.tokenHash, tokenHash),
      isNull(kitchenUploadTokens.usedAt),
      gt(kitchenUploadTokens.expiresAt, new Date()),
    );
  const refused = () => new UploadError(404, "this upload link is unknown, used or expired");
  const [known] = await db.select().from(kitchenUploadTokens).where(usable()).limit(1);
  if (!known) throw refused();

  const type = Object.values(PhotoType).find((value) => value === upload.contentType);
  if (!type) throw new UploadError(415, "only jpeg, png and webp photos are accepted");
  const length = Number(upload.contentLength);
  if (!upload.body || !Number.isInteger(length) || length <= 0) {
    throw new UploadError(411, "the upload needs its length");
  }
  if (length > UPLOAD_MAX_BYTES) throw new UploadError(413, "the photo is over 20 MB");

  const reader = upload.body.getReader();
  const { chunks, head } = await readHead(reader);
  const format = PHOTO_FORMATS[type];
  if (!format.matches(head)) {
    await reader.cancel();
    throw new UploadError(415, "the file is not the type it says it is");
  }

  const key = `kitchen/${crypto.randomUUID()}.${format.ext}`;
  const claimed = await db
    .update(kitchenUploadTokens)
    .set({ usedAt: new Date(), r2Key: key })
    .where(usable())
    .returning();
  if (claimed.length === 0) throw refused();

  // R2 needs a stream of known length; a body that differs from it fails the write.
  const { readable, writable } = new FixedLengthStream(length);
  const pump = async () => {
    const writer = writable.getWriter();
    try {
      for (const chunk of chunks) await writer.write(chunk);
      for (let next = await reader.read(); !next.done; next = await reader.read()) {
        await writer.write(next.value);
      }
      await writer.close();
    } catch (error) {
      await writer.abort(error).catch(() => {});
      throw error;
    }
  };
  const results = await Promise.allSettled([
    pump(),
    files.put(key, readable, { httpMetadata: { contentType: type } }),
  ]);
  const failure = results.find((result) => result.status === "rejected");
  if (failure) {
    await db
      .update(kitchenUploadTokens)
      .set({ usedAt: null, r2Key: null })
      .where(eq(kitchenUploadTokens.tokenHash, tokenHash));
    throw failure.reason;
  }
  return { key };
}

/**
 * Links an uploaded object to a recipe (KIT-011 AC4) and queues its resizing (KIT-016). Attaching
 * it again queues it again, which fills in any copy that is still missing.
 */
export async function attachPhoto(
  db: Db,
  files: R2Bucket,
  jobs: Pick<Queue<{ key: string }>, "send">,
  recipeId: string,
  input: unknown,
): Promise<KitchenRecipePhoto> {
  const { key } = parseInput(attachPhotoSchema, input);
  await getRecipe(db, recipeId);
  if (!(await files.head(key))) throw new UploadError(404, "no uploaded photo has this key");

  await db.insert(kitchenRecipePhotos).values({ recipeId, r2Key: key }).onConflictDoNothing();
  const [photo] = await db
    .select()
    .from(kitchenRecipePhotos)
    .where(eq(kitchenRecipePhotos.r2Key, key))
    .limit(1);
  if (photo.recipeId !== recipeId) {
    throw new UploadError(409, "this photo is already on another recipe");
  }
  await jobs.send({ key });
  return photo;
}

/** Where the copy of one width is stored, next to its original. */
export const variantKey = (key: string, width: ImageWidth) =>
  `${key.slice(0, key.lastIndexOf("."))}/w${width}.webp`;

const WIDTHS = Object.values(ImageWidth).filter((value) => typeof value === "number");

/**
 * Stores the WebP copies of a photo that are still missing (KIT-016). `scale-down` never enlarges.
 * The original is only read.
 */
export async function resizePhoto(files: R2Bucket, images: ImagesBinding, job: unknown) {
  const { key } = parseInput(attachPhotoSchema, job);
  for (const width of WIDTHS) {
    const target = variantKey(key, width);
    if (await files.head(target)) continue;
    const original = await files.get(key);
    if (!original) return;
    const result = await images
      .input(original.body)
      .transform({ width, fit: "scale-down" })
      .output({ format: "image/webp" });
    // R2 needs the length up front, so the copy is read whole before it is stored.
    await files.put(target, await result.response().arrayBuffer(), {
      httpMetadata: { contentType: "image/webp" },
    });
  }
}

/**
 * The copy of a photo at one width, or the original while the copy is not there yet (KIT-012).
 * `null` when there is no such photo.
 */
export async function getPhoto(files: R2Bucket, key: string, input: unknown) {
  const { w } = parseInput(photoQuerySchema, input);
  if (!attachPhotoSchema.safeParse({ key }).success) return null;
  const copy = await files.get(variantKey(key, Number(w)));
  if (copy) return { object: copy, resized: true };
  const original = await files.get(key);
  return original && { object: original, resized: false };
}
