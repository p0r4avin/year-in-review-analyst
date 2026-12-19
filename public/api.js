import {
  API_ERROR_PREVIEW_LENGTH,
  CLIP_LIMITS,
  GEMINI_API_BASE_URL,
  GEMINI_TEMPERATURE,
  MODEL,
  PROXY_API_PATH,
  REQUEST_TIMEOUT_MS,
} from "./state.js";
import {
  OUTPUT_LANGUAGES,
  clip,
  languageInstruction,
} from "./lib.js";

/** Base system instruction shared across analysis, plan, and story generation. */
export const SYSTEM_PROMPT = `You are an honest, rigorous Year-in-Review analyst. Rules:
1. Every claim must be tied to specific evidence quoted or closely paraphrased from the user's data, with its date or source when available.
2. If evidence is thin, ambiguous or only one data point, say so plainly and lower the confidence. Never invent facts, numbers or events.
3. Separate what the data shows from your interpretation.
4. Be warm but direct. Do not flatter. Point out blind spots.
5. If the user challenges a conclusion, reconsider honestly: concede when they are right, hold your ground with evidence when they are not.`;

/** System instruction used for interactive follow-up chat turns. */
export const CHAT_SYSTEM_PROMPT = `${SYSTEM_PROMPT}
6. Answer in plain text only. Do not use markdown symbols such as #, *, or **.
7. Always reply in the same language and style as the user's question: reply in English to an English question, in Hindi (Devanagari script) to a Hindi question, and in Hinglish (Hindi written in Latin letters) to a Hinglish question.`;

/** System instruction tailored for pure first-person narrative stories without analytical meta-language. */
export const STORY_SYSTEM_PROMPT = `You are a thoughtful ghostwriter helping someone share an honest, personal year-in-review story. Rules:
1. Write purely in first person ("I" / "we") as lived experience. Never invent facts, numbers, or events.
2. Be warm, grounded, and direct without flattering or exaggerating.
3. Never mention data, entries, journal, logs, evidence, confidence, analysis, or phrases like "the data shows".`;

/**
 * Call the Gemini generateContent API directly (when an API key is provided) or via the Worker proxy.
 * @param {string} prompt - User prompt text.
 * @param {Object} [options={}] - Request options.
 * @param {boolean} [options.json=false] - Whether to request JSON MIME output.
 * @param {string} [options.system=""] - Optional system instruction text.
 * @param {Array<Object>} [options.history=[]] - Prior conversation turns.
 * @param {string} [options.apiKey=""] - Optional user-supplied Gemini API key.
 * @returns {Promise<string>} Generated text from Gemini.
 */
