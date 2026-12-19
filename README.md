# Year-in-Review Analyst

A GenAI assistant (Google Gemini) that turns a person's or team's year into honest, evidence-backed reflection.

## Features
- Upload or paste journal notes, calendar exports, CSVs, project logs, and retrospectives
- Insights in four groups (Patterns, Turning points, Drains and energizers, Blind spots), each with quoted evidence, a confidence level, and a plain admission when evidence is thin
- Monthly energy view
- Chat: ask anything about the year or challenge the conclusions
- Realistic plan for the year ahead (incorporates your chat corrections)
- Privacy-safe shareable story that excludes any line tagged `[private]` and any listed private topics

## Stack
- **Static frontend (`public/`)**: HTML, CSS, and modular JavaScript (`index.html`, `styles.css`, `app.js`, `lib.js`)
- **Cloudflare Worker (`src/worker.js`)**: Serves static assets from `public/` and proxies `POST /api/gemini` requests to Google Gemini so the server-side API key never reaches the browser
- **Configuration (`wrangler.jsonc`)**: Configures the Worker entry point (`src/worker.js`) and static assets binding (`./public`)

## Run locally
1. Create a `.dev.vars` file in the project root with your Gemini API key:
   ```
   GEMINI_API_KEY=your_gemini_api_key_here
   ```
   (Users can also optionally paste their own Gemini API key in the page header.)
2. Start the local Worker dev server:
   ```
   npm run dev
   ```

## Test
Run the Node unit test suite (`tests/lib.test.js`) with:
```
npm test
```

## How to try it
1. Open the app in your browser.
2. Click **Load sample data**.
3. Click **Analyze my year**.
