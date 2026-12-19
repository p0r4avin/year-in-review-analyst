// Cloudflare Worker: serves the static app and proxies Gemini calls so the API key stays server-side.
const MAX_BODY_BYTES = 500000;
const MAX_ATTEMPTS = 3;
const RETRY_STATUSES = [429, 500, 503];
const DEFAULT_RETRY_BASE_MS = 800;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/gemini") {
      if (request.method !== "POST")
        return new Response("Method not allowed", { status: 405 });
      if (!env.GEMINI_API_KEY)
        return new Response("Server is missing GEMINI_API_KEY", {
          status: 500,
        });
      // Enforce a 500,000-byte request body limit using both Content-Length and actual byte count.
      const contentLength = Number(request.headers.get("content-length"));
      if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
        return new Response("Request body too large (maximum 500,000 bytes).", {
          status: 413,
        });
      }
      const rawBody = await request.arrayBuffer();
      if (rawBody.byteLength > MAX_BODY_BYTES) {
        return new Response("Request body too large (maximum 500,000 bytes).", {
          status: 413,
        });
      }
      let payload;
      try {
        payload = JSON.parse(new TextDecoder().decode(rawBody));
      } catch (e) {
        return new Response("Invalid JSON body", { status: 400 });
      }
      const allowed = ["gemini-3.5-flash-lite"];
      const model = allowed.includes(payload.model)
        ? payload.model
        : "gemini-3.5-flash-lite";
      const baseDelay = Number(env.RETRY_BASE_MS ?? DEFAULT_RETRY_BASE_MS);

      // Retry transient Gemini failures (overload / rate limit) with a growing delay.
      const body = JSON.stringify(payload.body);
      let res;
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.GEMINI_API_KEY}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body,
          },
        );
        if (!RETRY_STATUSES.includes(res.status) || attempt === MAX_ATTEMPTS)
          break;
        await res.body?.cancel();
        await new Promise((resolve) => setTimeout(resolve, baseDelay * attempt));
      }
      return new Response(res.body, {
        status: res.status,
        headers: { "Content-Type": "application/json" },
      });
    }
    return env.ASSETS.fetch(request);
  },
};