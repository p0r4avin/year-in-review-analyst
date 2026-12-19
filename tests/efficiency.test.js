import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import { cacheKey, compactData } from "../public/lib.js";
import { gemini } from "../public/api.js";

const SAMPLE_ICS = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Test//Year Review//EN
BEGIN:VEVENT
DTSTAMP:20260101T000000Z
UID:evt-1@example.com
DTSTART:20260107T090000Z
DTEND:20260107T100000Z
SUMMARY:Weekly team standup
END:VEVENT
BEGIN:VEVENT
DTSTART:20260310T090000Z
DTEND:20260310T170000Z
SUMMARY:Client escalation war room (8 hours)
END:VEVENT
END:VCALENDAR`;

describe("compactData", () => {
  it("drops calendar boilerplate but keeps every event summary", () => {
    const out = compactData(SAMPLE_ICS);
    assert.match(out, /Weekly team standup/);
    assert.match(out, /Client escalation war room \(8 hours\)/);
    assert.doesNotMatch(out, /BEGIN:|END:|PRODID|DTSTAMP|UID:|VERSION/);
  });

  it("keeps each event's start date in a readable form", () => {
    const out = compactData(SAMPLE_ICS);
    assert.match(out, /2026-01-07/);
    assert.match(out, /2026-03-10/);
    assert.doesNotMatch(out, /DTEND/);
  });

  it("measurably shrinks a calendar export", () => {
    const before = SAMPLE_ICS.length;
    const after = compactData(SAMPLE_ICS).length;
    assert.ok(
      after < before * 0.6,
      `expected under 60% of ${before} characters, got ${after}`,
    );
  });

  it("leaves plain journal text unchanged", () => {
    const journal = [
      "2026-03-03 Journal: Slept 5 hours for a week.",
      "2026-04-09 Journal: [private] Burnout creeping in.",
    ].join("\n");
    assert.equal(compactData(journal), journal);
  });

  it("collapses blank runs and trailing spaces without losing lines", () => {
    const messy = "line one   \n\n\n\nline two\t\n   \n";
    assert.equal(compactData(messy), "line one\n\nline two");
  });

  it("returns an empty string for empty or missing input", () => {
    assert.equal(compactData(""), "");
    assert.equal(compactData(undefined), "");
  });
});

describe("cacheKey", () => {
  it("matches for identical inputs and differs for changed ones", () => {
    assert.equal(cacheKey("data", "english"), cacheKey("data", "english"));
    assert.notEqual(cacheKey("data", "english"), cacheKey("data", "hindi"));
  });

  it("does not collide when a boundary moves between parts", () => {
    assert.notEqual(cacheKey("ab", "c"), cacheKey("a", "bc"));
  });
});

describe("gemini request timeout", () => {
  const originalFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("reports a clear message when the request is aborted", async () => {
    globalThis.fetch = async () => {
      const err = new Error("The operation was aborted");
      err.name = "AbortError";
      throw err;
    };
    await assert.rejects(() => gemini("hello"), /took too long/);
  });

  it("passes an abort signal with every request", async () => {
    let seenSignal = null;
    globalThis.fetch = async (_url, options) => {
      seenSignal = options.signal;
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "ok" }] } }],
        }),
        { status: 200 },
      );
    };
    const text = await gemini("hello");
    assert.equal(text, "ok");
    assert.ok(seenSignal instanceof AbortSignal);
    assert.equal(seenSignal.aborted, false);
  });

  it("surfaces network errors unchanged", async () => {
    globalThis.fetch = async () => {
      throw new Error("network down");
    };
    await assert.rejects(() => gemini("hello"), /network down/);
  });
});
