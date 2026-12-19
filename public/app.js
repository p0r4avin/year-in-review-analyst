import { privateTopics, publicData, safeJSON } from "./lib.js";

// ---------- State ----------
const MODEL = "gemini-3.5-flash-lite";
const state = { data: "", analysis: null, chat: [], activeTab: 0 };
const $ = id => document.getElementById(id);

// ---------- API key ----------
$("apiKey").value = localStorage.getItem("gkey") || "";
$("saveKey").onclick = () => {
  localStorage.setItem("gkey", $("apiKey").value.trim());
  $("saveKey").textContent = "Saved";
  setTimeout(() => {
    $("saveKey").textContent = "Save";
  }, 1200);
};

// ---------- Gemini call ----------
async function gemini(prompt, { json = false, system = "", history = [] } = {}) {
  const key = $("apiKey").value.trim();
  const contents = [...history, { role: "user", parts: [{ text: prompt }] }];
  const body = { contents, generationConfig: { temperature: 0.4 } };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  if (json) body.generationConfig.responseMimeType = "application/json";

  // With a personal key: call Gemini directly. Without one: use the server-side proxy (/api/gemini) that holds the key.
  const res = key
    ? await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(key)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      })
    : await fetch("/api/gemini", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: MODEL, body })
      });

  if (!res.ok) {
    const t = await res.text();
    throw new Error("Gemini API error " + res.status + ": " + t.slice(0, 300));
  }
  const j = await res.json();
  const text = j.candidates?.[0]?.content?.parts?.map(p => p.text).join("") || "";
  if (!text) throw new Error("Empty response from Gemini. Try again.");
  return text;
}

// ---------- Data input ----------
$("file").onchange = async e => {
  let add = "";
  for (const f of e.target.files) {
    add += `\n\n=== FILE: ${f.name} ===\n` + await f.text();
  }
  $("data").value = ($("data").value + add).trim();
  updateInfo();
};

$("data").oninput = updateInfo;

function updateInfo() {
  const n = $("data").value.length;
  $("dataInfo").textContent = n ? `${n.toLocaleString()} characters loaded` : "";
}

