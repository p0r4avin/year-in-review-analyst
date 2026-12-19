import {
  $,
  CLIP_LIMITS,
  MIN_DATA_LENGTH,
  SAMPLE_DATA,
  appendChatTurn,
  getUserCorrections,
  loadStoredApiKey,
  saveStoredApiKey,
  setAnalysis,
  setData,
  setOutputLanguage,
  state,
} from "./state.js";
import {
  CHAT_SYSTEM_PROMPT,
  STORY_SYSTEM_PROMPT,
  SYSTEM_PROMPT,
  buildAnalyzePrompt,
  buildChatHistory,
  buildPlanPrompt,
  buildStoryPrompt,
  buildStrictStoryPrompt,
  gemini,
} from "./api.js";
import {
  addChatMessage,
  clearChatLog,
  getPlanOutputText,
  getStoryOutputText,
  renderInsights,
  revealResultSections,
  setBusy,
  setError,
  setPlanOutput,
  setStatus,
  setStoryOutput,
  showSavedKeyFeedback,
  updateDataInfo,
} from "./render.js";
import {
  findLeakedTopics,
  hasGeneratedText,
  privateTopics,
  publicData,
  safeJSON,
} from "./lib.js";

/**
 * Read the current trimmed API key from the header input.
 * @returns {string} Current API key input value.
 */
function getApiKey() {
  return $("apiKey").value.trim();
}

/**
 * Run an async UI task with unified busy, status, and error handling.
 * @param {Object} ui - Target element IDs and status label.
 * @param {string} ui.buttonId - Trigger button ID to disable while running.
 * @param {string} ui.statusId - Status region ID.
 * @param {string} ui.errorId - Error alert region ID.
 * @param {string} ui.pendingMessage - Status text displayed while running.
 * @param {() => Promise<void>} action - Async task to execute.
 * @returns {Promise<void>} Resolves once UI state has been restored.
 */
async function runTask({ buttonId, statusId, errorId, pendingMessage }, action) {
  setError(errorId, "");
  setBusy(buttonId, true);
  setStatus(statusId, pendingMessage);
  try {
    await action();
  } catch (err) {
    setError(errorId, err.message);
    setStatus(statusId, "");
  } finally {
    setBusy(buttonId, false);
  }
}

/**
 * Copy a generated output panel to the clipboard after verifying non-placeholder content exists.
 * @param {Object} options - Copy guard messages and text getter.
 * @param {() => string} options.getText - Function returning the target output text.
 * @param {string} options.emptyErrorMessage - Error shown when no generated text is present.
 * @param {string} options.successMessage - Status shown after a successful clipboard write.
 * @returns {Promise<void>} Resolves when clipboard handling finishes.
 */
async function copyGeneratedOutput({
  getText,
  emptyErrorMessage,
  successMessage,
}) {
  setError("oErr", "");
  const text = getText();
  if (!hasGeneratedText(text)) {
    setStatus("oStatus", "");
    setError("oErr", emptyErrorMessage);
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    setStatus("oStatus", successMessage);
  } catch {
    setStatus("oStatus", "");
    setError("oErr", "Could not copy to clipboard.");
  }
}

/**
 * Submit the current chat question using grounded analysis context.
 * @returns {Promise<void>} Resolves when the reply or error is rendered.
 */
async function sendChat() {
  const question = $("chatIn").value.trim();
  if (!question || !state.analysis) return;

  $("chatIn").value = "";
  setError("cErr", "");
  addChatMessage("u", question);
  setBusy("chatSend", true);

  try {
    const history = buildChatHistory(state.data, state.analysis, state.chat);
    const answer = await gemini(question, {
      system: CHAT_SYSTEM_PROMPT,
      history,
      apiKey: getApiKey(),
    });
    appendChatTurn(question, answer);
    addChatMessage("a", answer);
  } catch (err) {
    setError("cErr", err.message);
  } finally {
    setBusy("chatSend", false);
  }
}

// ---------- Initial state & event wiring ----------
$("apiKey").value = loadStoredApiKey();
setOutputLanguage($("outLang").value);

$("outLang").onchange = () => {
  setOutputLanguage($("outLang").value);
};

$("saveKey").onclick = () => {
  saveStoredApiKey($("apiKey").value);
  showSavedKeyFeedback();
};

