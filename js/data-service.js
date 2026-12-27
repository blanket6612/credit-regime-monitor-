(function (app) {
  'use strict';

  // ===================================================================
  // 1. SERVERLESS CSV PARSER & FRED API / WORKER PROXY FETCHER
  // ===================================================================
  function parseFredCsvText(filename, text) {
    const lines = text.trim().split(/\r?\n/);
    if (lines.length < 2) return null;
    const header = lines[0].toUpperCase();
    const fname = filename.toUpperCase();

    let seriesType = null;
    if (fname.includes('BAMLH0A0HYM2') || header.includes('BAMLH0A0HYM2')) seriesType = 'HY_OAS';
    else if (fname.includes('BAMLH0A3HYC') || header.includes('BAMLH0A3HYC')) seriesType = 'CCC_OAS';
    else if (fname.includes('BAMLH0A1HYBB') || header.includes('BAMLH0A1HYBB')) seriesType = 'BB_OAS';
    else if (fname.includes('VIXCLS') || header.includes('VIXCLS')) seriesType = 'VIX';
    else return null;

    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',');
      if (cols.length < 2) continue;
      const d = cols[0].trim();
      const rawVal = parseFloat(cols[1].trim());
      if (!isNaN(rawVal)) {
        rows.push({ date: d, val: rawVal });
      }
    }
    if (rows.length < 2) return null;
    return { seriesType, rows };
  }

  function applyParsedSeries(seriesType, rows, sourceTag) {
    const recent = rows.slice(-20);
    const last = recent[recent.length - 1];
    const prev = recent[recent.length - 2] || last;
    const m = app.state.metrics;

    // FRED ICE BofA OAS CSVs are in percent (e.g., 3.65 -> 365 bps). Detect unit automatically.
    const toBps = (v) => (v < 45 ? Math.round(v * 100) : Math.round(v));

    if (seriesType === 'HY_OAS') {
      const bpsArr = recent.map((r) => toBps(r.val));
      m.series20d.hyOas = bpsArr;
      m.hyOas = bpsArr[bpsArr.length - 1];
      m.prevHyOas = toBps(prev.val);
      m.low20dOas = Math.min.apply(null, bpsArr);
      m.roc20d = Math.max(0, m.hyOas - m.low20dOas);
      const idx5 = Math.max(0, bpsArr.length - 6);
      m.chg5d = m.hyOas - bpsArr[idx5];
      m.asOfDate = last.date;
    } else if (seriesType === 'CCC_OAS') {
      m.cccOas = toBps(last.val);
      m.bifurcation = Math.max(0, m.cccOas - m.bbOas);
    } else if (seriesType === 'BB_OAS') {
      m.bbOas = toBps(last.val);
      m.bifurcation = Math.max(0, m.cccOas - m.bbOas);
    } else if (seriesType === 'VIX') {
      const vArr = recent.map((r) => Number(r.val.toFixed(2)));
      m.series20d.vix = vArr;
      m.vix = vArr[vArr.length - 1];
    }

    // Rebuild bifurcation sparkline end point
    m.series20d.bifur[m.series20d.bifur.length - 1] = m.bifurcation;
    m.sourceLabel = sourceTag;
    m.presetName = sourceTag;
  }

  function handleCsvFiles(fileList) {
    if (!fileList || fileList.length === 0) return;
    let loadedCount = 0;
    const files = Array.from(fileList);

    Promise.all(files.map((file) => new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const parsed = parseFredCsvText(file.name, String(ev.target.result || ''));
        if (parsed) {
          applyParsedSeries(parsed.seriesType, parsed.rows, 'CSV 로컬 로드');
          loadedCount++;
        }
        resolve();
      };
      reader.onerror = () => resolve();
      reader.readAsText(file);
    }))).then(() => {
      if (loadedCount > 0) {
        app.renderAll();
        app.showToast(`FRED CSV ${loadedCount}개 시계열 파싱 및 신호등 재계산 완료 (${app.state.metrics.asOfDate})`, 'success');
      } else {
        app.showToast('인식 가능한 FRED CSV 시리즈(BAMLH0A0HYM2, BAMLH0A3HYC, BAMLH0A1HYBB, VIXCLS)를 찾지 못했습니다.', 'warn');
      }
    });
  }

  async function fetchFromFredViaProxy() {
    const apiKey = document.getElementById('inputFredKey').value.trim();
    const proxyUrl = document.getElementById('inputProxyUrl').value.trim();

    if (!apiKey) {
      app.showToast('FRED API Key를 먼저 입력하거나 상단 로컬 CSV 드래그 앤 드롭을 이용해 주세요.', 'warn');
      return;
    }

    app.state.apiConfig.fredApiKey = apiKey;
    app.state.apiConfig.proxyUrl = proxyUrl;
    app.saveState();

    app.showToast('FRED 시계열 동기화를 요청하는 중...', 'info');
    let okCount = 0;

    for (const t of app.FRED_TARGETS) {
      try {
        let endpoint = '';
        if (proxyUrl) {
          const base = proxyUrl.replace(/\/$/, '');
          endpoint = `${base}?series_id=${encodeURIComponent(t.id)}&api_key=${encodeURIComponent(apiKey)}&limit=35`;
        } else {
          endpoint = `https://api.stlouisfed.org/fred/series/observations?series_id=${t.id}&api_key=${encodeURIComponent(apiKey)}&file_type=json&sort_order=desc&limit=35`;
        }

        const resp = await fetch(endpoint);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const json = await resp.json();
        if (json && Array.isArray(json.observations)) {
          const cleanRows = json.observations
            .filter((o) => o.value !== '.' && !isNaN(parseFloat(o.value)))
            .map((o) => ({ date: o.date, val: parseFloat(o.value) }))
            .reverse();
          if (cleanRows.length >= 2) {
            applyParsedSeries(t.type, cleanRows, 'FRED API 연동');
            okCount++;
          }
        }
      } catch (err) {
        console.warn(`FRED ${t.id} 동기화 실패:`, err);
      }
    }

    if (okCount > 0) {
      app.renderAll();
      app.showToast(`FRED API ${okCount}개 시리즈 최신화 완료 (기준일: ${app.state.metrics.asOfDate})`, 'success');
    } else {
      app.showToast('브라우저 CORS 차단 또는 키 오류로 직접 호출에 실패했습니다. Cloudflare Worker 프록시 URL을 설정하거나 CSV 파일을 드롭해 주세요.', 'error');
    }
  }

  // ===================================================================
  // 2. LIVE HYG / IEF 5-TRADING-DAY RETURN FETCHER
  //    (CORS-FREE DIRECT JSONP + MULTI-CDN FALLBACK FOR file:// & https://)
  // ===================================================================
  const nyDateFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });

  function toNyDateStr(unixSeconds) {
    const parts = nyDateFormatter.formatToParts(new Date(unixSeconds * 1000));
    let y = '';
    let m = '';
    let d = '';
    for (const p of parts) {
      if (p.type === 'year') y = p.value;
      else if (p.type === 'month') m = p.value;
      else if (p.type === 'day') d = p.value;
    }
    return `${y}-${m}-${d}`;
  }

  async function fetchWithTimeout(url, timeoutMs = 5500) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const resp = await fetch(url, { signal: ctrl.signal });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      return resp;
    } finally {
      clearTimeout(timer);
    }
  }

  // Dynamic <script> loader (JSONP callback or global variable assignment).
  // Works natively on file:// (Origin: null) and https:// without CORS blocks or shared-proxy rate limits.
  let jsonpCounter = 0;
  function loadScriptPayload({ buildUrl, isCallback = true, timeoutMs = 5000 }) {
    return new Promise((resolve, reject) => {
      const globalName = `__cr_jp_${Date.now()}_${++jsonpCounter}`;
      const script = document.createElement('script');
      script.async = true;
      script.referrerPolicy = 'no-referrer';
      let settled = false;

      const cleanup = () => {
        clearTimeout(timer);
        if (script.parentNode) script.parentNode.removeChild(script);
        try {
          delete window[globalName];
        } catch (e) {
          window[globalName] = undefined;
        }
      };

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('Script load timeout'));
      }, timeoutMs);

      if (isCallback) {
        window[globalName] = (data) => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(data);
        };
      } else {
        window[globalName] = undefined;
      }

      script.onload = () => {
        if (settled) return;
        settled = true;
        const val = !isCallback ? window[globalName] : undefined;
        cleanup();
        if (!isCallback && val !== undefined) {
          resolve(val);
        } else {
          reject(new Error('Empty JSONP response'));
        }
      };

      script.onerror = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('Script network error'));
      };

      script.src = buildUrl(globalName);
      (document.head || document.documentElement).appendChild(script);
    });
  }

  function compute5dFromBars(symbol, bars, divAdjusted, sourceLabel) {
    if (!Array.isArray(bars) || bars.length < 6) return null;
    const latest = bars[bars.length - 1];
    const base5d = bars[bars.length - 6];
    if (!latest || !base5d || !(base5d.close > 0) || !(latest.close > 0)) return null;

    const pct5d = ((latest.close - base5d.close) / base5d.close) * 100;
    return {
      symbol,
      pct5d: Number(pct5d.toFixed(2)),
      latestPrice: Number((latest.rawClose || latest.close).toFixed(2)),
      basePrice: Number((base5d.rawClose || base5d.close).toFixed(2)),
      asOfDate: latest.date,
      baseDate: base5d.date,
      divAdjusted: Boolean(divAdjusted),
      source: sourceLabel
    };
  }

  // Parser A: Eastmoney Global US ETF Forward-Adjusted Daily K-Line (fqt=1)
  function parseEastmoneyKline5d(symbol, payload, sourceLabel) {
    const klines = payload && payload.data && Array.isArray(payload.data.klines) ? payload.data.klines : null;
    if (!klines || klines.length < 6) return null;

    const byDate = new Map();
    for (let i = 0; i < klines.length; i++) {
      const cols = String(klines[i]).split(',');
      if (cols.length < 3) continue;
      const date = cols[0].trim().slice(0, 10);
      const close = parseFloat(cols[2]);
      if (/^\d{4}-\d{2}-\d{2}$/.test(date) && !isNaN(close) && close > 0) {
        byDate.set(date, { date, close });
      }
    }

    const bars = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
    return compute5dFromBars(symbol, bars, true, sourceLabel);
  }

  // Parser B: Tencent Finance Global US Stock Forward-Adjusted Daily K-Line (qfq)
  function parseTencentKline5d(symbol, payload, tencentCode, sourceLabel) {
    if (!payload || payload.code !== 0 || !payload.data || typeof payload.data !== 'object') return null;
    const symObj = payload.data[tencentCode] || Object.values(payload.data)[0];
    if (!symObj || typeof symObj !== 'object') return null;

    const isQfq = Array.isArray(symObj.qfqday) && symObj.qfqday.length >= 6;
    const rawRows = isQfq ? symObj.qfqday : (Array.isArray(symObj.day) ? symObj.day : null);
    if (!rawRows || rawRows.length < 6) return null;

    const byDate = new Map();
    for (let i = 0; i < rawRows.length; i++) {
      const r = rawRows[i];
      if (!Array.isArray(r) || r.length < 3) continue;
      const date = String(r[0]).trim().slice(0, 10);
      const close = parseFloat(r[2]);
      if (/^\d{4}-\d{2}-\d{2}$/.test(date) && !isNaN(close) && close > 0) {
        byDate.set(date, { date, close });
      }
    }

    const bars = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));

    // Integrate Tencent real-time quote snapshot (qt) if newer intraday trade exists
    if (symObj.qt && typeof symObj.qt === 'object') {
      const qtArr = symObj.qt[tencentCode] || Object.values(symObj.qt)[0];
      if (Array.isArray(qtArr) && qtArr.length > 30) {
        const livePrice = parseFloat(qtArr[3]);
        const dateMatch = String(qtArr[30] || '').match(/^(\d{4}-\d{2}-\d{2})/);
        if (!isNaN(livePrice) && livePrice > 0 && dateMatch) {
          const mktDate = dateMatch[1];
          if (bars.length > 0 && bars[bars.length - 1].date === mktDate) {
            bars[bars.length - 1].close = livePrice;
          } else if (bars.length === 0 || mktDate > bars[bars.length - 1].date) {
            bars.push({ date: mktDate, close: livePrice });
          }
        }
      }
    }

    return compute5dFromBars(symbol, bars, isQfq, sourceLabel);
  }

  // Parser C: Sina Finance US Stock Daily K-Line
  function parseSinaDailyK5d(symbol, arr, sourceLabel) {
    if (!Array.isArray(arr) || arr.length < 6) return null;
    const byDate = new Map();
    for (let i = 0; i < arr.length; i++) {
      const item = arr[i];
      if (!item) continue;
      const date = String(item.d || '').trim().slice(0, 10);
      const close = parseFloat(item.c);
      if (/^\d{4}-\d{2}-\d{2}$/.test(date) && !isNaN(close) && close > 0) {
        byDate.set(date, { date, close });
      }
    }
    const bars = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
    return compute5dFromBars(symbol, bars, false, sourceLabel);
  }

  // Parser D: CNBC Harmony Adjusted Daily Bars
  function parseCnbcBars5d(symbol, payload, sourceLabel) {
    const priceBars = payload && payload.barData && Array.isArray(payload.barData.priceBars)
      ? payload.barData.priceBars
      : null;
    if (!priceBars || priceBars.length < 6) return null;

    const byDate = new Map();
    for (let i = 0; i < priceBars.length; i++) {
      const b = priceBars[i];
      if (!b) continue;
      const close = parseFloat(b.close);
      if (isNaN(close) || close <= 0) continue;

      let date = '';
      if (typeof b.tradeTime === 'string') {
        const isoMatch = b.tradeTime.match(/^(\d{4})-(\d{2})-(\d{2})/);
        const compactMatch = b.tradeTime.match(/^(\d{4})(\d{2})(\d{2})/);
        if (isoMatch) date = `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
        else if (compactMatch) date = `${compactMatch[1]}-${compactMatch[2]}-${compactMatch[3]}`;
      }
      if (!date && b.tradeTimeinMills) {
        date = toNyDateStr(Number(b.tradeTimeinMills) / 1000);
      }

      if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        byDate.set(date, { date, close });
      }
    }

    const bars = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
    return compute5dFromBars(symbol, bars, true, sourceLabel);
  }

  // Parser E: Yahoo Finance v8 Chart JSON
  function parseYahooChart5d(symbol, payload, sourceLabel) {
    const result = payload && payload.chart && Array.isArray(payload.chart.result) && payload.chart.result[0];
    if (!result || !Array.isArray(result.timestamp) || !result.indicators || !Array.isArray(result.indicators.quote)) {
      return null;
    }

    const timestamps = result.timestamp;
    const quoteObj = result.indicators.quote[0] || {};
    const closes = Array.isArray(quoteObj.close) ? quoteObj.close : [];
    const adjArr =
      result.indicators.adjclose &&
      Array.isArray(result.indicators.adjclose) &&
      result.indicators.adjclose[0] &&
      Array.isArray(result.indicators.adjclose[0].adjclose)
        ? result.indicators.adjclose[0].adjclose
        : null;

    const byDate = new Map();
    for (let i = 0; i < timestamps.length; i++) {
      const rawClose = closes[i];
      if (typeof rawClose !== 'number' || isNaN(rawClose) || rawClose <= 0) continue;
      const adjClose = (adjArr && typeof adjArr[i] === 'number' && !isNaN(adjArr[i]) && adjArr[i] > 0)
        ? adjArr[i]
        : rawClose;
      const nyDate = toNyDateStr(timestamps[i]);
      byDate.set(nyDate, { date: nyDate, close: adjClose, rawClose });
    }

    const bars = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));

    const meta = result.meta || {};
    const livePrice = Number(meta.regularMarketPrice);
    const liveTime = Number(meta.regularMarketTime);
    if (!isNaN(livePrice) && livePrice > 0 && !isNaN(liveTime) && liveTime > 0) {
      const mktDate = toNyDateStr(liveTime);
      if (bars.length > 0 && bars[bars.length - 1].date === mktDate) {
        const last = bars[bars.length - 1];
        last.close = last.rawClose > 0 ? last.close * (livePrice / last.rawClose) : livePrice;
        last.rawClose = livePrice;
      } else if (bars.length === 0 || mktDate > bars[bars.length - 1].date) {
        bars.push({ date: mktDate, close: livePrice, rawClose: livePrice });
      }
    }

    if (bars.length < 6) return null;
    const latest = bars[bars.length - 1];
    const base5d = bars[bars.length - 6];
    const rawRatio = latest.rawClose / base5d.rawClose;
    const adjRatio = latest.close / base5d.close;

    return compute5dFromBars(symbol, bars, Math.abs(rawRatio - adjRatio) > 0.0005, sourceLabel);
  }

  async function fetchSingleEtf5d(symbol) {
    const allowed = ['HYG', 'IEF'];
    if (!allowed.includes(symbol)) throw new Error(`Unsupported symbol: ${symbol}`);

    const ts = Date.now();
    const configuredProxy = (app.state.apiConfig && app.state.apiConfig.proxyUrl || '').trim();
    const errors = [];

    // Exchange code mappings: HYG is NYSE Arca (107 / 106, .AM / .N), IEF is NASDAQ (105, .OQ)
    const eastmoneySecids = symbol === 'IEF'
      ? ['105.IEF', '107.IEF', '106.IEF']
      : ['107.HYG', '106.HYG', '105.HYG'];

    const tencentCodes = symbol === 'IEF'
      ? ['usIEF.OQ', 'usIEF.AM', 'usIEF.N', 'usIEF']
      : ['usHYG.AM', 'usHYG.N', 'usHYG.OQ', 'usHYG'];

    const strategies = [];

    // Tier 1: User-configured Cloudflare Worker proxy (if configured)
    if (configuredProxy) {
      const base = configuredProxy.replace(/\/$/, '');
      strategies.push({
        name: 'Cloudflare Worker',
        run: async () => {
          const resp = await fetchWithTimeout(`${base}?symbol=${encodeURIComponent(symbol)}&_=${ts}`, 5000);
          const json = await resp.json();
          return parseYahooChart5d(symbol, json, 'Cloudflare Worker');
        }
      });
    }

    // Tier 2: Eastmoney Global US ETF Forward-Adjusted Daily K-Line via CORS-free JSONP (<script>)
    strategies.push({
      name: 'Eastmoney JSONP',
      run: async () => {
        for (const secid of eastmoneySecids) {
          try {
            const payload = await loadScriptPayload({
              isCallback: true,
              timeoutMs: 4500,
              buildUrl: (cb) =>
                `https://push2his.eastmoney.com/api/qt/stock/kline/get?cb=${cb}&ut=fa5fd1943c7b386f172d6893dbfba10b&secid=${secid}&klt=101&fqt=1&lmt=15&end=20500000&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55&_=${ts}`
            });
            const parsed = parseEastmoneyKline5d(symbol, payload, '실시간 일봉 (배당보정)');
            if (parsed) return parsed;
          } catch (e) {
            // Try next market prefix
          }
        }
        return null;
      }
    });

    // Tier 3: Tencent Finance US ETF Forward-Adjusted Daily K-Line via CORS-free <script> (_var)
    strategies.push({
      name: 'Tencent Script',
      run: async () => {
        for (const tCode of tencentCodes) {
          try {
            const payload = await loadScriptPayload({
              isCallback: false,
              timeoutMs: 4500,
              buildUrl: (varName) =>
                `https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?_var=${varName}&param=${tCode},day,,,15,qfq&_=${ts}`
            });
            const parsed = parseTencentKline5d(symbol, payload, tCode, '실시간 시세 (배당보정)');
            if (parsed) return parsed;
          } catch (e) {
            // Try next exchange suffix
          }
        }
        return null;
      }
    });

    // Tier 4: Sina Finance US Stock Daily K-Line via CORS-free JSONP (<script>)
    strategies.push({
      name: 'Sina JSONP',
      run: async () => {
        const payload = await loadScriptPayload({
          isCallback: true,
          timeoutMs: 5000,
          buildUrl: (cb) =>
            `https://stock.finance.sina.com.cn/usstock/api/jsonp_v2.php/${cb}/US_MinKService.getDailyK?symbol=${symbol.toLowerCase()}&___qn=3`
        });
        return parseSinaDailyK5d(symbol, payload, '실시간 일봉 시세');
      }
    });

    // Tier 5: CNBC Harmony Adjusted Daily Bars (Direct HTTPS CDN)
    strategies.push({
      name: 'CNBC Harmony',
      run: async () => {
        const fmtTs = (dt) => {
          const y = dt.getUTCFullYear();
          const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
          const d = String(dt.getUTCDate()).padStart(2, '0');
          return `${y}${m}${d}000000`;
        };
        const startStr = fmtTs(new Date(Date.now() - 420 * 86400 * 1000));
        const endStr = fmtTs(new Date(Date.now() + 3 * 86400 * 1000));
        const url = `https://ts-api.cnbc.com/harmony/app/bars/${symbol}/1D/${startStr}/${endStr}/adjusted/EST5EDT.json`;
        const resp = await fetchWithTimeout(url, 5000);
        const json = await resp.json();
        return parseCnbcBars5d(symbol, json, 'CNBC Market Data');
      }
    });

    // Tier 6: Yahoo Finance v8 Chart via CORS relays (Last resort)
    const yUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1d&range=1mo&includePrePost=false&_=${ts}`;
    strategies.push(
      {
        name: 'Yahoo via CodeTabs',
        run: async () => {
          const resp = await fetchWithTimeout(`https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(yUrl)}`, 5500);
          const json = await resp.json();
          return parseYahooChart5d(symbol, json, 'Yahoo Finance');
        }
      },
      {
        name: 'Yahoo via AllOrigins',
        run: async () => {
          const resp = await fetchWithTimeout(`https://api.allorigins.win/get?url=${encodeURIComponent(yUrl)}`, 5500);
          const outer = await resp.json();
          if (!outer || !outer.contents || (outer.status && outer.status.http_code >= 400)) return null;
          return parseYahooChart5d(symbol, JSON.parse(outer.contents), 'Yahoo Finance');
        }
      }
    );

    for (const strat of strategies) {
      try {
        const parsed = await strat.run();
        if (parsed) return parsed;
        errors.push(`${strat.name}: empty`);
      } catch (err) {
        errors.push(`${strat.name}: ${err && err.message ? err.message : 'failed'}`);
      }
    }

    throw new Error(`${symbol} 조회 실패 (${errors.join(' | ')})`);
  }

  async function fetchLiveProxy5d() {
    try {
      const [hygData, iefData] = await Promise.all([
        fetchSingleEtf5d('HYG'),
        fetchSingleEtf5d('IEF')
      ]);

      const proxy = app.state.metrics.proxy;
      proxy.hyg5dPct = hygData.pct5d;
      proxy.ief5dPct = iefData.pct5d;
      proxy.liveSync = {
        hyg: hygData,
        ief: iefData,
        source: hygData.source === iefData.source ? hygData.source : `${hygData.source} / ${iefData.source}`,
        syncedAt: new Date().toISOString()
      };

      app.renderAll();

      const fmt = (v) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`;
      app.showToast(
        `현재 HYG(${fmt(hygData.pct5d)}) · IEF(${fmt(iefData.pct5d)}) 최근 5거래일 등락률이 적용되었습니다 (${hygData.baseDate} → ${hygData.asOfDate}).`,
        'success'
      );
      return true;
    } catch (err) {
      console.warn('HYG/IEF 실시간 조회 실패 상세:', err);
      app.showToast(
        '시세 서버 연결에 실패했습니다. 인터넷 연결 또는 브라우저 추적 방지/광고 차단 확장 프로그램을 확인하거나 상단 [데이터/API]에 Worker 프록시를 설정해 주세요.',
        'error'
      );
      return false;
    }
  }

  // ===================================================================
  // 3. LIVE SOVEREIGN PARKING YIELDS FETCHER (US 3M, US 10Y, KOREA 1Y)
  // ===================================================================
  function isPlausibleYield(val) {
    return typeof val === 'number' && !isNaN(val) && isFinite(val) && val > -2 && val < 25 && val !== 0;
  }

  async function fetchEastmoneyYieldBySecid(secid, ts) {
    // 3A. Spot quote JSONP (fltt=2 returns exact float in f43 / prev close in f60)
    try {
      const spot = await loadScriptPayload({
        isCallback: true,
        timeoutMs: 4000,
        buildUrl: (cb) =>
          `https://push2.eastmoney.com/api/qt/stock/get?cb=${cb}&ut=fa5fd1943c7b386f172d6893dbfba10b&invt=2&fltt=2&fields=f43,f57,f58,f60,f86&secid=${encodeURIComponent(secid)}&_=${ts}`
      });
      const d = spot && spot.data;
      if (d) {
        const liveVal = parseFloat(d.f43);
        const prevVal = parseFloat(d.f60);
        const picked = isPlausibleYield(liveVal) ? liveVal : (isPlausibleYield(prevVal) ? prevVal : NaN);
        if (isPlausibleYield(picked)) {
          const tsSec = Number(d.f86);
          const asOfDate = tsSec > 1000000000 ? toNyDateStr(tsSec) : new Date().toISOString().slice(0, 10);
          return { yieldPct: Number(picked.toFixed(2)), asOfDate, source: 'Eastmoney Global Bonds' };
        }
      }
    } catch (e) {
      // Fallback to K-line endpoint below
    }

    // 3B. Daily K-line JSONP (fqt=0 unadjusted yield close)
    try {
      const kl = await loadScriptPayload({
        isCallback: true,
        timeoutMs: 4000,
        buildUrl: (cb) =>
          `https://push2his.eastmoney.com/api/qt/stock/kline/get?cb=${cb}&ut=fa5fd1943c7b386f172d6893dbfba10b&secid=${encodeURIComponent(secid)}&klt=101&fqt=0&lmt=5&end=20500000&fields1=f1,f2,f3&fields2=f51,f52,f53&_=${ts}`
      });
      const klines = kl && kl.data && Array.isArray(kl.data.klines) ? kl.data.klines : null;
      if (klines && klines.length > 0) {
        for (let i = klines.length - 1; i >= 0; i--) {
          const cols = String(klines[i]).split(',');
          if (cols.length < 3) continue;
          const date = cols[0].trim().slice(0, 10);
          const close = parseFloat(cols[2]);
          if (/^\d{4}-\d{2}-\d{2}$/.test(date) && isPlausibleYield(close)) {
            return { yieldPct: Number(close.toFixed(2)), asOfDate: date, source: 'Eastmoney Global Bonds' };
          }
        }
      }
    } catch (e) {
      // Ignore and return null
    }
    return null;
  }

  async function resolveEastmoneyYieldSecids(keywords, matchFn, ts) {
    const found = [];
    for (const kw of keywords) {
      try {
        const res = await loadScriptPayload({
          isCallback: true,
          timeoutMs: 4000,
          buildUrl: (cb) =>
            `https://searchapi.eastmoney.com/api/suggest/get?cb=${cb}&input=${encodeURIComponent(kw)}&type=14&token=D43BF722C8E33BDC906FB84D85E326E8&count=8&_=${ts}`
        });
        const items = res && res.QuotationCodeTable && Array.isArray(res.QuotationCodeTable.Data)
          ? res.QuotationCodeTable.Data
          : [];
        for (const item of items) {
          if (!item) continue;
          const code = String(item.Code || '');
          const name = String(item.Name || '');
          const qid = String(item.QuoteID || (item.MktNum && code ? `${item.MktNum}.${code}` : ''));
          if (qid && matchFn(code, name) && !found.includes(qid)) {
            found.push(qid);
          }
        }
        if (found.length > 0) break;
      } catch (e) {
        // Try next keyword
      }
    }
    return found;
  }

  async function fetchCnbcBondYield(cnbcSymbols, ts) {
    for (const sym of cnbcSymbols) {
      // JSONP restQuote
      try {
        const payload = await loadScriptPayload({
          isCallback: true,
          timeoutMs: 4500,
          buildUrl: (cb) =>
            `https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent(sym)}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=jsonp&callback=${cb}&_=${ts}`
        });
        const fqRoot = payload && payload.FormattedQuoteResult && payload.FormattedQuoteResult.FormattedQuote;
        const q = Array.isArray(fqRoot) ? fqRoot[0] : fqRoot;
        if (q) {
          const rawStr = String(q.last || q.previous_day_closing || '').replace(/[^0-9.-]/g, '');
          const val = parseFloat(rawStr);
          if (isPlausibleYield(val)) {
            const dateMatch = String(q.last_time || '').match(/^(\d{4}-\d{2}-\d{2})/);
            return {
              yieldPct: Number(val.toFixed(2)),
              asOfDate: dateMatch ? dateMatch[1] : new Date().toISOString().slice(0, 10),
              source: 'CNBC Bonds'
            };
          }
        }
      } catch (e) {
        // Fallback to CNBC Harmony direct fetch
      }

      try {
        const fmtTs = (dt) => {
          const y = dt.getUTCFullYear();
          const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
          const d = String(dt.getUTCDate()).padStart(2, '0');
          return `${y}${m}${d}000000`;
        };
        const startStr = fmtTs(new Date(Date.now() - 45 * 86400 * 1000));
        const endStr = fmtTs(new Date(Date.now() + 3 * 86400 * 1000));
        const url = `https://ts-api.cnbc.com/harmony/app/bars/${encodeURIComponent(sym)}/1D/${startStr}/${endStr}/unadjusted/EST5EDT.json`;
        const resp = await fetchWithTimeout(url, 4500);
        const json = await resp.json();
        const bars = json && json.barData && Array.isArray(json.barData.priceBars) ? json.barData.priceBars : [];
        for (let i = bars.length - 1; i >= 0; i--) {
          const v = parseFloat(bars[i] && bars[i].close);
          if (isPlausibleYield(v)) {
            const tt = String(bars[i].tradeTime || '');
            const cm = tt.match(/^(\d{4})(\d{2})(\d{2})/);
            return {
              yieldPct: Number(v.toFixed(2)),
              asOfDate: cm ? `${cm[1]}-${cm[2]}-${cm[3]}` : new Date().toISOString().slice(0, 10),
              source: 'CNBC Bonds'
            };
          }
        }
      } catch (e) {
        // Try next symbol
      }
    }
    return null;
  }

  function extractNaverBondFromTree(node, matcher) {
    if (!node || typeof node !== 'object') return null;
    if (Array.isArray(node)) {
      for (const item of node) {
        const hit = extractNaverBondFromTree(item, matcher);
        if (hit) return hit;
      }
      return null;
    }

    const code = String(node.reutersCode || node.symbolCode || node.itemCode || '');
    const name = String(node.name || node.stockName || node.koreanName || '');
    if ((code || name) && matcher(code, name)) {
      const rawPrice = String(node.closePrice || node.price || node.tradePrice || node.nowVal || '').replace(/,/g, '');
      const val = parseFloat(rawPrice);
      if (isPlausibleYield(val)) {
        const dtMatch = String(node.localTradedAt || node.tradedAt || '').match(/^(\d{4}-\d{2}-\d{2})/);
        return {
          yieldPct: Number(val.toFixed(2)),
          asOfDate: dtMatch ? dtMatch[1] : new Date().toISOString().slice(0, 10),
          source: 'Naver 채권지표'
        };
      }
    }

    for (const key of Object.keys(node)) {
      const val = node[key];
      if (val && typeof val === 'object') {
        const hit = extractNaverBondFromTree(val, matcher);
        if (hit) return hit;
      }
    }
    return null;
  }

  async function fetchNaverBondBoardOnce(ts) {
    const configuredProxy = (app.state.apiConfig && app.state.apiConfig.proxyUrl || '').trim();
    const naverUrl = 'https://api.stock.naver.com/marketindex/bond';
    const attempts = [];

    if (configuredProxy) {
      const base = configuredProxy.replace(/\/$/, '');
      attempts.push(async () => {
        const r = await fetchWithTimeout(`${base}?market=naver_bond&_=${ts}`, 4500);
        return r.json();
      });
    }
    attempts.push(
      async () => {
        const r = await fetchWithTimeout(`https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(naverUrl)}`, 5000);
        return r.json();
      },
      async () => {
        const r = await fetchWithTimeout(`https://api.allorigins.win/get?url=${encodeURIComponent(naverUrl)}`, 5000);
        const outer = await r.json();
        return outer && outer.contents ? JSON.parse(outer.contents) : null;
      }
    );

    for (const fn of attempts) {
      try {
        const data = await fn();
        if (data && typeof data === 'object') return data;
      } catch (e) {
        // Continue
      }
    }
    return null;
  }

  async function fetchFredSingleLatestYield(seriesId, ts) {
    const apiKey = (app.state.apiConfig && app.state.apiConfig.fredApiKey || '').trim();
    const proxyUrl = (app.state.apiConfig && app.state.apiConfig.proxyUrl || '').trim();
    if (!apiKey || !proxyUrl) return null;

    try {
      const base = proxyUrl.replace(/\/$/, '');
      const resp = await fetchWithTimeout(
        `${base}?series_id=${encodeURIComponent(seriesId)}&api_key=${encodeURIComponent(apiKey)}&limit=10&_=${ts}`,
        4500
      );
      const json = await resp.json();
      if (json && Array.isArray(json.observations)) {
        for (const o of json.observations) {
          const v = parseFloat(o.value);
          if (o.value !== '.' && isPlausibleYield(v)) {
            return { yieldPct: Number(v.toFixed(2)), asOfDate: o.date, source: 'FRED 공식 금리' };
          }
        }
      }
    } catch (e) {
      // Ignore
    }
    return null;
  }

  async function fetchYahooYieldFallback(yahooSymbol, scaleTenxIfOver20, ts) {
    const proxyUrl = (app.state.apiConfig && app.state.apiConfig.proxyUrl || '').trim();
    const yUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=1d&range=1mo&_=${ts}`;
    const urls = [];
    if (proxyUrl) {
      urls.push(`${proxyUrl.replace(/\/$/, '')}?symbol=${encodeURIComponent(yahooSymbol)}&_=${ts}`);
    }
    urls.push(`https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(yUrl)}`);

    for (const u of urls) {
      try {
        const resp = await fetchWithTimeout(u, 5000);
        const json = await resp.json();
        const res = json && json.chart && Array.isArray(json.chart.result) && json.chart.result[0];
        if (!res) continue;
        let raw = Number(res.meta && res.meta.regularMarketPrice);
        if (isNaN(raw) || raw <= 0) {
          const closes = res.indicators && res.indicators.quote && res.indicators.quote[0] && res.indicators.quote[0].close || [];
          for (let i = closes.length - 1; i >= 0; i--) {
            if (typeof closes[i] === 'number' && closes[i] > 0) { raw = closes[i]; break; }
          }
        }
        if (scaleTenxIfOver20 && raw > 20) raw = raw / 10;
        if (isPlausibleYield(raw)) {
          const mktTime = Number(res.meta && res.meta.regularMarketTime);
          return {
            yieldPct: Number(raw.toFixed(2)),
            asOfDate: mktTime > 0 ? toNyDateStr(mktTime) : new Date().toISOString().slice(0, 10),
            source: 'Yahoo Finance'
          };
        }
      } catch (e) {
        // Continue
      }
    }
    return null;
  }

  async function fetchSingleSovereignYield(kind, getNaverBoardPromise, ts) {
    const specs = {
      us3m: {
        fredId: 'DGS3MO',
        eastmoneySecids: ['171.US3M', '100.US3M'],
        suggestKeywords: ['US3M', '美国3月期国债'],
        suggestMatch: (code, name) => /^US3M$/i.test(code) || /美国3[个]?月.*国债/.test(name),
        cnbcSymbols: ['US3M'],
        yahooSymbol: '^IRX',
        yahooScale10: false,
        naverMatch: (code, name) => /^US3MT=RR$/i.test(code) || /미국.*국채.*3개월/.test(name)
      },
      us10y: {
        fredId: 'DGS10',
        eastmoneySecids: ['171.US10Y', '100.US10Y'],
        suggestKeywords: ['US10Y', '美国10年期国债'],
        suggestMatch: (code, name) => /^US10Y$/i.test(code) || /美国10年.*国债/.test(name),
        cnbcSymbols: ['US10Y'],
        yahooSymbol: '^TNX',
        yahooScale10: true,
        naverMatch: (code, name) => /^US10YT=RR$/i.test(code) || /미국.*국채.*10년/.test(name)
      },
      kr1y: {
        fredId: null,
        eastmoneySecids: ['171.KR12M', '100.KR12M', '225.KR12M', '171.KR1Y', '100.KR1Y'],
        suggestKeywords: ['KR12M', '韩国1年期国债'],
        suggestMatch: (code, name) => /^KR(12M|0?1Y)$/i.test(code) || /韩国1年.*国债/.test(name),
        cnbcSymbols: ['KR1Y-KR', 'KR01Y-KR', 'KR01Y', 'KR1Y'],
        yahooSymbol: null,
        yahooScale10: false,
        naverMatch: (code, name) => /^(KR1YT=RR|IRTB_KRW_1Y|KOR_TB1Y)$/i.test(code) || /국고채\s*1년/.test(name)
      }
    };

    const spec = specs[kind];
    if (!spec) throw new Error(`Unknown yield type: ${kind}`);

    // Tier 1: Official FRED via User Cloudflare Worker (if both key & proxy configured)
    if (spec.fredId) {
      const fredHit = await fetchFredSingleLatestYield(spec.fredId, ts);
      if (fredHit) return fredHit;
    }

    // Tier 2: Eastmoney Global Bonds CORS-free JSONP (Direct secids -> Dynamic Suggest QuoteID)
    for (const secid of spec.eastmoneySecids) {
      const hit = await fetchEastmoneyYieldBySecid(secid, ts);
      if (hit) return hit;
    }
    const resolvedSecids = await resolveEastmoneyYieldSecids(spec.suggestKeywords, spec.suggestMatch, ts);
    for (const secid of resolvedSecids) {
      if (spec.eastmoneySecids.includes(secid)) continue;
      const hit = await fetchEastmoneyYieldBySecid(secid, ts);
      if (hit) return hit;
    }

    // Tier 3: CNBC Real-Time Bond Quote JSONP / Harmony Bars
    const cnbcHit = await fetchCnbcBondYield(spec.cnbcSymbols, ts);
    if (cnbcHit) return cnbcHit;

    // Tier 4: Naver Bond MarketIndex Board (shared single request across yields if fallback reached)
    const naverBoard = await getNaverBoardPromise();
    if (naverBoard) {
      const naverHit = extractNaverBondFromTree(naverBoard, spec.naverMatch);
      if (naverHit) return naverHit;
    }

    // Tier 5: Yahoo Treasury Yield Index fallback (US3M ^IRX, US10Y ^TNX)
    if (spec.yahooSymbol) {
      const yHit = await fetchYahooYieldFallback(spec.yahooSymbol, spec.yahooScale10, ts);
      if (yHit) return yHit;
    }

    throw new Error(`${kind} 금리 조회 실패`);
  }

  async function fetchLiveParkingYields() {
    const ts = Date.now();
    let naverPromise = null;
    const getNaverBoard = () => {
      if (!naverPromise) naverPromise = fetchNaverBondBoardOnce(ts);
      return naverPromise;
    };

    const [rUs3m, rUs10y, rKr1y] = await Promise.allSettled([
      fetchSingleSovereignYield('us3m', getNaverBoard, ts),
      fetchSingleSovereignYield('us10y', getNaverBoard, ts),
      fetchSingleSovereignYield('kr1y', getNaverBoard, ts)
    ]);

    const yieldsObj = app.state.metrics.yields;
    const updatedLabels = [];
    const failedLabels = [];
    let latestDate = '';

    const applyIfFulfilled = (res, key, korLabel) => {
      if (res.status === 'fulfilled' && res.value) {
        yieldsObj[key] = res.value.yieldPct;
        updatedLabels.push(`${korLabel} ${res.value.yieldPct.toFixed(2)}%`);
        if (res.value.asOfDate && res.value.asOfDate > latestDate) {
          latestDate = res.value.asOfDate;
        }
      } else {
        failedLabels.push(korLabel);
      }
    };

    applyIfFulfilled(rUs3m, 'us3m', '미국 3M');
    applyIfFulfilled(rUs10y, 'us10y', '미국 10Y');
    applyIfFulfilled(rKr1y, 'kr1y', '한국 1Y');

    if (updatedLabels.length > 0) {
      yieldsObj.liveSync = {
        asOfDate: latestDate || new Date().toISOString().slice(0, 10),
        updatedCount: updatedLabels.length,
        syncedAt: new Date().toISOString()
      };
      app.renderAll();

      if (failedLabels.length === 0) {
        app.showToast(`현재 파킹·국채 금리 적용 완료: ${updatedLabels.join(' · ')}`, 'success');
      } else {
        app.showToast(
          `일부 금리 반영 완료(${updatedLabels.join(' · ')}). 미수신 항목(${failedLabels.join(', ')})은 직접 입력값을 유지합니다.`,
          'warn'
        );
      }
      return true;
    }

    app.showToast(
      '국채 금리 시세 서버 연결에 실패했습니다. 인터넷 연결 또는 브라우저 추적 방지 설정을 확인하거나 직접 수치를 입력해 주세요.',
      'error'
    );
    return false;
  }

  // ===================================================================
  // 4. LIVE CBOE VIX & VIX FUTURES TERM STRUCTURE DETECTOR
  //    (VX1 vs VX2 / VIX vs VIX3M / VIXY vs VIXM MULTI-TIER AUTO-SYNC)
  // ===================================================================
  function isPlausibleVix(val) {
    return typeof val === 'number' && !isNaN(val) && isFinite(val) && val >= 7 && val <= 130;
  }

  function extractYahooSeriesAndLatest(payload) {
    const res = payload && payload.chart && Array.isArray(payload.chart.result) && payload.chart.result[0];
    if (!res) return null;
    const timestamps = Array.isArray(res.timestamp) ? res.timestamp : [];
    const closes = (res.indicators && res.indicators.quote && res.indicators.quote[0] && res.indicators.quote[0].close) || [];
    const byDate = new Map();
    for (let i = 0; i < timestamps.length; i++) {
      const c = closes[i];
      if (isPlausibleVix(c)) {
        byDate.set(toNyDateStr(timestamps[i]), Number(c.toFixed(2)));
      }
    }
    const entries = Array.from(byDate.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    const meta = res.meta || {};
    let latest = Number(meta.regularMarketPrice);
    let asOfDate = Number(meta.regularMarketTime) > 0 ? toNyDateStr(Number(meta.regularMarketTime)) : '';
    if (!isPlausibleVix(latest) && entries.length > 0) {
      latest = entries[entries.length - 1][1];
      asOfDate = entries[entries.length - 1][0];
    } else if (isPlausibleVix(latest) && entries.length > 0) {
      if (asOfDate && entries[entries.length - 1][0] === asOfDate) {
        entries[entries.length - 1][1] = Number(latest.toFixed(2));
      } else if (asOfDate && asOfDate > entries[entries.length - 1][0]) {
        entries.push([asOfDate, Number(latest.toFixed(2))]);
      }
    }
    if (!isPlausibleVix(latest)) return null;
    return {
      latest: Number(latest.toFixed(2)),
      asOfDate: asOfDate || new Date().toISOString().slice(0, 10),
      series20d: entries.slice(-20).map((e) => e[1])
    };
  }

  async function tryFetchVixTermViaWorker(ts) {
    const proxyUrl = (app.state.apiConfig && app.state.apiConfig.proxyUrl || '').trim();
    if (!proxyUrl) return null;
    const base = proxyUrl.replace(/\/$/, '');
    const [rVix, rVix3m] = await Promise.all([
      fetchWithTimeout(`${base}?symbol=${encodeURIComponent('^VIX')}&_=${ts}`, 5000).then((r) => r.json()),
      fetchWithTimeout(`${base}?symbol=${encodeURIComponent('^VIX3M')}&_=${ts}`, 5000).then((r) => r.json())
    ]);
    const pVix = extractYahooSeriesAndLatest(rVix);
    const pVix3m = extractYahooSeriesAndLatest(rVix3m);
    if (!pVix || !pVix3m) return null;

    const vixTerm = pVix3m.latest >= pVix.latest ? 'CONTANGO' : 'BACKWARDATION';
    const ratio = pVix.latest / pVix3m.latest;
    return {
      vix: pVix.latest,
      vixTerm,
      series20d: pVix.series20d.length >= 10 ? pVix.series20d : null,
      asOfDate: pVix.asOfDate,
      basis: `VIX ${pVix.latest.toFixed(2)} / VIX3M ${pVix3m.latest.toFixed(2)} (${ratio.toFixed(2)}x)`,
      source: 'Cloudflare Worker'
    };
  }

  async function tryFetchVixTermViaCnbcJsonp(ts) {
    const payload = await loadScriptPayload({
      isCallback: true,
      timeoutMs: 5000,
      buildUrl: (cb) =>
        `https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${encodeURIComponent('.VIX|.VIX3M|@VX.1|@VX.2')}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=jsonp&callback=${cb}&_=${ts}`
    });

    const fqRoot = payload && payload.FormattedQuoteResult && payload.FormattedQuoteResult.FormattedQuote;
    const list = Array.isArray(fqRoot) ? fqRoot : (fqRoot ? [fqRoot] : []);
    if (list.length === 0) return null;

    const bySym = {};
    let asOfDate = '';
    for (const q of list) {
      if (!q || !q.symbol) continue;
      const val = parseFloat(String(q.last || q.previous_day_closing || '').replace(/[^0-9.-]/g, ''));
      if (isPlausibleVix(val)) {
        bySym[String(q.symbol).toUpperCase()] = Number(val.toFixed(2));
        const dm = String(q.last_time || '').match(/^(\d{4}-\d{2}-\d{2})/);
        if (dm && dm[1] > asOfDate) asOfDate = dm[1];
      }
    }

    const vix = bySym['.VIX'];
    const vix3m = bySym['.VIX3M'];
    const vx1 = bySym['@VX.1'];
    const vx2 = bySym['@VX.2'];

    let vixTerm = null;
    let basis = '';

    if (isPlausibleVix(vx1) && isPlausibleVix(vx2)) {
      vixTerm = vx2 >= vx1 ? 'CONTANGO' : 'BACKWARDATION';
      const slopePct = ((vx2 - vx1) / vx1) * 100;
      basis = `VX1 ${vx1.toFixed(2)} → VX2 ${vx2.toFixed(2)} (${slopePct >= 0 ? '+' : ''}${slopePct.toFixed(1)}%)`;
    } else if (isPlausibleVix(vix) && isPlausibleVix(vix3m)) {
      vixTerm = vix3m >= vix ? 'CONTANGO' : 'BACKWARDATION';
      basis = `VIX ${vix.toFixed(2)} / VIX3M ${vix3m.toFixed(2)} (${(vix / vix3m).toFixed(2)}x)`;
    } else if (isPlausibleVix(vix) && isPlausibleVix(vx1)) {
      vixTerm = vx1 >= vix ? 'CONTANGO' : 'BACKWARDATION';
      basis = `현물 VIX ${vix.toFixed(2)} → VX1 ${vx1.toFixed(2)}`;
    }

    if (!vixTerm) return null;

    return {
      vix: isPlausibleVix(vix) ? vix : (isPlausibleVix(vx1) ? vx1 : null),
      vixTerm,
      series20d: null,
      asOfDate: asOfDate || new Date().toISOString().slice(0, 10),
      basis,
      source: 'CNBC Cboe Feed'
    };
  }

  async function tryFetchVixTermViaCboeOrRelay(ts) {
    // 1) Official Cboe CloudFront JSON (_VIX.json & _VIX3M.json)
    try {
      const [r1, r3] = await Promise.all([
        fetchWithTimeout(`https://cdn.cboe.com/api/global/delayed_quotes/quotes/_VIX.json?_=${ts}`, 4500).then((r) => r.json()),
        fetchWithTimeout(`https://cdn.cboe.com/api/global/delayed_quotes/quotes/_VIX3M.json?_=${ts}`, 4500).then((r) => r.json())
      ]);
      const v1 = Number(r1 && r1.data && (r1.data.current_price || r1.data.prev_close));
      const v3 = Number(r3 && r3.data && (r3.data.current_price || r3.data.prev_close));
      if (isPlausibleVix(v1) && isPlausibleVix(v3)) {
        const dm = String(r1.timestamp || '').match(/^(\d{4}-\d{2}-\d{2})/);
        return {
          vix: Number(v1.toFixed(2)),
          vixTerm: v3 >= v1 ? 'CONTANGO' : 'BACKWARDATION',
          series20d: null,
          asOfDate: dm ? dm[1] : new Date().toISOString().slice(0, 10),
          basis: `Cboe VIX ${v1.toFixed(2)} / VIX3M ${v3.toFixed(2)} (${(v1 / v3).toFixed(2)}x)`,
          source: 'Cboe Official CDN'
        };
      }
    } catch (e) {
      // Fallback to Yahoo ^VIX / ^VIX3M via CodeTabs
    }

    const yVixUrl = `https://query1.finance.yahoo.com/v8/finance/chart/%5EVIX?interval=1d&range=1mo&_=${ts}`;
    const yVix3mUrl = `https://query1.finance.yahoo.com/v8/finance/chart/%5EVIX3M?interval=1d&range=1mo&_=${ts}`;
    const [jVix, jVix3m] = await Promise.all([
      fetchWithTimeout(`https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(yVixUrl)}`, 5500).then((r) => r.json()),
      fetchWithTimeout(`https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(yVix3mUrl)}`, 5500).then((r) => r.json())
    ]);
    const pVix = extractYahooSeriesAndLatest(jVix);
    const pVix3m = extractYahooSeriesAndLatest(jVix3m);
    if (!pVix || !pVix3m) return null;

    return {
      vix: pVix.latest,
      vixTerm: pVix3m.latest >= pVix.latest ? 'CONTANGO' : 'BACKWARDATION',
      series20d: pVix.series20d.length >= 10 ? pVix.series20d : null,
      asOfDate: pVix.asOfDate,
      basis: `VIX ${pVix.latest.toFixed(2)} / VIX3M ${pVix3m.latest.toFixed(2)} (${(pVix.latest / pVix3m.latest).toFixed(2)}x)`,
      source: 'Yahoo Cboe Index'
    };
  }

  // CORS-free <script> JSONP fallback using US-listed VIX Short-Term (VIXY, M1-M2) vs Mid-Term (VIXM, M4-M7) Futures ETFs
  async function fetchEtfCloseMapJsonp(symbol, ts) {
    const emSecids = ['107.' + symbol, '105.' + symbol, '106.' + symbol];
    for (const secid of emSecids) {
      try {
        const payload = await loadScriptPayload({
          isCallback: true,
          timeoutMs: 4500,
          buildUrl: (cb) =>
            `https://push2his.eastmoney.com/api/qt/stock/kline/get?cb=${cb}&ut=fa5fd1943c7b386f172d6893dbfba10b&secid=${secid}&klt=101&fqt=1&lmt=20&end=20500000&fields1=f1,f2,f3&fields2=f51,f52,f53&_=${ts}`
        });
        const klines = payload && payload.data && Array.isArray(payload.data.klines) ? payload.data.klines : null;
        if (klines && klines.length >= 10) {
          const map = new Map();
          for (const line of klines) {
            const cols = String(line).split(',');
            const d = cols[0] && cols[0].trim().slice(0, 10);
            const c = parseFloat(cols[2]);
            if (/^\d{4}-\d{2}-\d{2}$/.test(d) && c > 0) map.set(d, c);
          }
          if (map.size >= 10) return map;
        }
      } catch (e) {
        // Continue
      }
    }

    const txCodes = [`us${symbol}.AM`, `us${symbol}.OQ`, `us${symbol}.N`, `us${symbol}`];
    for (const tCode of txCodes) {
      try {
        const payload = await loadScriptPayload({
          isCallback: false,
          timeoutMs: 4500,
          buildUrl: (varName) =>
            `https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?_var=${varName}&param=${tCode},day,,,20,qfq&_=${ts}`
        });
        const symObj = payload && payload.code === 0 && payload.data && (payload.data[tCode] || Object.values(payload.data)[0]);
        const rows = symObj && (Array.isArray(symObj.qfqday) && symObj.qfqday.length >= 10 ? symObj.qfqday : symObj.day);
        if (Array.isArray(rows) && rows.length >= 10) {
          const map = new Map();
          for (const r of rows) {
            const d = String(r[0] || '').trim().slice(0, 10);
            const c = parseFloat(r[2]);
            if (/^\d{4}-\d{2}-\d{2}$/.test(d) && c > 0) map.set(d, c);
          }
          if (map.size >= 10) return map;
        }
      } catch (e) {
        // Continue
      }
    }
    return null;
  }

  async function tryFetchSpotVixViaSinaJsonp() {
    for (const sym of ['.vix', 'vix']) {
      try {
        const arr = await loadScriptPayload({
          isCallback: true,
          timeoutMs: 4000,
          buildUrl: (cb) =>
            `https://stock.finance.sina.com.cn/usstock/api/jsonp_v2.php/${cb}/US_MinKService.getDailyK?symbol=${encodeURIComponent(sym)}&___qn=3`
        });
        if (!Array.isArray(arr) || arr.length < 20) continue;
        const recent = arr.slice(-20);
        const vals = [];
        let lastDate = '';
        let allValid = true;
        for (const item of recent) {
          const c = parseFloat(item && item.c);
          const d = String(item && item.d || '').trim().slice(0, 10);
          if (!isPlausibleVix(c)) { allValid = false; break; }
          vals.push(Number(c.toFixed(2)));
          if (/^\d{4}-\d{2}-\d{2}$/.test(d)) lastDate = d;
        }
        if (allValid && vals.length >= 15) {
          return { vix: vals[vals.length - 1], series20d: vals, asOfDate: lastDate };
        }
      } catch (e) {
        // Continue
      }
    }
    return null;
  }

  async function tryFetchVixTermViaFuturesEtfsJsonp(ts) {
    const [vixyMap, vixmMap, sinaSpot] = await Promise.all([
      fetchEtfCloseMapJsonp('VIXY', ts),
      fetchEtfCloseMapJsonp('VIXM', ts),
      tryFetchSpotVixViaSinaJsonp()
    ]);

    if (!vixyMap || !vixmMap) return null;

    const commonDates = Array.from(vixyMap.keys())
      .filter((d) => vixmMap.has(d))
      .sort((a, b) => a.localeCompare(b));
    if (commonDates.length < 8) return null;

    const ratios = commonDates.map((d) => vixyMap.get(d) / vixmMap.get(d));
    const meanRatio = ratios.reduce((acc, v) => acc + v, 0) / ratios.length;
    const lastRatio = ratios[ratios.length - 1];
    const relSurgePct = ((lastRatio / meanRatio) - 1) * 100;

    const lastDate = commonDates[commonDates.length - 1];
    const idx5 = Math.max(0, commonDates.length - 6);
    const d5 = commonDates[idx5];
    const vixy5d = ((vixyMap.get(lastDate) - vixyMap.get(d5)) / vixyMap.get(d5)) * 100;
    const vixm5d = ((vixmMap.get(lastDate) - vixmMap.get(d5)) / vixmMap.get(d5)) * 100;
    const diff5d = vixy5d - vixm5d;

    const spotVix = sinaSpot ? sinaSpot.vix : null;
    const isBackward =
      relSurgePct >= 6.5 ||
      diff5d >= 8.0 ||
      (spotVix !== null && spotVix >= 25 && (relSurgePct >= 2.5 || diff5d >= 3.0));

    return {
      vix: spotVix,
      vixTerm: isBackward ? 'BACKWARDATION' : 'CONTANGO',
      series20d: sinaSpot ? sinaSpot.series20d : null,
      asOfDate: (sinaSpot && sinaSpot.asOfDate) || lastDate,
      basis: `단기/중기 VIX선물(VIXY/VIXM) 상대비율 ${relSurgePct >= 0 ? '+' : ''}${relSurgePct.toFixed(1)}% (5D ${diff5d >= 0 ? '+' : ''}${diff5d.toFixed(1)}%p)`,
      source: 'VIX 선물 ETF 기간구조'
    };
  }

  async function fetchLiveVixTermStructure() {
    const ts = Date.now();
    const tiers = [
      () => tryFetchVixTermViaWorker(ts),
      () => tryFetchVixTermViaCnbcJsonp(ts),
      () => tryFetchVixTermViaCboeOrRelay(ts),
      () => tryFetchVixTermViaFuturesEtfsJsonp(ts)
    ];

    for (const runTier of tiers) {
      try {
        const res = await runTier();
        if (res && res.vixTerm) {
          const m = app.state.metrics;
          m.vixTerm = res.vixTerm;
          if (isPlausibleVix(res.vix)) {
            m.vix = res.vix;
            if (Array.isArray(res.series20d) && res.series20d.length >= 10) {
              m.series20d.vix = res.series20d;
            } else if (Array.isArray(m.series20d.vix) && m.series20d.vix.length > 0) {
              m.series20d.vix[m.series20d.vix.length - 1] = res.vix;
            }
          }
          m.vixLiveSync = {
            vixTerm: res.vixTerm,
            basis: res.basis,
            asOfDate: res.asOfDate,
            source: res.source,
            syncedAt: new Date().toISOString()
          };

          app.renderAll();

          const korTerm = res.vixTerm === 'BACKWARDATION' ? '선물 백워데이션 (단기 공포 역전)' : '선물 콘탱고 (정상 우상향)';
          const vixNote = isPlausibleVix(res.vix) ? ` · VIX ${res.vix.toFixed(2)}` : '';
          app.showToast(`현재 시장 기간구조 반영 완료: ${korTerm}${vixNote} [${res.basis}]`, 'success');
          return true;
        }
      } catch (e) {
        // Proceed to next fallback tier
      }
    }

    app.showToast(
      'VIX 선물 기간구조 조회에 실패했습니다. 인터넷 연결을 확인하거나 우측 버튼(⇄)으로 수동 전환해 주세요.',
      'error'
    );
    return false;
  }

  app.parseFredCsvText = parseFredCsvText;
  app.applyParsedSeries = applyParsedSeries;
  app.handleCsvFiles = handleCsvFiles;
  app.fetchFromFredViaProxy = fetchFromFredViaProxy;
  app.parseEastmoneyKline5d = parseEastmoneyKline5d;
  app.parseTencentKline5d = parseTencentKline5d;
  app.parseSinaDailyK5d = parseSinaDailyK5d;
  app.parseCnbcBars5d = parseCnbcBars5d;
  app.parseYahooChart5d = parseYahooChart5d;
  app.fetchLiveProxy5d = fetchLiveProxy5d;
  app.fetchLiveParkingYields = fetchLiveParkingYields;
  app.fetchLiveVixTermStructure = fetchLiveVixTermStructure;
})(window.CRGatekeeper = window.CRGatekeeper || {});
