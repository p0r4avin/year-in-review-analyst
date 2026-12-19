# Year-in-Review Analyst

A GenAI assistant (Google Gemini) that turns a person's or team's year into honest, evidence-backed reflection.

## Features
- Upload or paste journal notes, calendar exports, CSVs, project logs, retrospectives
- Insights in four groups (patterns, turning points, drains/energizers, blind spots), each with quoted evidence, a confidence level and a plain admission when evidence is thin
- Monthly energy view
- Chat: ask anything about the year, or challenge the conclusions
- Realistic plan for the year ahead (uses your chat corrections)
- Shareable story that leaves out anything marked `[private]` or listed as a private topic

## Stack
Single-page HTML/JS app on Cloudflare Pages. A Pages Function (`functions/api/gemini.js`) proxies Gemini calls so the API key never reaches the browser.

## Run
Set the `GEMINI_API_KEY` environment variable in Cloudflare Pages, then deploy. Users can also paste their own Gemini key in the page header.
