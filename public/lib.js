/**
 * Parse a comma-separated list of private topics into trimmed, non-empty strings.
 * @param {string} [raw=""]
 * @returns {string[]}
 */
export function privateTopics(raw = "") {
  return String(raw ?? "")
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);
}

/**
 * Remove lines tagged [private] (case-insensitive) and lines mentioning any private topic.
 * @param {string} [data=""]
 * @param {string[] | string} [topics=[]]
 * @returns {string}
 */
export function publicData(data = "", topics = []) {
  const list = (Array.isArray(topics) ? topics : privateTopics(topics))
    .map(t => String(t).trim().toLowerCase())
    .filter(Boolean);

  return String(data ?? "")
    .split("\n")
    .filter(line => {
      if (/\[private\]/i.test(line)) return false;
      const low = line.toLowerCase();
      return !list.some(topic => low.includes(topic));
    })
    .join("\n");
}

/**
 * Parse model output as JSON, falling back to extracting an embedded JSON object.
 * @param {string} text
 * @returns {any}
 */
export function safeJSON(text) {
  if (typeof text !== "string") {
    throw new Error("Could not parse model output as JSON. Click Analyze again.");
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
    throw new Error("Could not parse model output as JSON. Click Analyze again.");
  }
}
