// Cloudflare Worker: serves the static app and proxies Gemini calls so the API key stays server-side.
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
      if (Number.isFinite(contentLength) && contentLength > 500000) {
        return new Response("Request body too large (maximum 500,000 bytes).", {
          status: 413,
        });
      }
      const rawBody = await request.arrayBuffer();
      if (rawBody.byteLength > 500000) {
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
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.GEMINI_API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload.body),
        },
      );
      return new Response(await res.text(), {
        status: res.status,
        headers: { "Content-Type": "application/json" },
      });
    }
    return env.ASSETS.fetch(request);
  },
};
