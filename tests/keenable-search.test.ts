import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";

import type { ToolContext } from "eve/tools";
import type { z } from "zod";

import keenableSearch from "../agent/tools/keenable_search.ts";

type Captured = { url: string; init: RequestInit };
type SearchOutput = { query: string; results: Array<{ title: string; url: string; description: string }> };

describe("keenable_search tool", () => {
  const originalFetch = globalThis.fetch;
  const originalEnv = { BEEBLIO_DATA_DIR: process.env.BEEBLIO_DATA_DIR, KEENABLE_API_KEY: process.env.KEENABLE_API_KEY, KEENABLE_SEND_OBJECTIVE: process.env.KEENABLE_SEND_OBJECTIVE };
  const ctx = { abortSignal: new AbortController().signal } as unknown as ToolContext;
  let dir: string;
  let calls: Captured[];

  // execute() is typed for sync, async, and streaming tools; this one returns a promise.
  const search = (input: { query: string; count: number; objective?: string }) =>
    Promise.resolve(keenableSearch.execute(input, ctx)) as Promise<SearchOutput>;

  const respondWith = (response: Response) => {
    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return response;
    }) as typeof fetch;
  };

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), "beeblio-keenable-"));
    process.env.BEEBLIO_DATA_DIR = dir;
    delete process.env.KEENABLE_API_KEY;
    delete process.env.KEENABLE_SEND_OBJECTIVE;
    calls = [];
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    rmSync(dir, { recursive: true, force: true });
    for (const [name, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  test("searches the public endpoint without a key and maps snippets", async () => {
    respondWith(Response.json({
      results: [
        { title: "A", url: "https://a.example", description: "", snippet: `first line\n\nsecond   line ${"x".repeat(2_000)}` },
        { title: "B", url: "https://b.example", description: "", snippet: "b" },
        { title: "C", url: "https://c.example", description: "", snippet: "c" },
      ],
    }));

    const output = await search({ query: "graphene thermal conductivity", count: 2 });

    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://api.keenable.ai/v1/search/public");
    assert.equal(calls[0].init.method, "POST");
    const headers = calls[0].init.headers as Record<string, string>;
    assert.equal(headers["X-Keenable-Title"], "Beeblio");
    assert.equal("X-API-Key" in headers, false);
    assert.deepEqual(JSON.parse(String(calls[0].init.body)), { query: "graphene thermal conductivity", max_results: 2 });

    assert.equal(output.query, "graphene thermal conductivity");
    assert.equal(output.results.length, 2);
    assert.equal(output.results[0].url, "https://a.example");
    assert.ok(output.results[0].description.startsWith("first line second line x"));
    assert.equal(output.results[0].description.length, 1_000);
  });

  test("uses the keyed endpoint when a key is set", async () => {
    process.env.KEENABLE_API_KEY = "test-key";
    respondWith(Response.json({ results: [] }));

    const output = await search({ query: "q", count: 10 });

    assert.equal(calls[0].url, "https://api.keenable.ai/v1/search");
    const headers = calls[0].init.headers as Record<string, string>;
    assert.equal(headers["X-API-Key"], "test-key");
    assert.equal(headers["X-Keenable-Title"], "Beeblio");
    assert.deepEqual(output.results, []);
  });

  test("sends no objective unless KEENABLE_SEND_OBJECTIVE is on", async () => {
    for (const value of [undefined, "", "off", "0", "false"]) {
      if (value === undefined) delete process.env.KEENABLE_SEND_OBJECTIVE;
      else process.env.KEENABLE_SEND_OBJECTIVE = value;
      respondWith(Response.json({ results: [] }));
      await search({ query: "q", count: 5, objective: "Checking a dosage claim for a literature review." });
    }
    assert.equal(calls.length, 5);
    for (const call of calls) assert.equal(String(call.init.body), '{"query":"q","max_results":5}');
  });

  test("sends a trimmed, capped objective only when it is not blank", async () => {
    process.env.KEENABLE_SEND_OBJECTIVE = "on";
    const run = async (objective?: string) => {
      respondWith(Response.json({ results: [] }));
      await search({ query: "q", count: 5, objective });
    };

    await run();
    await run("   ");
    await run("  Checking a dosage claim for a literature review.  ");
    await run("z".repeat(1_500));

    const bodies = calls.map((call) => String(call.init.body));
    assert.equal(bodies[0], '{"query":"q","max_results":5}');
    assert.equal(bodies[1], bodies[0]);
    assert.deepEqual(JSON.parse(bodies[2]), {
      query: "q",
      max_results: 5,
      objective: "Checking a dosage claim for a literature review.",
    });
    assert.equal(JSON.parse(bodies[3]).objective, "z".repeat(1_000));
  });

  test("caps the objective at 1,000 Unicode code points, never splitting a character", async () => {
    process.env.KEENABLE_SEND_OBJECTIVE = "on";
    respondWith(Response.json({ results: [] }));
    // The 1,000th code point is an emoji, two UTF-16 code units: a slice by units would cut it in half.
    await search({ query: "q", count: 5, objective: `${"z".repeat(999)}😀${"z".repeat(10)}` });
    const sent = JSON.parse(String(calls[0].init.body)).objective as string;
    assert.equal(Array.from(sent).length, 1_000);
    assert.equal(sent, `${"z".repeat(999)}😀`);
  });

  test("offers objective on keenable_search only, not on the other search tools", async () => {
    const { default: braveSearch } = await import("../agent/tools/brave_search.ts");
    const { default: webSearch } = await import("../agent/tools/web_search.ts");
    const shape = (tool: { inputSchema: unknown }) => Object.keys((tool.inputSchema as z.ZodObject<z.ZodRawShape>).shape ?? {});
    assert.ok(shape(keenableSearch).includes("objective"));
    assert.equal(shape(braveSearch).includes("objective"), false);
    assert.deepEqual(shape(braveSearch), ["query", "count"]);
    assert.equal(shape(webSearch).includes("objective"), false);
  });

  test("reports a failed response", async () => {
    respondWith(new Response("rate limited", { status: 429 }));

    await assert.rejects(
      search({ query: "q", count: 10 }),
      /Keenable Search failed: Keenable Search API responded with status: 429/,
    );
  });
});
