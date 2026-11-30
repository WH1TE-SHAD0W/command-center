import type { APIContext, MiddlewareNext } from "astro";
import { afterEach, describe, expect, it } from "vitest";
import { onRequest } from "../src/middleware";
import { env } from "./stubs/cloudflare-workers";

afterEach(() => {
  delete env.API;
});

describe("#24 images through the web worker", () => {
  it("KIT-012 AC3: forwards /img/* over the binding with only the Access assertion", async () => {
    const seen: Request[] = [];
    env.API = {
      fetch: async (input: string, init: RequestInit) => {
        seen.push(new Request(input, init));
        return new Response("synthetic image");
      },
    } as unknown as Fetcher;
    const url = new URL("https://app.example.test/img/kitchen/synthetic.jpg?w=320");
    const request = new Request(url, {
      headers: { "Cf-Access-Jwt-Assertion": "synthetic.jwt", Cookie: "synthetic=1" },
    });
    const next = (async () => new Response("page")) as MiddlewareNext;
    const res = (await onRequest({ request, url } as APIContext, next)) as Response;

    expect(await res.text()).toBe("synthetic image");
    expect(new URL(seen[0].url).pathname).toBe("/img/kitchen/synthetic.jpg");
    expect(new URL(seen[0].url).search).toBe("?w=320");
    expect([...seen[0].headers.keys()]).toEqual(["cf-access-jwt-assertion"]);
  });
});