$("sample").onclick = () => {
  $("data").value = `2026-01-05 Journal: Started the year energized. New goal: ship the mobile app by June. Gym 4x this week.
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
  updateInfo();
};

// ---------- Helpers ----------
function clip(s, n = 60000) {
  return s.length > n ? s.slice(0, n) + "\n[...truncated for length]" : s;
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

const SYSTEM = `You are an honest, rigorous Year-in-Review analyst. Rules:
1. Every claim must be tied to specific evidence quoted or closely paraphrased from the user's data, with its date or source when available.
2. If evidence is thin, ambiguous or only one data point, say so plainly and lower the confidence. Never invent facts, numbers or events.
3. Separate what the data shows from your interpretation.
4. Be warm but direct. Do not flatter. Point out blind spots.
5. If the user challenges a conclusion, reconsider honestly: concede when they are right, hold your ground with evidence when they are not.`;

// ---------- Analyze ----------
$("analyze").onclick = async () => {
  state.data = $("data").value.trim();
  $("aErr").textContent = "";
  if (state.data.length < 50) {
    $("aErr").textContent = "Please add more data (at least a few entries).";
    return;
  }
  $("analyze").disabled = true;
  $("aStatus").textContent = "Analyzing...";
  try {
    const prompt = `Analyze the following data from a person's or team's year. Return ONLY JSON in this exact shape:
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
DATA:
${clip(state.data)}`;
    const out = await gemini(prompt, { json: true, system: SYSTEM });
    state.analysis = safeJSON(out);
    state.chat = [];
    $("chatlog").innerHTML = "";
    renderInsights();
    ["insCard", "chatCard", "outCard"].forEach(id => {
      $(id).hidden = false;
    });
    $("insCard").scrollIntoView({ behavior: "smooth" });
    $("aStatus").textContent =
      state.data.length > 60000
        ? "Only the first 60,000 characters were analyzed."
        : "Done.";
  } catch (e) {
    $("aErr").textContent = e.message;
    $("aStatus").textContent = "";
  }
  $("analyze").disabled = false;
};

// ---------- Render insights ----------
function renderInsights() {
  const a = state.analysis;
  const cats = a.categories || [];
  if (state.activeTab > cats.length) state.activeTab = 0;

  const tabList = $("insTabs");
  tabList.innerHTML = "";
  const tabs = [{ name: "Overview" }, ...cats];

  tabs.forEach((c, i) => {
    const selected = i === state.activeTab;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tab" + (selected ? " on" : "");
    b.id = `tab-${i}`;
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", selected ? "true" : "false");
    b.setAttribute("aria-controls", "insBody");
    b.setAttribute("aria-label", `${c.name} insights`);
    b.tabIndex = selected ? 0 : -1;
    b.textContent = c.name;
    b.onclick = () => {
      state.activeTab = i;
      renderInsights();
    };
    b.onkeydown = e => {
      let next = null;
      if (e.key === "ArrowRight") next = (i + 1) % tabs.length;
      else if (e.key === "ArrowLeft") next = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === "Home") next = 0;
      else if (e.key === "End") next = tabs.length - 1;
      if (next !== null) {
        e.preventDefault();
        state.activeTab = next;
        renderInsights();
        $(`tab-${next}`)?.focus();
      }
    };
    tabList.appendChild(b);
  });

  $("insBody").setAttribute("aria-labelledby", `tab-${state.activeTab}`);

  if (state.activeTab === 0) {
    $("insBody").innerHTML = `<div class="ins"><h3>Summary</h3><div>${esc(a.summary)}</div></div>
      <div class="ins"><h3>Data coverage</h3><div class="ev">${esc(a.data_quality)}</div></div>`;
  } else {
    const c = cats[state.activeTab - 1];
    $("insBody").innerHTML = (c.items || []).map(it => `
      <div class="ins">
        <h3>${esc(it.title)}</h3>
        <span class="tag ${esc(it.confidence)}">confidence: ${esc(it.confidence)}</span>
        <div class="ins-text">${esc(it.insight)}</div>
        ${(it.evidence || []).map(e => `<div class="ev">${esc(e)}</div>`).join("")}
        ${it.evidence_note ? `<div class="thin">Note: ${esc(it.evidence_note)}</div>` : ""}
      </div>`).join("");
  }

  const m = a.monthly || [];
  $("monthly").innerHTML = m.length
    ? `<h3 class="subhead monthly-head">Energy by month</h3>` + m.map(x => `
      <div class="month">
        <span class="month-label">${esc(x.month)}</span>
        ${x.energy_score == null
          ? `<span class="status">no data</span>`
          : `<div class="bar" aria-hidden="true" style="width:${Number(x.energy_score) * 22}px"></div><b>${esc(x.energy_score)}</b>`}
        <span class="status">${esc(x.reason)}</span>
      </div>`).join("")
    : "";
}

// ---------- Chat ----------
function addMsg(role, text) {
  const d = document.createElement("div");
  d.className = "msg " + (role === "u" ? "u" : "a");
  d.textContent = text;
  $("chatlog").appendChild(d);
  $("chatlog").scrollTop = 1e9;
}

async function sendChat() {
  const q = $("chatIn").value.trim();
  if (!q || !state.analysis) return;
  $("chatIn").value = "";
  $("cErr").textContent = "";
  addMsg("u", q);
  $("chatSend").disabled = true;
  try {
    const ctx = `USER DATA:\n${clip(state.data, 40000)}\n\nCURRENT ANALYSIS (JSON):\n${JSON.stringify(state.analysis)}\n\nAnswer the user's question using only this data. Cite dates/entries as evidence. If evidence is thin, say so. If they challenge a conclusion, reassess honestly and state clearly whether your conclusion changes.`;
    const history = [
      { role: "user", parts: [{ text: ctx }] },
      { role: "model", parts: [{ text: "Understood. Ask me anything about the year." }] },
      ...state.chat
    ];
    const ans = await gemini(q, {
      system: `${SYSTEM}\n6. Answer in plain text only. Do not use markdown symbols such as #, *, or **.`,
      history
    });
    state.chat.push({ role: "user", parts: [{ text: q }] }, { role: "model", parts: [{ text: ans }] });
    addMsg("a", ans);
  } catch (e) {
    $("cErr").textContent = e.message;
  }
  $("chatSend").disabled = false;
}

