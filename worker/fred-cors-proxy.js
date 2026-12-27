/**
 * Cloudflare Worker — FRED API, Yahoo Finance ETF & Naver Bond Yield CORS Proxy
 * - FRED series : GET /?series_id=BAMLH0A0HYM2&api_key=YOUR_KEY&limit=35
 * - ETF chart   : GET /?symbol=HYG
 * - Naver bonds : GET /?market=naver_bond
 */
export default {
  async fetch(req) {
    if (req.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "*"
        }
      });
    }
    const u = new URL(req.url);
    const sym = u.searchParams.get("symbol");
    const mkt = u.searchParams.get("market");

    let target = "";
    if (mkt === "naver_bond") {
      target = "https://api.stock.naver.com/marketindex/bond";
    } else if (sym) {
      target = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=1d&range=1mo`;
    } else {
      const id = u.searchParams.get("series_id") || "BAMLH0A0HYM2";
      const key = u.searchParams.get("api_key") || "";
      const limit = u.searchParams.get("limit") || "35";
      target = `https://api.stlouisfed.org/fred/series/observations?series_id=${encodeURIComponent(id)}&api_key=${encodeURIComponent(key)}&file_type=json&sort_order=desc&limit=${limit}`;
    }

    const res = await fetch(target, {
      headers: { "User-Agent": "Mozilla/5.0" }
    });
    const body = await res.text();
    return new Response(body, {
      status: res.status,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*"
      }
    });
  }
};
