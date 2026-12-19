import { OUTPUT_LANGUAGES, compactData } from "./lib.js";

/** Gemini model identifier used for all client requests. */
export const MODEL = "gemini-3.5-flash-lite";

/** Base endpoint for direct browser-to-Gemini requests when a personal key is provided. */
export const GEMINI_API_BASE_URL =
  "https://generativelanguage.googleapis.com/v1beta/models";

/** Server-side proxy endpoint used when no personal key is entered. */
export const PROXY_API_PATH = "/api/gemini";

/** Sampling temperature passed to Gemini generationConfig. */
export const GEMINI_TEMPERATURE = 0.4;

/** Maximum error text preview length shown in Gemini API error messages. */
export const API_ERROR_PREVIEW_LENGTH = 300;

/** localStorage key used to persist an optional user-provided Gemini API key. */
export const API_KEY_STORAGE_KEY = "gkey";

/** Duration in milliseconds to display the "Saved" confirmation on the API key button. */
export const KEY_SAVE_FEEDBACK_MS = 1200;

/** Milliseconds to wait for a Gemini response before aborting the request. */
export const REQUEST_TIMEOUT_MS = 45000;

/** Minimum character length required before running analysis. */
export const MIN_DATA_LENGTH = 50;

/** Character clipping limits per Gemini workflow step. */
export const CLIP_LIMITS = Object.freeze({
  ANALYZE: 60000,
  CHAT: 40000,
  PLAN: 30000,
  STORY: 40000,
});

/** Width in pixels per energy score point for monthly energy bars. */
export const ENERGY_BAR_PX_PER_POINT = 22;

/** Scroll offset used to keep the chat log scrolled to the newest message. */
export const CHAT_SCROLL_BOTTOM = 1e9;

/** Built-in sample dataset for quick trial runs. */
export const SAMPLE_DATA = `2026-01-05 Journal: Started the year energized. New goal: ship the mobile app by June. Gym 4x this week.
2026-01-28 Journal: Team standup moved to 8am, already tired. Skipped gym twice.
2026-02-14 Expense: Dinner 2400 INR. [private] Fight with partner about money, felt awful.
2026-02-20 Retro: Sprint 4 missed deadline by 6 days. Cause: unclear requirements and 3 context switches.
2026-03-03 Journal: Slept 5 hours for a week. Working until midnight to fix payment bug.
2026-03-18 Calendar: 31 meetings this week, only 6h of focus time.
2026-04-09 Journal: Burnout creeping in. Zero gym days in March. Ordered food 19 times.
2026-04-22 Expense: Swiggy 14 orders, 8200 INR. Gym membership unused.
2026-05-11 Journal: Took 5 days off, hiked in the hills. Felt like myself again.
2026-05-30 Retro: Mobile app beta shipped 3 weeks late but users liked it. Got first 200 signups.
2026-06-15 Journal: Launched v1. Proud moment. Team celebrated together.
2026-07-02 Journal: Post-launch slump. No clear goal. Scrolling a lot.
2026-07-25 Calendar: Only 9 meetings this month, lots of free time but low output.
2026-08-14 Journal: Started mentoring two juniors. Surprisingly energizing.
2026-09-08 Retro: Feature velocity up 40% after we cut standups to 3x a week.
2026-09-21 Journal: Gym back to 3x weekly. Sleep 7h average.
2026-10-10 Expense: Online course 6000 INR. Learning system design.
2026-10-29 Journal: [private] Got a competing job offer for 40% more salary. Torn.
2026-11-12 Journal: Best month for focus. Deep work mornings, meetings only after 2pm.
2026-12-01 Retro: Hit 5,000 users. Biggest lesson: protect focus time and say no earlier.`;

/**
 * Shared application state across UI modules.
 * @type {{ data: string, analysis: Object | null, chat: Array<Object>, activeTab: number, outputLanguage: string }}
 */
export const state = {
  data: "",
  analysis: null,
  chat: [],
  activeTab: 0,
  outputLanguage: OUTPUT_LANGUAGES.AUTO,
};

/**
 * Look up a DOM element by its ID.
 * @param {string} id - Element ID without leading '#'.
 * @returns {HTMLElement | null} Matching element, or null if not found.
 */
export function $(id) {
  return document.getElementById(id);
}

/**
 * Store trimmed year-in-review source data in state.
 * @param {string} rawData - Raw input text from the textarea.
 * @returns {string} Stored trimmed data string.
 */
export function setData(rawData) {
  state.data = compactData(String(rawData ?? "").trim());
  return state.data;
}

/**
 * Store a newly parsed analysis result and reset conversation history.
 * @param {Object} analysis - Parsed analysis JSON object.
 * @returns {Object} Stored analysis object.
 */
export function setAnalysis(analysis) {
  state.analysis = analysis;
  state.chat = [];
  const categoryCount = analysis?.categories?.length || 0;
  if (state.activeTab > categoryCount) {
    state.activeTab = 0;
  }
  return state.analysis;
}

/**
 * Update the active insight tab index.
 * @param {number} index - Zero-based tab index.
 * @returns {number} Updated active tab index.
 */
export function setActiveTab(index) {
  state.activeTab = index;
  return state.activeTab;
}

/**
 * Update the selected output language option.
 * @param {string} language - Selected language value ("auto", "english", "hindi", or "hinglish").
 * @returns {string} Stored output language value.
 */
export function setOutputLanguage(language) {
  state.outputLanguage = language || OUTPUT_LANGUAGES.AUTO;
  return state.outputLanguage;
}

/**
 * Append a completed user/model turn to chat history.
 * @param {string} userText - User's message text.
 * @param {string} modelText - Assistant's reply text.
 * @returns {number} New chat history entry count.
 */
export function appendChatTurn(userText, modelText) {
  state.chat.push(
    { role: "user", parts: [{ text: userText }] },
    { role: "model", parts: [{ text: modelText }] },
  );
  return state.chat.length;
}

/**
 * Collect user messages from chat history to pass as corrections into the plan prompt.
 * @returns {string} Bullet-joined list of user messages, or an empty string if none.
 */
export function getUserCorrections() {
  return state.chat
    .filter((entry) => entry.role === "user")
    .map((entry) => entry.parts[0].text)
    .join("\n- ");
}

/**
 * Read the saved optional Gemini API key from localStorage.
 * @returns {string} Stored API key or an empty string.
 */
export function loadStoredApiKey() {
  return localStorage.getItem(API_KEY_STORAGE_KEY) || "";
}

/**
 * Persist the trimmed Gemini API key to localStorage.
 * @param {string} key - Raw API key input value.
 * @returns {string} Trimmed API key that was saved.
 */
export function saveStoredApiKey(key) {
  const trimmed = String(key ?? "").trim();
  localStorage.setItem(API_KEY_STORAGE_KEY, trimmed);
  return trimmed;
}