$("chatSend").onclick = sendChat;
$("chatIn").onkeydown = e => {
  if (e.key === "Enter") sendChat();
};

// ---------- Plan ----------
$("planBtn").onclick = async () => {
  $("oErr").textContent = "";
  $("planBtn").disabled = true;
  $("oStatus").textContent = "Building plan...";
  try {
    const corrections = state.chat.filter(m => m.role === "user").map(m => m.parts[0].text).join("\n- ");
    const prompt = `Using the analysis and data below, write a realistic plan for the year ahead.
Structure:
1. Top 3 priorities (each tied to a specific finding and its evidence)
2. Habits to keep / start / stop (concrete, measurable)
3. Quarter-by-quarter roadmap (Q1-Q4), with 2-3 actions each
4. Risks and early warning signs (based on past drains)
5. A monthly check-in question to ask yourself
Be realistic about capacity: do not stack more than the evidence suggests the person can handle. Flag where the plan rests on thin evidence.
Targets must be realistic and achievable, avoid absolute rules like 'zero' or 'never'.
Plain text, no markdown symbols like ** or #. Use simple numbering and dashes.
USER CORRECTIONS DURING CHAT (honor these):
- ${corrections || "none"}
ANALYSIS:
${JSON.stringify(state.analysis)}
DATA:
${clip(state.data, 30000)}`;
    $("planOut").textContent = await gemini(prompt, { system: SYSTEM });
    $("oStatus").textContent = "Plan ready.";
  } catch (e) {
    $("oErr").textContent = e.message;
    $("oStatus").textContent = "";
  }
  $("planBtn").disabled = false;
};

// ---------- Story (privacy-safe) ----------
$("storyBtn").onclick = async () => {
  $("oErr").textContent = "";
  $("storyBtn").disabled = true;
  $("oStatus").textContent = "Writing story...";
  try {
    const topics = privateTopics($("privTopics").value);
    const safeData = publicData(state.data, topics);
    // Only the safe data goes in. Analysis is regenerated from safe data so private details cannot leak through it.
    const prompt = `Write a shareable "year in review" story (350-500 words) in first person, warm, honest and specific, with a short title, a beginning, a turning point and a closing look ahead.
Use ONLY the data below. Do not invent facts. Do not mention or hint at these private topics: ${topics.length ? topics.join(", ") : "none listed"}.
Plain text only, no markdown symbols.
DATA (private entries already removed):
${clip(safeData, 40000)}`;
    let story = await gemini(prompt, { system: SYSTEM });
    // Safety net: if a private topic leaked, regenerate once with a stricter instruction
    const leaked = topics.filter(t => story.toLowerCase().includes(t.toLowerCase()));
    if (leaked.length) {
      story = await gemini(prompt + `\nIMPORTANT: your last draft mentioned these forbidden words: ${leaked.join(", ")}. Rewrite without them or any hint of them.`, { system: SYSTEM });
    }
    const still = topics.filter(t => story.toLowerCase().includes(t.toLowerCase()));
    $("storyOut").textContent = story;
    $("oStatus").textContent = still.length
      ? "Warning: story may still mention " + still.join(", ") + ". Please review before sharing."
      : "Story ready. Private content excluded.";
  } catch (e) {
    $("oErr").textContent = e.message;
    $("oStatus").textContent = "";
  }
  $("storyBtn").disabled = false;
};

$("copyBtn").onclick = async () => {
  $("oErr").textContent = "";
  try {
    await navigator.clipboard.writeText($("storyOut").textContent);
    $("oStatus").textContent = "Story copied";
  } catch {
    $("oErr").textContent = "Could not copy story to clipboard.";
  }
};