$("file").onchange = async (e) => {
  let added = "";
  const names = [...e.target.files].map((f) => f.name).join(", ");
  for (const file of e.target.files) {
    added += `\n\n=== FILE: ${file.name} ===\n` + (await file.text());
  }
  // Replace (not append) so only the newly uploaded data is analyzed.
  $("data").value = added.trim();
  // Runs after updateDataInfo() below, so the file note is not overwritten.
  queueMicrotask(() => {
    $("dataInfo").textContent = `Loaded: ${names} (${$("data").value.length.toLocaleString()} characters)`;
  });
  updateDataInfo();
};

$("data").oninput = updateDataInfo;
$("data").autocomplete = "off";

// Clear button: empties the textbox and the chosen file.
const clearBtn = document.createElement("button");
clearBtn.type = "button";
clearBtn.className = "sec";
clearBtn.id = "clearData";
clearBtn.textContent = "Clear";
clearBtn.setAttribute("aria-label", "Clear all entered data");
$("sample").after(clearBtn);
clearBtn.onclick = () => {
  $("data").value = "";
  $("file").value = "";
  updateDataInfo();
  $("dataInfo").textContent = "Cleared.";
};

$("sample").onclick = () => {
  $("data").value = SAMPLE_DATA;
  updateDataInfo();
};

$("analyze").onclick = async () => {
  const trimmed = setData($("data").value);
  setOutputLanguage($("outLang").value);
  setError("aErr", "");
  if (trimmed.length < MIN_DATA_LENGTH) {
    setError("aErr", "Please add more data (at least a few entries).");
    return;
  }

  await runTask(
    {
      buttonId: "analyze",
      statusId: "aStatus",
      errorId: "aErr",
      pendingMessage: "Analyzing...",
    },
    async () => {
      const prompt = buildAnalyzePrompt(state.data, state.outputLanguage);
      const out = await gemini(prompt, {
        json: true,
        system: SYSTEM_PROMPT,
        apiKey: getApiKey(),
      });
      setAnalysis(safeJSON(out));
      clearChatLog();
      renderInsights();
      revealResultSections();
      setStatus(
        "aStatus",
        state.data.length > CLIP_LIMITS.ANALYZE
          ? "Only the first 60,000 characters were analyzed."
          : "Done.",
      );
    },
  );
};

$("chatSend").onclick = sendChat;
$("chatIn").onkeydown = (e) => {
  if (e.key === "Enter") sendChat();
};

$("planBtn").onclick = () =>
  runTask(
    {
      buttonId: "planBtn",
      statusId: "oStatus",
      errorId: "oErr",
      pendingMessage: "Building plan...",
    },
    async () => {
      const prompt = buildPlanPrompt(
        state.data,
        state.analysis,
        getUserCorrections(),
        state.outputLanguage,
      );
      const plan = await gemini(prompt, {
        system: SYSTEM_PROMPT,
        apiKey: getApiKey(),
      });
      setPlanOutput(plan);
      setStatus("oStatus", "Plan ready.");
    },
  );

$("storyBtn").onclick = () =>
  runTask(
    {
      buttonId: "storyBtn",
      statusId: "oStatus",
      errorId: "oErr",
      pendingMessage: "Writing story...",
    },
    async () => {
      const topics = privateTopics($("privTopics").value);
      const safeData = publicData(state.data, topics);
      const prompt = buildStoryPrompt(safeData, topics, state.outputLanguage);
      let story = await gemini(prompt, {
        system: STORY_SYSTEM_PROMPT,
        apiKey: getApiKey(),
      });

      const leaked = findLeakedTopics(story, topics);
      if (leaked.length) {
        story = await gemini(buildStrictStoryPrompt(prompt, leaked), {
          system: STORY_SYSTEM_PROMPT,
          apiKey: getApiKey(),
        });
      }

      const remaining = findLeakedTopics(story, topics);
      setStoryOutput(story);
      setStatus(
        "oStatus",
        remaining.length
          ? `Warning: story may still mention ${remaining.join(", ")}. Please review before sharing.`
          : "Story ready. Private content excluded.",
      );
    },
  );

$("copyPlanBtn").onclick = () =>
  copyGeneratedOutput({
    getText: getPlanOutputText,
    emptyErrorMessage: "Generate the plan first, then copy it.",
    successMessage: "Plan copied",
  });

$("copyStoryBtn").onclick = () =>
  copyGeneratedOutput({
    getText: getStoryOutputText,
    emptyErrorMessage: "Generate the story first, then copy it.",
    successMessage: "Story copied",
  });
