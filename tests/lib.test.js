import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { privateTopics, publicData, safeJSON } from "../public/lib.js";

describe("privateTopics", () => {
  it("parses comma-separated topics and trims whitespace", () => {
    assert.deepEqual(privateTopics(" salary , breakup,  health "), ["salary", "breakup", "health"]);
  });

  it("filters out empty entries", () => {
    assert.deepEqual(privateTopics("salary, , ,health,"), ["salary", "health"]);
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
    "2026-10-29 Journal: Received a competing Salary offer."
  ].join("\n");

  it("removes lines tagged [private] case-insensitively", () => {
    const out = publicData(sample, []);
    assert.equal(
      out,
      [
        "2026-01-05 Journal: Started the year energized.",
        "2026-06-15 Journal: Launched v1 with the team.",
        "2026-10-29 Journal: Received a competing Salary offer."
      ].join("\n")
    );
  });

  it("removes lines matching private topics case-insensitively", () => {
    const out = publicData(sample, ["salary"]);
    assert.equal(
      out,
      [
        "2026-01-05 Journal: Started the year energized.",
        "2026-06-15 Journal: Launched v1 with the team."
      ].join("\n")
    );
  });

  it("accepts a comma-separated topic string as well as an array", () => {
    const out = publicData(sample, "salary, v1");
    assert.equal(out, "2026-01-05 Journal: Started the year energized.");
  });

  it("handles empty data safely", () => {
    assert.equal(publicData("", ["salary"]), "");
    assert.equal(publicData(undefined, ["salary"]), "");
  });
});

describe("safeJSON", () => {
  it("parses valid JSON directly", () => {
    const parsed = safeJSON('{"summary":"Solid year","categories":[]}');
    assert.deepEqual(parsed, { summary: "Solid year", categories: [] });
  });

  it("extracts JSON object wrapped in prose or markdown fences", () => {
    const wrapped = 'Here is the analysis:\n```json\n{"summary":"Extracted","monthly":[]}\n```';
    assert.deepEqual(safeJSON(wrapped), { summary: "Extracted", monthly: [] });
  });

  it("throws a clear error when JSON cannot be parsed", () => {
    const expected = { message: "Could not parse model output as JSON. Click Analyze again." };
    assert.throws(() => safeJSON("not json at all"), expected);
    assert.throws(() => safeJSON("{invalid: json}"), expected);
    assert.throws(() => safeJSON(""), expected);
    assert.throws(() => safeJSON(null), expected);
  });
});
