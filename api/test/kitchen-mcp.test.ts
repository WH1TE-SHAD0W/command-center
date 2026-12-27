import { beforeAll, describe, expect, it, vi } from "vitest";
import { createWorker } from "../src/app";
import { registerKitchenTools } from "../src/mcp/kitchen";
import { connect, mcp, rpcResult } from "./helpers/oauth";

// Synthetic recipes only (the repository is public). The worker uses the real module list.
const worker = createWorker();
let token: string;

type ToolResult = { content: { type: string; text: string }[]; isError?: boolean };

async function tool(name: string, args: object) {
  const res = await mcp(worker, "tools/call", { name, arguments: args }, token);
  const { result, error } = await rpcResult<ToolResult>(res);
  const text = result?.content[0]?.text ?? JSON.stringify(error);
  return { failed: Boolean(error ?? result?.isError), text };
}

const ok = async (name: string, args: object) => {
  const { failed, text } = await tool(name, args);
  expect(failed, text).toBe(false);
  return JSON.parse(text);
};

describe("#22 kitchen MCP tools", () => {
  beforeAll(async () => {
    token = (await connect(worker)).access_token;
  });

  it("KIT-010 AC1: the recipe tools are listed with their input schemas", async () => {
    const res = await mcp(worker, "tools/list", {}, token);
    const { result } = await rpcResult<{ tools: { name: string; inputSchema: { properties: object } }[] }>(res);
    expect(result!.tools.map((t) => t.name).sort()).toEqual([
      "archive_habit",
      "attach_photo",
      "create_habit",
      "create_recipe",
      "get_recipe",
      "list_habits",
      "log_habit_event",
      "request_upload",
      "search_recipes",
      "submit_checkin",
      "update_checkin",
      "update_habit",
      "update_recipe",
    ]);
    const create = result!.tools.find((t) => t.name === "create_recipe")!;
    expect(Object.keys(create.inputSchema.properties)).toEqual(
      expect.arrayContaining(["name", "type", "ingredients", "steps", "variant"]),
    );
  });

  it("KIT-010 AC1: create, search, get and update round-trip", async () => {
    const created = await ok("create_recipe", {
      name: "Synthetic Fazuľová polievka",
      type: "soup",
      ingredients: [{ name: "test beans", amount: 200, unit: "g" }],
    });
    const found = await ok("search_recipes", { q: "fazulova" });
    expect(found.recipes.map((r: { id: string }) => r.id)).toEqual([created.id]);

    const updated = await ok("update_recipe", { id: created.id, servings: 3 });
    expect(updated).toMatchObject({ servings: 3, name: "Synthetic Fazuľová polievka" });
    expect(await ok("get_recipe", { id: created.id })).toEqual(updated);
  });

  it("KIT-010 AC2: input is validated with the kitchen schemas", async () => {
    for (const [name, args] of [
      ["create_recipe", { name: "Synthetic X", type: "feast" }],
      ["create_recipe", { name: "Synthetic X", type: "main", nmae: "typo" }],
      ["update_recipe", { id: "x", servings: 101 }],
      ["search_recipes", { q: "" }],
    ] as const) {
      expect((await tool(name, args)).failed, name).toBe(true);
    }
    expect(await tool("get_recipe", { id: "missing" })).toEqual({ failed: true, text: "No recipe has this id." });
  });

  it("KIT-010 AC1: an unexpected failure is logged without any recipe value", async () => {
    const handlers = new Map<string, (input: object) => Promise<ToolResult>>();
    const server = { registerTool: (name: string, _: unknown, run: never) => handlers.set(name, run) };
    const DB = {
      prepare: () => {
        throw new Error("D1_ERROR: no such table: kitchen_recipes: SQLITE_ERROR near Synthetic Secret");
      },
    };
    registerKitchenTools(server as never, { env: { DB } as never, props: {} as never, events: {} as never });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await handlers.get("create_recipe")!({ name: "Synthetic Secret", type: "main" });

    expect(result.content[0].text).toBe("The kitchen could not complete this. Try again.");
    const logged = log.mock.calls.flat().join(" ");
    expect(logged).toContain("create_recipe failed");
    expect(logged).toContain("no such table: kitchen_recipes");
    expect(logged).not.toContain("Secret");
    log.mockRestore();
  });

  it("KIT-010 AC3: a duplicate reply names the existing recipe and its id", async () => {
    const first = await ok("create_recipe", { name: "Synthetic Strapačky", type: "main" });
    const { failed, text } = await tool("create_recipe", { name: "synthetic strapacky", type: "main" });
    expect(failed).toBe(true);
    expect(text).toContain(`"Synthetic Strapačky" (id ${first.id})`);
    expect(text).toContain("variant label");
    await ok("create_recipe", { name: "synthetic strapacky", type: "main", variant: "baked" });
  });
});
