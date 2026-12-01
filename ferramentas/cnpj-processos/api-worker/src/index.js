export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowedOrigins = new Set([
      "https://delta369369.github.io",
      "http://localhost:8787",
      "http://127.0.0.1:8787"
    ]);
    const cors = {
      "Access-Control-Allow-Origin": allowedOrigins.has(origin) ? origin : "null",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Accept, Content-Type",
      "Access-Control-Expose-Headers": "X-RateLimit-Remaining, X-RateLimit-Reset",
      "Vary": "Origin"
    };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405, cors);
    if (!allowedOrigins.has(origin)) return json({ error: "origin_not_allowed" }, 403, cors);
    if (!env.JURIDICO_API_KEY) return json({ error: "server_secret_not_configured" }, 503, cors);

    const incoming = new URL(request.url);
    const path = incoming.pathname;
    const allowed =
      /^\/api\/v1\/empresa\/[0-9]{14}$/.test(path) ||
      /^\/api\/v1\/busca$/.test(path) ||
      /^\/api\/v1\/socio\/[^/]+$/.test(path) ||
      /^\/api\/v1\/socio\/cpf\/[0-9]{6}$/.test(path) ||
      /^\/api\/v1\/due-diligence\/cnpj\/[0-9]{14}$/.test(path) ||
      /^\/api\/v1\/due-diligence\/cpf\/[0-9]{11}$/.test(path);
    if (!allowed) return json({ error: "endpoint_not_allowed" }, 404, cors);
    if (path === "/api/v1/busca") {
      const terms = incoming.searchParams.getAll("q");
      if (terms.length !== 1 || !terms[0] || terms[0].length > 120 || [...incoming.searchParams.keys()].some(k => k !== "q")) {
        return json({ error: "invalid_search_term" }, 400, cors);
      }
    } else if ([...incoming.searchParams.keys()].length) {
      return json({ error: "query_not_allowed" }, 400, cors);
    }

    const upstream = new URL("https://juridicoonline.com.br" + path);
    if (path === "/api/v1/busca") upstream.searchParams.set("q", incoming.searchParams.get("q"));
    try {
      const response = await fetch(upstream, {
        method: "GET",
        headers: { "Authorization": "Bearer " + env.JURIDICO_API_KEY, "Accept": "application/json" },
        redirect: "error"
      });
      const headers = new Headers(cors);
      headers.set("Content-Type", response.headers.get("Content-Type") || "application/json; charset=utf-8");
      for (const name of ["X-RateLimit-Remaining", "X-RateLimit-Reset"]) {
        const value = response.headers.get(name);
        if (value) headers.set(name, value);
      }
      headers.set("Cache-Control", "no-store");
      return new Response(response.body, { status: response.status, headers });
    } catch {
      return json({ error: "upstream_unavailable" }, 502, cors);
    }
  }
};

function json(body, status, headers) {
  const resultHeaders = new Headers(headers);
  resultHeaders.set("Content-Type", "application/json; charset=utf-8");
  resultHeaders.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(body), { status, headers: resultHeaders });
}