let accessJwksCache = { expiresAt: 0, keys: [] };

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
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Accept, Content-Type",
      "Access-Control-Expose-Headers": "X-RateLimit-Remaining, X-RateLimit-Reset",
      "Vary": "Origin"
    };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405, cors);
    if (!allowedOrigins.has(origin)) return json({ error: "origin_not_allowed" }, 403, cors);
    if (!(await verifyAccess(request, env))) return json({ error: "access_authentication_required" }, 401, cors);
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

async function verifyAccess(request, env) {
  const domain = String(env.CF_ACCESS_TEAM_DOMAIN || "").replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  const audience = String(env.CF_ACCESS_AUD || "");
  const token = request.headers.get("Cf-Access-Jwt-Assertion") || "";
  if (!domain || !audience || !token) return false;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    const header = decodeJson(parts[0]);
    const claims = decodeJson(parts[1]);
    if (header.alg !== "RS256" || !header.kid) return false;
    const issuer = String(claims.iss || "").replace(/\/+$/, "");
    if (issuer !== "https://" + domain) return false;
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!aud.includes(audience)) return false;
    const now = Math.floor(Date.now() / 1000);
    if (!Number.isFinite(claims.exp) || claims.exp <= now || (claims.nbf && claims.nbf > now)) return false;
    const keys = await getAccessKeys(domain);
    const jwk = keys.find(key => key.kid === header.kid);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const signature = decodeBase64Url(parts[2]);
    const signed = new TextEncoder().encode(parts[0] + "." + parts[1]);
    return await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, signature, signed);
  } catch {
    return false;
  }
}

async function getAccessKeys(domain) {
  if (accessJwksCache.expiresAt > Date.now() && accessJwksCache.keys.length) return accessJwksCache.keys;
  const response = await fetch("https://" + domain + "/cdn-cgi/access/certs", { cf: { cacheTtl: 300, cacheEverything: true } });
  if (!response.ok) throw new Error("Access keys unavailable");
  const data = await response.json();
  if (!Array.isArray(data.keys)) throw new Error("Invalid Access keys");
  accessJwksCache = { expiresAt: Date.now() + 5 * 60 * 1000, keys: data.keys };
  return data.keys;
}

function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
  return Uint8Array.from(atob(padded), char => char.charCodeAt(0));
}

function decodeJson(value) {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value)));
}

function json(body, status, headers) {
  const resultHeaders = new Headers(headers);
  resultHeaders.set("Content-Type", "application/json; charset=utf-8");
  resultHeaders.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(body), { status, headers: resultHeaders });
}