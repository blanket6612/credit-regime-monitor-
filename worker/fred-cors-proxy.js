/**
 * Cloudflare Worker — Unified Static Assets + CORS Proxy
 * - Static UI    : GET / , /css/* , /js/* (served via env.ASSETS)
 * - FRED series  : GET /api/proxy?series_id=BAMLH0A0HYM2&api_key=YOUR_KEY&limit=35
 * - ETF / VIX    : GET /api/proxy?symbol=HYG
 * - Naver bonds  : GET /api/proxy?market=naver_bond
 */
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "*"
};

function jsonError(status, message) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS }
  });
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    const sym = u.searchParams.get("symbol");
    const mkt = u.searchParams.get("market");
    const seriesId = u.searchParams.get("series_id");

    const isProxyRoute =
      u.pathname === "/api/proxy" ||
      (u.pathname === "/" && Boolean(sym || mkt || seriesId));

    if (!isProxyRoute) {
      if (env && env.ASSETS) {
        return env.ASSETS.fetch(req);
      }
      return jsonError(404, "Static assets not yet deployed. Push wrangler.jsonc to GitHub to build and deploy static files.");
    }

    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (req.method !== "GET") {
      return jsonError(405, "Method Not Allowed");
    }

    let target = "";
    let routeKind = "";
    if (mkt === "naver_bond") {
      target = "https://api.stock.naver.com/marketindex/bond";
      routeKind = "naver_bond";
    } else if (sym) {
      target = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=1d&range=1mo`;
      routeKind = "yahoo_chart";
    } else if (seriesId) {
      const key = u.searchParams.get("api_key") || "";
      const limit = u.searchParams.get("limit") || "35";
      target = `https://api.stlouisfed.org/fred/series/observations?series_id=${encodeURIComponent(seriesId)}&api_key=${encodeURIComponent(key)}&file_type=json&sort_order=desc&limit=${encodeURIComponent(limit)}`;
      routeKind = "fred_series";
    } else {
      return jsonError(400, "Missing query parameter: provide series_id, symbol, or market=naver_bond");
    }

    try {
      const res = await fetch(target, {
        headers: { "User-Agent": "Mozilla/5.0" }
      });
      const body = await res.text();
      console.log(JSON.stringify({ event: "proxy_fetch", routeKind, status: res.status }));
      return new Response(body, {
        status: res.status,
        headers: {
          "Content-Type": "application/json",
          ...CORS_HEADERS
        }
      });
    } catch (err) {
      console.error(JSON.stringify({ event: "proxy_error", routeKind, message: String(err) }));
      return jsonError(502, "Upstream fetch failed");
    }
  }
};
