# Year-in-Review Analyst

A GenAI assistant (Google Gemini) that turns a person's or team's year into honest, evidence-backed reflection.

## Features

- Upload or paste journal notes, calendar exports (`.ics`), CSVs, JSON project logs, and retrospectives. Uploading a file replaces the textbox content, and **Clear** empties it.
- Insights in four groups (Patterns, Turning points, Drains and energizers, Blind spots), each with quoted evidence, a confidence level, and a plain admission when evidence is thin
- Monthly energy view (months without data are shown as "no data", never invented)
- Chat: ask anything about the year or challenge the conclusions; the assistant concedes when you are right and holds its ground with evidence when you are not
- Realistic plan for the year ahead (incorporates your chat corrections)
- Privacy-safe shareable story that excludes any line tagged `[private]` and any listed private topics, with a leak check and one automatic rewrite
- Output language: Auto (matches your data), English, Hindi, or Hinglish
- Copy buttons for the plan and the story

## Stack

- **Static frontend (`public/`)**: HTML, CSS, and modular ES modules (`index.html`, `styles.css`, `app.js`, `state.js`, `api.js`, `render.js`, `lib.js`)
- **Cloudflare Worker (`src/worker.js`)**: Serves static assets from `public/` and proxies `POST /api/gemini` requests to Google Gemini so the server-side API key never reaches the browser
- **Gemini model**: `gemini-3.5-flash-lite`, used for analysis (JSON mode), chat, plan, and story generation
- **Configuration (`wrangler.jsonc`)**: Worker entry point (`src/worker.js`) and static assets binding (`./public`)

## Efficiency

- Chat and plan prompts reuse an in-memory representation of the analysis with column names listed once. Source text and conversation history retain their existing limits.
- Chat blocks overlapping sends and ignores stale replies after reanalysis. The Worker serializes the request once across retries and streams the final response.

- **Calendar exports are compacted before prompting.** Structural `.ics` lines (`BEGIN`, `END`, `UID`, `DTSTAMP`, `DTEND`, `PRODID`, `VERSION`, `X-*`) are dropped and `DTSTART` becomes a plain date, so only human-readable content reaches the model. On a three-event export this cut the prompt from 536 to 141 characters, 74% fewer, with every event title and date preserved.
- **Repeat analyses cost nothing.** The last analysis is kept in memory and reused when the data and the output language are unchanged, so clicking *Analyze my year* again sends no Gemini request. The cache is never written to storage, so personal data does not outlive the page.
- **Every request is bounded.** A 45-second abort timeout stops a hung request from leaving the UI disabled, and the Worker retries only transient failures, at most three times.
- Trailing whitespace and repeated blank lines are removed once, when the data is read, rather than on every prompt build.

## Reliability and safety

- The Worker retries Gemini responses with status 429, 500, or 503 up to 3 times with a growing delay, and the UI shows a friendly message if Gemini is still busy.
- Request bodies are limited to 500,000 bytes (HTTP 413 above that), and only the allowed model name is forwarded.
- All model output is HTML-escaped before it is rendered.
- The Gemini key lives only in a Cloudflare secret or in a git-ignored local file, never in the repository or the browser bundle.

## Project layout

```text
public/
  index.html   Accessible UI markup and module entry point
  styles.css   Theme, layout, focus styles, and WCAG AA contrast tokens
  app.js       Event handler wiring across modules
  state.js     Shared state, configuration constants, and state helpers
  api.js       Gemini client (direct key or /api/gemini proxy) and prompt builders
  render.js    DOM rendering for insights, monthly bars, chat, and outputs
  lib.js       Pure helper functions (privacy filtering, data compaction, JSON parsing, escaping)
src/
  worker.js    Cloudflare Worker static asset server and /api/gemini proxy with retry
tests/
  lib.test.js           Unit tests for pure helpers in public/lib.js
  worker.test.js        Unit tests for src/worker.js request handling
  worker.retry.test.js  Unit tests for the Gemini retry behavior
  efficiency.test.js    Unit tests for data compaction, cache keys, and request timeouts
package.json   Node module config and npm scripts
wrangler.jsonc Cloudflare Worker and static assets configuration
```

## Run locally

1. In the project root, create a file named `.dev.vars` (it is git-ignored) that holds one variable named `GEMINI_API_KEY` with your Gemini key as its value.
2. Start the local Worker dev server with `npm run dev`, then open the local URL that Wrangler prints.
3. Optionally, a user can paste their own Gemini key in the page header instead.

## Test

Run the Node unit test suite with `npm test`.

## How to try it

1. Open the app in your browser.
2. Type or paste a few dated entries, upload a file, or click **Load sample data**.
3. Optionally list private topics (for example `salary, health`) and choose an output language.
4. Click **Analyze my year**, then explore the insights, ask or challenge in the chat, and build the plan and the shareable story.