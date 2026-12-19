// Cloudflare Worker: serves the static app and proxies Gemini calls so the API key stays server-side.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/gemini") {
      if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
      if (!env.GEMINI_API_KEY) return new Response("Server is missing GEMINI_API_KEY", { status: 500 });
      let payload;
      try { payload = await request.json(); } catch (e) { return new Response("Invalid JSON body", { status: 400 }); }
      const allowed = ["gemini-3.5-flash-lite"];
      const model = allowed.includes(payload.model) ? payload.model : "gemini-3.5-flash-lite";
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.GEMINI_API_KEY}`,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload.body) }
      );
      return new Response(await res.text(), { status: res.status, headers: { "Content-Type": "application/json" } });
    }
    return env.ASSETS.fetch(request);
  },
};