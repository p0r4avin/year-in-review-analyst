// Cloudflare Pages Function: proxies requests to Gemini so the API key stays server-side.
export async function onRequestPost({ request, env }) {
  if (!env.GEMINI_API_KEY) {
    return new Response("Server is missing GEMINI_API_KEY", { status: 500 });
  }
  let payload;
  try {
    payload = await request.json();
  } catch (e) {
    return new Response("Invalid JSON body", { status: 400 });
  }
  const allowed = ["gemini-2.5-flash"];
  const model = allowed.includes(payload.model) ? payload.model : "gemini-2.5-flash";
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.GEMINI_API_KEY}`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload.body) }
  );
  return new Response(await res.text(), {
    status: res.status,
    headers: { "Content-Type": "application/json" },
  });
}
