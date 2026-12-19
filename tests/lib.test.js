import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  OUTPUT_PLACEHOLDER,
  clip,
  escapeHtml,
  findLeakedTopics,
  hasGeneratedText,
  privateTopics,
  publicData,
  safeJSON,
} from "../public/lib.js";

describe("privateTopics", () => {
  it("parses comma-separated topics and trims whitespace", () => {
    assert.deepEqual(privateTopics(" salary , breakup,  health "), [
      "salary",
      "breakup",
      "health",
    ]);
  });

  it("filters out empty entries", () => {
    assert.deepEqual(privateTopics("salary, , ,health,"), ["salary", "health"]);
  });

  it("preserves unicode and emoji topics", () => {
    assert.deepEqual(privateTopics(" café , स्वास्थ्य , 💔 "), [
      "café",
      "स्वास्थ्य",
      "💔",
    ]);
  });

  it("returns an empty array for empty or missing input", () => {
    assert.deepEqual(privateTopics(""), []);
    assert.deepEqual(privateTopics("   "), []);
    assert.deepEqual(privateTopics(undefined), []);
    assert.deepEqual(privateTopics(null), []);
  });
});

describe("publicData", () => {
  const sample = [
    "2026-01-05 Journal: Started the year energized.",
    "2026-02-14 Expense: [private] Fight with partner.",
    "2026-03-01 Journal: [PRIVATE] Medical appointment.",
    "2026-06-15 Journal: Launched v1 with the team.",
    "2026-10-29 Journal: Received a competing Salary offer.",
  ].join("\n");

  it("removes lines tagged [private] case-insensitively", () => {
    const out = publicData(sample, []);
    assert.equal(
      out,
      [
        "2026-01-05 Journal: Started the year energized.",
        "2026-06-15 Journal: Launched v1 with the team.",
        "2026-10-29 Journal: Received a competing Salary offer.",
      ].join("\n"),
    );
  });

  it("removes lines matching private topics case-insensitively", () => {
    const out = publicData(sample, ["salary"]);
    assert.equal(
      out,
      [
        "2026-01-05 Journal: Started the year energized.",
        "2026-06-15 Journal: Launched v1 with the team.",
      ].join("\n"),
    );
  });

  it("accepts a comma-separated topic string as well as an array", () => {
    const out = publicData(sample, "salary, v1");
    assert.equal(out, "2026-01-05 Journal: Started the year energized.");
  });

  it("handles unicode text and case-insensitive accented topics", () => {
    const unicodeLog = [
      "2026-01-10 Journal: Morning coffee at CAFÉ with friends ☕",
      "2026-02-02 Note: 日本語テスト — shipped feature 🚀",
      "2026-03-15 Journal: [private] परिवार के साथ बातचीत",
    ].join("\n");
    const out = publicData(unicodeLog, ["café"]);
    assert.equal(out, "2026-02-02 Note: 日本語テスト — shipped feature 🚀");
  });

  it("handles very long lines without truncating or crashing", () => {
    const longPublicLine = "2026-04-01 Log: " + "x".repeat(120000);
    const longPrivateLine = "2026-04-02 Log: " + "y".repeat(120000) + " salary";
    const out = publicData(`${longPublicLine}\n${longPrivateLine}`, ["salary"]);
    assert.equal(out, longPublicLine);
  });

  it("handles empty data and empty topics safely", () => {
    assert.equal(publicData("", ["salary"]), "");
    assert.equal(publicData(undefined, ["salary"]), "");
    assert.equal(publicData("line 1\nline 2", ""), "line 1\nline 2");
  });
});

describe("safeJSON", () => {
  it("parses valid JSON directly", () => {
    const parsed = safeJSON('{"summary":"Solid year","categories":[]}');
    assert.deepEqual(parsed, { summary: "Solid year", categories: [] });
  });

  it("extracts JSON object wrapped in prose or markdown fences", () => {
    const wrapped =
      'Here is the analysis:\n```json\n{"summary":"Extracted","monthly":[]}\n```';
    assert.deepEqual(safeJSON(wrapped), { summary: "Extracted", monthly: [] });
  });

  it("parses unicode strings and emojis inside JSON", () => {
    const unicodeJson =
      'Prefix text {"summary":"Great year 🎉 — नमस्ते / こんにちは","monthly":[]} suffix';
    assert.deepEqual(safeJSON(unicodeJson), {
      summary: "Great year 🎉 — नमस्ते / こんにちは",
      monthly: [],
    });
  });

  it("throws a clear error when JSON cannot be parsed", () => {
    const expected = {
      message: "Could not parse model output as JSON. Click Analyze again.",
    };
    assert.throws(() => safeJSON("not json at all"), expected);
    assert.throws(() => safeJSON("{invalid: json}"), expected);
    assert.throws(() => safeJSON(""), expected);
    assert.throws(() => safeJSON("   "), expected);
    assert.throws(() => safeJSON(null), expected);
  });
});

describe("clip, escapeHtml, and findLeakedTopics", () => {
  it("clips very long text at the specified limit and keeps shorter text unchanged", () => {
    assert.equal(clip("short", 10), "short");
    assert.equal(clip("", 10), "");
    const clipped = clip("a".repeat(120000), 60000);
    assert.equal(
      clipped,
      "a".repeat(60000) + "\n[...truncated for length]",
    );
  });

  it("escapes HTML special characters and handles empty or unicode values", () => {
    assert.equal(
      escapeHtml('<script>"a & b"</script> café 🚀'),
      "&lt;script&gt;&quot;a &amp; b&quot;&lt;/script&gt; café 🚀",
    );
    assert.equal(escapeHtml(""), "");
    assert.equal(escapeHtml(null), "");
  });

  it("detects leaked private topics case-insensitively including unicode", () => {
    assert.deepEqual(
      findLeakedTopics("Visited a Café and talked about SALARY.", [
        "café",
        "salary",
        "health",
      ]),
      ["café", "salary"],
    );
    assert.deepEqual(findLeakedTopics("", ["salary"]), []);
  });
});

describe("hasGeneratedText", () => {
  it("returns false for the placeholder text", () => {
    assert.equal(hasGeneratedText(OUTPUT_PLACEHOLDER), false);
    assert.equal(hasGeneratedText(`  ${OUTPUT_PLACEHOLDER}  `), false);
  });

  it("returns false for empty or missing text", () => {
    assert.equal(hasGeneratedText(""), false);
    assert.equal(hasGeneratedText("   \n"), false);
    assert.equal(hasGeneratedText(null), false);
    assert.equal(hasGeneratedText(undefined), false);
  });

  it("returns true for a generated story", () => {
    assert.equal(
      hasGeneratedText("A Year of Focus\nI started the year..."),
      true,
    );
  });
});