export async function gemini(
  prompt,
  { json = false, system = "", history = [], apiKey = "" } = {},
) {
  const key = String(apiKey ?? "").trim();
  const contents = [...history, { role: "user", parts: [{ text: prompt }] }];
  const body = {
    contents,
    generationConfig: { temperature: GEMINI_TEMPERATURE },
  };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  if (json) body.generationConfig.responseMimeType = "application/json";

  // Abort the request if Gemini does not answer in time, so the UI never hangs.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  // With a personal key: call Gemini directly. Without one: use the server-side proxy (/api/gemini) that holds the key.
  const url = key
    ? `${GEMINI_API_BASE_URL}/${MODEL}:generateContent?key=${encodeURIComponent(key)}`
    : PROXY_API_PATH;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(key ? body : { model: MODEL, body }),
      signal: controller.signal,
    });
    // Keep the deadline active while the response body is still arriving.
    return await readResponse(res);
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new Error(
        "Gemini took too long to respond. Please try again in a moment.",
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function readResponse(res) {
  if (!res.ok) {
    const errText = await res.text();
    if (res.status === 503 || res.status === 429) {
      throw new Error(
        "Gemini is busy right now (high demand). Please wait a few seconds and click the button again.",
      );
    }
    throw new Error(
      `Gemini API error ${res.status}: ${errText.slice(0, API_ERROR_PREVIEW_LENGTH)}`,
    );
  }
  const payload = await res.json();
  const text =
    payload.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "";
  if (!text) {
    throw new Error("Empty response from Gemini. Try again.");
  }
  return text;
}

/**
 * Build the prompt used to generate structured year-in-review insights and monthly energy scores.
 * @param {string} data - Trimmed year-in-review input data.
 * @param {string} [language=OUTPUT_LANGUAGES.AUTO] - Selected output language option.
 * @returns {string} Formatted analysis prompt.
 */
export function buildAnalyzePrompt(data, language = OUTPUT_LANGUAGES.AUTO) {
  return `Analyze the following data from a person's or team's year. Return ONLY JSON in this exact shape:
{
 "summary": "3-4 sentence honest overview",
 "data_quality": "what kinds of data were provided and how complete the year coverage is",
 "categories": [
  {"name": "Patterns" | "Turning points" | "Drains and energizers" | "Blind spots",
   "items": [
    {"title": "short title",
     "insight": "the insight, 2-3 sentences",
     "evidence": ["specific quote or detail with date", "..."],
     "confidence": "high" | "medium" | "low",
     "evidence_note": "plain admission if evidence is thin, else empty string"}
   ]}
 ],
 "monthly": [{"month": "Jan", "energy_score": 1-10 or null, "reason": "one line grounded in data, or 'no data'"}]
}
Use exactly these four categories. 2-4 items each. For months with no data use null energy_score.
OUTPUT LANGUAGE: ${languageInstruction(language)} Keep all JSON keys, category names ("Patterns", "Turning points", "Drains and energizers", "Blind spots"), and confidence enum values ("high", "medium", "low") in English; write only the human-readable text values in the chosen language.
DATA:
${clip(data, CLIP_LIMITS.ANALYZE)}`;
}

// Send repeated field names once. Keep unexpected model output intact.
const itemFields = ["title", "insight", "evidence", "confidence", "evidence_note"];
const monthFields = ["month", "energy_score", "reason"];
const formatted = new WeakMap();

function rows(records, fields) {
  if (!Array.isArray(records) || !records.every(record =>
    record && Object.keys(record).length === fields.length &&
    fields.every(field => Object.hasOwn(record, field))
  )) return records;
  return records.map(record => fields.map(field => record[field]));
}

/** Analysis snapshots are replaced on reanalysis. Never persist them to disk. */
export function formatAnalysis(analysis) {
  if (!Array.isArray(analysis?.categories)) return JSON.stringify(analysis);
  if (formatted.has(analysis)) return formatted.get(analysis);
  const compact = {
    ...analysis,
    categories: analysis.categories.map(category =>
      Array.isArray(category?.items)
        ? { ...category, items: rows(category.items, itemFields) }
        : category
    ),
    monthly: rows(analysis.monthly, monthFields),
  };
  const original = JSON.stringify(analysis);
  const table = `Array columns: items=[${itemFields}], monthly=[${monthFields}]\n${JSON.stringify(compact)}`;
  const result = table.length < original.length ? table : original;
  formatted.set(analysis, result);
  return result;
}

/**
 * Build the conversation history array including the grounded analysis context.
 * @param {string} data - Trimmed year-in-review input data.
 * @param {Object} analysis - Parsed analysis JSON object.
 * @param {Array<Object>} chatHistory - Prior user and model turns.
 * @returns {Array<Object>} Gemini-formatted conversation history.
 */
export function buildChatHistory(data, analysis, chatHistory) {
  const ctx = `USER DATA:\n${clip(data, CLIP_LIMITS.CHAT)}\n\nCURRENT ANALYSIS:\n${formatAnalysis(analysis)}\n\nAnswer the user's question using only this data. Cite dates/entries as evidence. If evidence is thin, say so. If they challenge a conclusion, reassess honestly and state clearly whether your conclusion changes.`;
  return [
    { role: "user", parts: [{ text: ctx }] },
    {
      role: "model",
      parts: [{ text: "Understood. Ask me anything about the year." }],
    },
    ...chatHistory,
  ];
}

/**
 * Build the prompt used to generate a realistic year-ahead plan.
 * @param {string} data - Trimmed year-in-review input data.
 * @param {Object} analysis - Parsed analysis JSON object.
 * @param {string} corrections - Bullet-joined user corrections from chat.
 * @param {string} [language=OUTPUT_LANGUAGES.AUTO] - Selected output language option.
 * @returns {string} Formatted plan prompt.
 */
export function buildPlanPrompt(
  data,
  analysis,
  corrections,
  language = OUTPUT_LANGUAGES.AUTO,
) {
  return `Using the analysis and data below, write a realistic plan for the year ahead.
Structure:
1. Top 3 priorities (each tied to a specific finding and its evidence)
2. Habits to keep / start / stop (concrete, measurable)
3. Quarter-by-quarter roadmap (Q1-Q4), with 2-3 actions each
4. Risks and early warning signs (based on past drains)
5. A monthly check-in question to ask yourself
Be realistic about capacity: do not stack more than the evidence suggests the person can handle. Flag where the plan rests on thin evidence.
Targets must be realistic and achievable, avoid absolute rules like 'zero' or 'never'.
OUTPUT LANGUAGE: ${languageInstruction(language)}
Plain text, no markdown symbols like ** or #. Use simple numbering and dashes.
USER CORRECTIONS DURING CHAT (honor these):
- ${corrections || "none"}
ANALYSIS:
${formatAnalysis(analysis)}
DATA:
${clip(data, CLIP_LIMITS.PLAN)}`;
}

/**
 * Build the prompt used to generate a privacy-filtered shareable story.
 * @param {string} safeData - Filtered input text with private items removed.
 * @param {string[]} topics - Private topics that must not appear in the story.
 * @param {string} [language=OUTPUT_LANGUAGES.AUTO] - Selected output language option.
 * @returns {string} Formatted story prompt.
 */
export function buildStoryPrompt(
  safeData,
  topics,
  language = OUTPUT_LANGUAGES.AUTO,
) {
  return `Write a shareable "year in review" story (350-500 words) as a pure first-person narrative, warm, honest and specific, with a short title, a beginning, a turning point and a closing look ahead.
Write directly from personal experience. Do NOT mention data, entries, journal, logs, evidence, confidence, analysis, or "the data shows".
Stay strictly faithful to the events below and do not invent facts. Do not mention or hint at these private topics: ${topics.length ? topics.join(", ") : "none listed"}.
OUTPUT LANGUAGE: ${languageInstruction(language)}
Plain text only, no markdown symbols.
SOURCE NOTES (private items already removed):
${clip(safeData, CLIP_LIMITS.STORY)}`;
}

/**
 * Append a stricter rewrite instruction when forbidden private topics appeared in a draft story.
 * @param {string} basePrompt - Original story prompt.
 * @param {string[]} leakedTopics - Private topics detected in the initial draft.
 * @returns {string} Stricter retry prompt.
 */
export function buildStrictStoryPrompt(basePrompt, leakedTopics) {
  return (
    basePrompt +
    `\nIMPORTANT: your last draft mentioned these forbidden words: ${leakedTopics.join(", ")}. Rewrite without them or any hint of them.`
  );
}