import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker.js";

const originalFetch = globalThis.fetch;

beforeEach(() => {
  globalThis.fetch = async () => {
    throw new Error("Unexpected real network call in test");
  };
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function createEnv({ apiKey = "fake-test-key", assetResponse } = {}) {
  const assetCalls = [];
  const env = {
    ASSETS: {
      async fetch(request) {
        assetCalls.push(request);
        return (
          assetResponse ||
          new Response("static asset ok", {
            status: 200,
            headers: { "Content-Type": "text/plain" },
          })
        );
      },
    },
  };
  if (apiKey) {
    env.GEMINI_API_KEY = apiKey;
  }
  return { env, assetCalls };
}

describe("worker.fetch", () => {
  it("returns 405 on GET /api/gemini", async () => {
    const { env, assetCalls } = createEnv();
    const res = await worker.fetch(
      new Request("https://example.com/api/gemini", { method: "GET" }),
      env,
    );
    assert.equal(res.status, 405);
    assert.equal(await res.text(), "Method not allowed");
    assert.equal(assetCalls.length, 0);
  });

  it("returns 500 when GEMINI_API_KEY is missing", async () => {
    const { env } = createEnv({ apiKey: "" });
    const res = await worker.fetch(
      new Request("https://example.com/api/gemini", {
        method: "POST",
        body: JSON.stringify({ model: "gemini-3.5-flash-lite", body: {} }),
      }),
      env,
    );
    assert.equal(res.status, 500);
    assert.equal(await res.text(), "Server is missing GEMINI_API_KEY");
  });

  it("returns 400 on invalid JSON body", async () => {
    const { env } = createEnv();
    const res = await worker.fetch(
      new Request("https://example.com/api/gemini", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{not-valid-json",
      }),
      env,
    );
    assert.equal(res.status, 400);
    assert.equal(await res.text(), "Invalid JSON body");
  });

  it("returns 413 when the request body is larger than 500,000 bytes", async () => {
    const { env } = createEnv();
    const oversizedBody = "a".repeat(500001);
    const res = await worker.fetch(
      new Request("https://example.com/api/gemini", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: oversizedBody,
      }),
      env,
    );
    assert.equal(res.status, 413);
    assert.match(await res.text(), /500,000 bytes/);
  });

  it("returns 413 when Content-Length exceeds 500,000 bytes", async () => {
    const { env } = createEnv();
    const res = await worker.fetch(
      new Request("https://example.com/api/gemini", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": "500001",
        },
        body: "{}",
      }),
      env,
    );
    assert.equal(res.status, 413);
    assert.match(await res.text(), /500,000 bytes/);
  });

  it("falls back to the allowlisted model when an unknown model is requested", async () => {
    const { env } = createEnv({ apiKey: "fake-test-key" });
    let capturedUrl = "";
    let capturedInit = null;

    globalThis.fetch = async (url, init) => {
      capturedUrl = String(url);
      capturedInit = init;
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "ok" }] } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };

    const upstreamBody = { contents: [{ role: "user", parts: [{ text: "hi" }] }] };
    const res = await worker.fetch(
      new Request("https://example.com/api/gemini", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "disallowed-model-name",
          body: upstreamBody,
        }),
      }),
      env,
    );

    assert.equal(res.status, 200);
    assert.equal(
      capturedUrl,
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=fake-test-key",
    );
    assert.equal(capturedInit.method, "POST");
    assert.deepEqual(JSON.parse(capturedInit.body), upstreamBody);
    assert.deepEqual(await res.json(), {
      candidates: [{ content: { parts: [{ text: "ok" }] } }],
    });
  });

  it("serves non-API paths via env.ASSETS.fetch", async () => {
    const { env, assetCalls } = createEnv({
      assetResponse: new Response("<html></html>", {
        status: 200,
        headers: { "Content-Type": "text/html" },
      }),
    });
    const req = new Request("https://example.com/index.html", { method: "GET" });
    const res = await worker.fetch(req, env);

    assert.equal(res.status, 200);
    assert.equal(await res.text(), "<html></html>");
    assert.equal(assetCalls.length, 1);
    assert.equal(assetCalls[0].url, "https://example.com/index.html");
  });
});
