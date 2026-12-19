import { it } from "node:test";
import assert from "node:assert/strict";
import { buildChatHistory, buildPlanPrompt, formatAnalysis, gemini } from "../public/api.js";
import { state, setAnalysis, SAMPLE_DATA } from "../public/state.js";

const item = {
  title: "Focus", insight: "Fewer meetings coincided with higher velocity.",
  evidence: ["2026-09-08 Retro: Feature velocity up 40% after we cut standups to 3x a week."],
  confidence: "medium", evidence_note: "One report only.",
};
const analysis = {
  categories: ["Patterns", "Turning points", "Drains and energizers", "Blind spots"]
    .map(name => ({ name, items: Array(3).fill(item) })),
  monthly: Array.from({ length: 12 }, (_, i) =>
    ({ month: i + 1, energy_score: null, reason: "no data" })),
};

it("preserves source, prior turns, corrections and every analysis column", () => {
  const data = SAMPLE_DATA;
  const prior = [{ role: "user", parts: [{ text: "Correction" }] }];
  const history = buildChatHistory(data, analysis, prior);
  const packed = formatAnalysis(analysis);
  const rows = JSON.parse(packed.split("\n")[1]);
  assert.deepEqual(rows.categories[0].items[0], Object.values(item));
  assert.deepEqual(rows.monthly[11], [12, null, "no data"]);
  assert.ok(history[0].parts[0].text.includes(data));
  assert.deepEqual(history.slice(2), prior);
  assert.ok(buildPlanPrompt(data, analysis, "Correction").includes(packed));
  assert.ok(buildPlanPrompt(data, analysis, "Correction").includes("Correction"));
  assert.ok(Buffer.byteLength(packed) < Buffer.byteLength(JSON.stringify(analysis)));
});

it("keeps unexpected fields and skips compaction for tiny responses", () => {
  const odd = { categories: [{ items: [{ ...item, extra: "detail" }] }] };
  assert.equal(formatAnalysis(odd), JSON.stringify(odd));
  assert.ok(formatAnalysis({ ...odd, monthly: analysis.monthly }).includes('"extra":"detail"'));
});

it("handles a timeout during response consumption", async t => {
  t.mock.method(globalThis, "fetch", async () => ({
    ok: true, json: async () => { throw new DOMException("stalled", "AbortError"); },
  }));
  await assert.rejects(gemini("test"), /too long/);
});

it("blocks overlapping Enter sends and ignores answers after reanalysis", async t => {
  const elements = {};
  globalThis.localStorage = { getItem: () => "" };
  globalThis.document = {
    getElementById: id => elements[id] ??= { value: "", appendChild() {} },
    createElement: () => ({}),
  };
  t.after(() => { delete globalThis.document; delete globalThis.localStorage; });
  await import("../public/app.js");
  setAnalysis(analysis);
  const pending = Promise.withResolvers();
  const fetch = t.mock.method(globalThis, "fetch", () => pending.promise);
  elements.chatIn.value = "First";
  const first = elements.chatSend.onclick();
  elements.chatIn.value = "Second";
  elements.chatIn.onkeydown({ key: "Enter" });
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(elements.chatIn.value, "Second");
  setAnalysis({});
  pending.resolve(Response.json({ candidates: [{ content: { parts: [{ text: "stale" }] } }] }));
  await first;
  assert.deepEqual(state.chat, []);
  assert.equal(elements.chatSend.disabled, false);
});
