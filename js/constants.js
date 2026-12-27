(function (app) {
  'use strict';

  app.STORAGE_KEY = 'cr_gatekeeper_state_v26';

  // Initial Verified Dec 2026 Baseline (from cross-checked report)
  app.INITIAL_BASELINE = {
    asOfDate: '2026-12-18',
    sourceLabel: '초기 검증 스냅샷',
    presetName: '2026.12 양극화 선별',
    hyOas: 365,          // 2026-12-18: 365 bps (prev 12-17: 371 bps)
    prevHyOas: 371,
    low20dOas: 352,      // 20D low 352 -> 20D RoC +13 bps
    roc20d: 13,
    chg5d: -6,           // 5-day change in bps
    cccOas: 1349,        // CCC 1,349 bps
    bbOas: 217,          // BB 217 bps -> Spread 1,132 bps
    bifurcation: 1132,
    vix: 17.72,
    vixTerm: 'CONTANGO', // CONTANGO | BACKWARDATION
    vixLiveSync: null,
    krCds: 22.57,
    yields: {
      us3m: 4.42,
      us10y: 4.98,
      kr1y: 3.65,
      liveSync: null
    },
    proxy: {
      hyg5dPct: 0.20,
      ief5dPct: 0.10,
      liveSync: null
    },
    // 20-trading-day realistic series ending at current values
    series20d: {
      hyOas: [360, 358, 355, 354, 352, 353, 356, 359, 362, 365, 368, 371, 373, 370, 371, 369, 372, 370, 371, 365],
      bifur: [1085, 1090, 1094, 1098, 1102, 1108, 1115, 1120, 1118, 1124, 1130, 1138, 1142, 1136, 1135, 1133, 1137, 1134, 1132, 1132],
      vix:   [15.8, 15.5, 15.2, 14.9, 15.1, 15.6, 16.2, 16.8, 18.4, 21.2, 25.4, 23.1, 20.8, 19.5, 18.9, 18.2, 17.9, 17.5, 17.39, 17.72],
      krCds: [21.8, 21.9, 21.7, 21.6, 21.8, 22.0, 22.1, 22.3, 22.6, 23.1, 23.5, 23.2, 22.9, 22.8, 22.7, 22.6, 22.5, 22.6, 22.55, 22.57]
    }
  };

  app.SCENARIO_PRESETS = {
    current2026: {
      label: '2026.12 양극화 선별',
      asOfDate: '2026-12-18',
      sourceLabel: '초기 검증 스냅샷',
      hyOas: 365, prevHyOas: 371, roc20d: 13, chg5d: -6,
      cccOas: 1349, bbOas: 217, bifurcation: 1132,
      vix: 17.72, vixTerm: 'CONTANGO', krCds: 22.57,
      hyg5dPct: 0.20, ief5dPct: 0.10,
      hySeries: [360, 358, 355, 354, 352, 353, 356, 359, 362, 365, 368, 371, 373, 370, 371, 369, 372, 370, 371, 365]
    },
    aug2024: {
      label: '2024.08 엔캐리 발작 (녹색 눌림목)',
      asOfDate: '2024-08-05 (시뮬레이션)',
      sourceLabel: '시나리오 시뮬레이션',
      hyOas: 392, prevHyOas: 378, roc20d: 62, chg5d: 48,
      cccOas: 1020, bbOas: 235, bifurcation: 785,
      vix: 38.57, vixTerm: 'BACKWARDATION', krCds: 33.5,
      hyg5dPct: -0.95, ief5dPct: 1.85,
      hySeries: [330, 331, 330, 332, 334, 333, 335, 336, 338, 340, 341, 343, 344, 342, 344, 348, 355, 368, 378, 392]
    },
    crunchStart: {
      label: '신용경색 초입 (+95bps 급등·적색 잠금)',
      asOfDate: '스트레스 시나리오',
      sourceLabel: '시나리오 시뮬레이션',
      hyOas: 485, prevHyOas: 468, roc20d: 95, chg5d: 45,
      cccOas: 1460, bbOas: 315, bifurcation: 1145,
      vix: 28.40, vixTerm: 'BACKWARDATION', krCds: 46.5,
      hyg5dPct: -2.40, ief5dPct: 0.60,
      hySeries: [390, 392, 391, 394, 396, 398, 402, 405, 410, 415, 420, 425, 430, 436, 440, 448, 456, 462, 468, 485]
    },
    mar2020Peakout: {
      label: '2020.03 팬데믹 피크아웃 (청색 역발상)',
      asOfDate: '2020-03-27 (시뮬레이션)',
      sourceLabel: '시나리오 시뮬레이션',
      hyOas: 960, prevHyOas: 995, roc20d: 155, chg5d: -45,
      cccOas: 1890, bbOas: 670, bifurcation: 1220,
      vix: 53.50, vixTerm: 'BACKWARDATION', krCds: 54.0,
      hyg5dPct: 3.10, ief5dPct: 0.40,
      hySeries: [500, 535, 580, 620, 660, 710, 755, 810, 860, 910, 955, 1005, 1045, 1087, 1050, 1020, 1005, 998, 995, 960]
    },
    complacent260: {
      label: '과열 안주장 (260bps·고점 추격 억제)',
      asOfDate: '과열장 시나리오',
      sourceLabel: '시나리오 시뮬레이션',
      hyOas: 260, prevHyOas: 262, roc20d: 4, chg5d: -3,
      cccOas: 790, bbOas: 155, bifurcation: 635,
      vix: 12.40, vixTerm: 'CONTANGO', krCds: 18.2,
      hyg5dPct: 0.35, ief5dPct: -0.15,
      hySeries: [276, 274, 273, 271, 270, 268, 267, 265, 266, 264, 263, 262, 261, 259, 258, 256, 258, 261, 262, 260]
    }
  };

  app.DEFAULT_WATCHLIST = [
    {
      id: 'wl-1',
      ticker: '대형 순현금 우량주 (예: MSFT)',
      debtMemo: '순현금 구조 · 잉여현금흐름으로 설비투자 자체 조달, 2년 내 차환 부담 무관',
      targetRegime: '🟢 녹색 눌림목',
      refiRisk: 'LOW'
    },
    {
      id: 'wl-2',
      ticker: '고레버리지 한계 소형주 (예시)',
      debtMemo: '2027년 만기 회사채 대규모 도래 · CCC 차환금리 +10%p 상승 시 이자보상배율 1 미만',
      targetRegime: '⛔ 관망/제외',
      refiRisk: 'HIGH'
    },
    {
      id: 'wl-3',
      ticker: '지수 대표 ETF (SPY / QQQ)',
      debtMemo: '단기 T-Bill(4.42%)에 시드 파킹 유지 후 VIX 발작 또는 800bps+ 피크아웃 대기',
      targetRegime: '🔵 청색 역발상만',
      refiRisk: 'LOW'
    }
  ];

  app.FRED_TARGETS = [
    { id: 'BAMLH0A0HYM2', type: 'HY_OAS' },
    { id: 'BAMLH0A3HYC', type: 'CCC_OAS' },
    { id: 'BAMLH0A1HYBB', type: 'BB_OAS' },
    { id: 'VIXCLS', type: 'VIX' }
  ];
})(window.CRGatekeeper = window.CRGatekeeper || {});
