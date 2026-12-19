import {
  $,
  CHAT_SCROLL_BOTTOM,
  ENERGY_BAR_PX_PER_POINT,
  KEY_SAVE_FEEDBACK_MS,
  setActiveTab,
  state,
} from "./state.js";
import { escapeHtml } from "./lib.js";

/**
 * Update a status element's visible text.
 * @param {string} elementId - ID of the status element.
 * @param {string} message - Status text to display.
 * @returns {void}
 */
export function setStatus(elementId, message) {
  const el = $(elementId);
  if (el) el.textContent = message;
}

/**
 * Update an error alert element's visible text.
 * @param {string} elementId - ID of the error element.
 * @param {string} message - Error text to display.
 * @returns {void}
 */
export function setError(elementId, message) {
  const el = $(elementId);
  if (el) el.textContent = message;
}

/**
 * Toggle the disabled state of a button.
 * @param {string} buttonId - ID of the button element.
 * @param {boolean} isBusy - Whether the button should be disabled.
 * @returns {void}
 */
export function setBusy(buttonId, isBusy) {
  const el = $(buttonId);
  if (el) el.disabled = isBusy;
}

/**
 * Display the loaded character count beneath the main data input.
 * @returns {void}
 */
export function updateDataInfo() {
  const n = $("data").value.length;
  setStatus("dataInfo", n ? `${n.toLocaleString()} characters loaded` : "");
}

/**
 * Briefly show "Saved" confirmation on the API key save button.
 * @param {number} [durationMs=KEY_SAVE_FEEDBACK_MS] - Feedback display duration in milliseconds.
 * @returns {void}
 */
export function showSavedKeyFeedback(durationMs = KEY_SAVE_FEEDBACK_MS) {
  $("saveKey").textContent = "Saved";
  setTimeout(() => {
    $("saveKey").textContent = "Save";
  }, durationMs);
}

/**
 * Unhide the insights, chat, and plan/story cards and scroll insights into view.
 * @returns {void}
 */
export function revealResultSections() {
  ["insCard", "chatCard", "outCard"].forEach((id) => {
    $(id).hidden = false;
  });
  $("insCard").scrollIntoView({ behavior: "smooth" });
}

/**
 * Render insight category tabs, the active tab panel, and the monthly energy bars.
 * @returns {void}
 */
export function renderInsights() {
  const analysis = state.analysis;
  const cats = analysis.categories || [];
  if (state.activeTab > cats.length) {
    setActiveTab(0);
  }

  const tabList = $("insTabs");
  tabList.innerHTML = "";
  const tabs = [{ name: "Overview" }, ...cats];

  tabs.forEach((category, index) => {
    const selected = index === state.activeTab;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tab" + (selected ? " on" : "");
    btn.id = `tab-${index}`;
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-selected", selected ? "true" : "false");
    btn.setAttribute("aria-controls", "insBody");
    btn.setAttribute("aria-label", `${category.name} insights`);
    btn.tabIndex = selected ? 0 : -1;
    btn.textContent = category.name;
    btn.onclick = () => {
      setActiveTab(index);
      renderInsights();
    };
    btn.onkeydown = (e) => {
      let next = null;
      if (e.key === "ArrowRight") next = (index + 1) % tabs.length;
      else if (e.key === "ArrowLeft")
        next = (index - 1 + tabs.length) % tabs.length;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = tabs.length - 1;
      if (next !== null) {
        e.preventDefault();
        setActiveTab(next);
        renderInsights();
        $(`tab-${next}`)?.focus();
      }
    };
    tabList.appendChild(btn);
  });

  const panel = $("insBody");
  panel.setAttribute("aria-labelledby", `tab-${state.activeTab}`);

  if (state.activeTab === 0) {
    panel.innerHTML =
      `<div class="ins"><h3>Summary</h3><div>${escapeHtml(analysis.summary)}</div></div>
      <div class="ins"><h3>Data coverage</h3><div class="ev">${escapeHtml(analysis.data_quality)}</div></div>`;
  } else {
    const activeCategory = cats[state.activeTab - 1];
    panel.innerHTML = (activeCategory.items || [])
      .map(
        (item) => `
      <div class="ins">
        <h3>${escapeHtml(item.title)}</h3>
        <span class="tag ${escapeHtml(item.confidence)}">confidence: ${escapeHtml(item.confidence)}</span>
        <div class="ins-text">${escapeHtml(item.insight)}</div>
        ${(item.evidence || []).map((ev) => `<div class="ev">${escapeHtml(ev)}</div>`).join("")}
        ${item.evidence_note ? `<div class="thin">Note: ${escapeHtml(item.evidence_note)}</div>` : ""}
      </div>`,
      )
      .join("");
  }

  const monthly = analysis.monthly || [];
  $("monthly").innerHTML = monthly.length
    ? `<h3 class="subhead monthly-head">Energy by month</h3>` +
      monthly
        .map(
          (entry) => `
      <div class="month">
        <span class="month-label">${escapeHtml(entry.month)}</span>
        ${
          entry.energy_score == null
            ? `<span class="status">no data</span>`
            : `<div class="bar" aria-hidden="true" style="width:${Number(entry.energy_score) * ENERGY_BAR_PX_PER_POINT}px"></div><b>${escapeHtml(entry.energy_score)}</b><span class="status">${escapeHtml(entry.reason)}</span>`
        }
      </div>`,
        )
        .join("")
    : "";
}

/**
 * Append a message bubble to the chat log and scroll to the latest message.
 * @param {"u" | "a"} role - Message sender ("u" for user, "a" for assistant).
 * @param {string} text - Message text content.
 * @returns {void}
 */
export function addChatMessage(role, text) {
  const el = document.createElement("div");
  el.className = "msg " + (role === "u" ? "u" : "a");
  el.textContent = text;
  const log = $("chatlog");
  log.appendChild(el);
  log.scrollTop = CHAT_SCROLL_BOTTOM;
}

/**
 * Clear all messages from the chat log container.
 * @returns {void}
 */
export function clearChatLog() {
  $("chatlog").innerHTML = "";
}

/**
 * Render generated plan text into the plan output panel.
 * @param {string} text - Generated plan text.
 * @returns {void}
 */
export function setPlanOutput(text) {
  $("planOut").textContent = text;
}

/**
 * Render generated story text into the story output panel.
 * @param {string} text - Generated story text.
 * @returns {void}
 */
export function setStoryOutput(text) {
  $("storyOut").textContent = text;
}

/**
 * Read the current plan output text for clipboard copying.
 * @returns {string} Current text inside the plan output panel.
 */
export function getPlanOutputText() {
  return $("planOut").textContent;
}

/**
 * Read the current story output text for clipboard copying.
 * @returns {string} Current text inside the story output panel.
 */
export function getStoryOutputText() {
  return $("storyOut").textContent;
}
