import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker.js";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

const env = {
  GEMINI_API_KEY: "fake-test-key",
  RETRY_BASE_MS: "1",
  ASSETS: { fetch: async () => new Response("asset") },
};

function makeRequest() {
  return new Request("https://example.com/api/gemini", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "gemini-3.5-flash-lite",
      body: { contents: [] },
    }),
  });
}

/** Mock fetch that returns the given statuses in order, repeating the last one. */
function mockGemini(statuses) {
  let calls = 0;
  globalThis.fetch = async () => {
    const status = statuses[Math.min(calls, statuses.length - 1)];
    calls += 1;
    return new Response(JSON.stringify({ status }), { status });
  };
  return () => calls;
}

describe("worker Gemini retry", () => {
  it("retries 503 and returns the first success", async () => {
    const calls = mockGemini([503, 503, 200]);
    const res = await worker.fetch(makeRequest(), env);
    assert.equal(res.status, 200);
    assert.equal(calls(), 3);
  });

  it("retries 429 once and then succeeds", async () => {
    const calls = mockGemini([429, 200]);
    const res = await worker.fetch(makeRequest(), env);
    assert.equal(res.status, 200);
    assert.equal(calls(), 2);
  });

  it("gives up after 3 attempts and returns the last 503", async () => {
    const calls = mockGemini([503]);
    const res = await worker.fetch(makeRequest(), env);
    assert.equal(res.status, 503);
    assert.equal(calls(), 3);
  });

  it("does not retry a non-transient error such as 400", async () => {
    const calls = mockGemini([400]);
    const res = await worker.fetch(makeRequest(), env);
    assert.equal(res.status, 400);
    assert.equal(calls(), 1);
  });
});
it("releases discarded responses and forwards identical retry bodies", async () => {
  const bodies = [];
  let released = false;
  globalThis.fetch = async (_, options) => {
    bodies.push(options.body);
    return bodies.length === 1
      ? new Response(new ReadableStream({ cancel() { released = true; } }), { status: 503 })
      : new Response("ok");
  };
  const response = await worker.fetch(makeRequest(), env);
  assert.equal(released, true);
  assert.deepEqual(bodies, ['{"contents":[]}', '{"contents":[]}']);
  assert.equal(await response.text(), "ok");
});
