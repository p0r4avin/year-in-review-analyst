/** Default placeholder text shown before an output has been generated. */
export const OUTPUT_PLACEHOLDER = "Not generated yet.";

/** Supported output language options for analysis, plan, and story prompts. */
export const OUTPUT_LANGUAGES = Object.freeze({
  AUTO: "auto",
  ENGLISH: "english",
  HINDI: "hindi",
  HINGLISH: "hinglish",
});

/**
 * Parse a comma-separated list of private topics into trimmed, non-empty strings.
 * @param {string} [raw=""] - Comma-separated private topics string.
 * @returns {string[]} Array of trimmed, non-empty topic strings.
 */
export function privateTopics(raw = "") {
  return String(raw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Remove lines tagged [private] (case-insensitive) and lines mentioning any private topic.
 * @param {string} [data=""] - Full user-provided year-in-review text.
 * @param {string[] | string} [topics=[]] - Private topics array or comma-separated string.
 * @returns {string} Filtered text with private lines excluded.
 */
export function publicData(data = "", topics = []) {
  const list = (Array.isArray(topics) ? topics : privateTopics(topics))
    .map((t) => String(t).trim().toLowerCase())
    .filter(Boolean);

  return String(data ?? "")
    .split("\n")
    .filter((line) => {
      if (/\[private\]/i.test(line)) return false;
      const low = line.toLowerCase();
      return !list.some((topic) => low.includes(topic));
    })
    .join("\n");
}

/**
 * Parse model output as JSON, falling back to extracting an embedded JSON object.
 * @param {string} text - Raw text returned by the model.
 * @returns {any} Parsed JSON value.
 */
export function safeJSON(text) {
  if (typeof text !== "string") {
    throw new Error(
      "Could not parse model output as JSON. Click Analyze again.",
    );
  }
  try {
    return JSON.parse(text);
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return JSON.parse(match[0]);
      } catch {
        // Fall through to the unified parse error below.
      }
    }
    throw new Error(
      "Could not parse model output as JSON. Click Analyze again.",
    );
  }
}

/**
 * Truncate text to a maximum character count and append a truncation marker if needed.
 * @param {string} text - Input text to clip.
 * @param {number} maxChars - Maximum allowed character count.
 * @returns {string} Original or truncated text.
 */
export function clip(text, maxChars) {
  const str = String(text ?? "");
  return str.length > maxChars
    ? str.slice(0, maxChars) + "\n[...truncated for length]"
    : str;
}

/**
 * Escape HTML special characters for safe template interpolation.
 * @param {unknown} value - Value to escape as HTML text.
 * @returns {string} Escaped string.
 */
export function escapeHtml(value) {
  return String(value ?? "").replace(
    /[&<>"]/g,
    (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch],
  );
}

/**
 * Return any private topics that appear (case-insensitively) in generated text.
 * @param {string} text - Generated text to check for leaks.
 * @param {string[]} topics - List of private topic strings.
 * @returns {string[]} Topics found in the text.
 */
export function findLeakedTopics(text, topics) {
  const low = String(text ?? "").toLowerCase();
  return topics.filter((topic) => low.includes(topic.toLowerCase()));
}

/**
 * Check whether an output panel holds generated text rather than empty text or the placeholder.
 * @param {string} text - Current text inside an output element.
 * @param {string} [placeholder=OUTPUT_PLACEHOLDER] - Unpopulated placeholder string.
 * @returns {boolean} True if generated text is present; otherwise false.
 */
export function hasGeneratedText(text, placeholder = OUTPUT_PLACEHOLDER) {
  const trimmed = String(text ?? "").trim();
  return Boolean(trimmed) && trimmed !== placeholder;
}

/**
 * Return a prompt instruction describing the requested output language and script.
 * @param {string} [language="auto"] - Selected language option ("auto", "english", "hindi", or "hinglish").
 * @returns {string} English prompt instruction for the model.
 */
export function languageInstruction(language = OUTPUT_LANGUAGES.AUTO) {
  switch (language) {
    case OUTPUT_LANGUAGES.ENGLISH:
      return "Write all human-readable output in English.";
    case OUTPUT_LANGUAGES.HINDI:
      return "Write all human-readable output in Hindi using Devanagari script.";
    case OUTPUT_LANGUAGES.HINGLISH:
      return "Write all human-readable output in Hinglish (Hindi written in Latin letters).";
    case OUTPUT_LANGUAGES.AUTO:
    default:
      return "Write all human-readable output in the same language and script as the user's data. If the data is mixed or unclear, use English.";
  }
}

/** Calendar (.ics) property names that carry no reflective meaning and are dropped before prompting. */
const ICS_NOISE = /^(BEGIN|END|VERSION|PRODID|CALSCALE|METHOD|DTSTAMP|DTEND|UID|SEQUENCE|STATUS|TRANSP|CLASS|CREATED|LAST-MODIFIED|PRIORITY|X-[A-Z-]+):/i;

/**
 * Strip machine-only boilerplate and blank noise so fewer tokens are sent to Gemini.
 * Calendar structure lines are removed, DTSTART is turned into a plain date, and
 * runs of blank lines collapse. Every human-readable line is kept verbatim.
 * @param {string} [text=""] - Raw pasted or uploaded text.
 * @returns {string} Compacted text with the same meaning.
 */
export function compactData(text = "") {
  const out = [];
  let blank = false;
  for (const raw of String(text ?? "").split("\n")) {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim()) {
      if (!blank && out.length) out.push("");
      blank = true;
      continue;
    }
    blank = false;
    if (ICS_NOISE.test(line)) continue;
    const start = line.match(/^DTSTART[^:]*:(\d{4})(\d{2})(\d{2})/i);
    if (start) {
      out.push(`${start[1]}-${start[2]}-${start[3]}`);
      continue;
    }
    out.push(line.replace(/^(SUMMARY|DESCRIPTION|LOCATION):/i, "$1: "));
  }
  while (out.length && !out[out.length - 1]) out.pop();
  return out.join("\n");
}

/**
 * Build a stable key for a set of request inputs so an identical request can be skipped.
 * @param {...string} parts - Values that fully determine the request.
 * @returns {string} Key string safe to compare.
 */
export function cacheKey(...parts) {
  return parts.map((part) => String(part ?? "")).join("\u0000");
}