(function (app) {
  'use strict';

  function cloneData(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  // Application State
  const state = {
    theme: 'dark',
    metrics: cloneData(app.INITIAL_BASELINE),
    checklist: [false, false, false, false],
    watchlist: cloneData(app.DEFAULT_WATCHLIST),
    apiConfig: {
      fredApiKey: '',
      proxyUrl: ''
    }
  };

  // Load saved state from localStorage
  function loadState() {
    try {
      const raw = localStorage.getItem(app.STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed.theme) state.theme = parsed.theme;
      if (parsed.metrics) {
        state.metrics = Object.assign({}, cloneData(app.INITIAL_BASELINE), parsed.metrics);
        state.metrics.yields = Object.assign({}, app.INITIAL_BASELINE.yields, parsed.metrics.yields || {});
        state.metrics.proxy = Object.assign({}, app.INITIAL_BASELINE.proxy, parsed.metrics.proxy || {});
        state.metrics.series20d = Object.assign({}, cloneData(app.INITIAL_BASELINE.series20d), parsed.metrics.series20d || {});
      }
      if (Array.isArray(parsed.checklist) && parsed.checklist.length === 4) {
        state.checklist = parsed.checklist.map(Boolean);
      }
      if (Array.isArray(parsed.watchlist)) {
        state.watchlist = parsed.watchlist;
      }
      if (parsed.apiConfig) {
        state.apiConfig = Object.assign({ fredApiKey: '', proxyUrl: '' }, parsed.apiConfig);
      }
    } catch (err) {
      console.warn('저장된 로컬 상태 복원 중 오류 발생:', err);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(app.STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.warn('로컬 저장 실패:', err);
    }
  }

  // Non-blocking Toast Message
  function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const el = document.createElement('div');
    const colorMap = {
      info: 'border-blue-500 bg-slate-900/95 text-slate-100',
      success: 'border-emerald-500 bg-slate-900/95 text-emerald-200',
      warn: 'border-amber-500 bg-slate-900/95 text-amber-200',
      error: 'border-rose-500 bg-slate-900/95 text-rose-200'
    };
    el.className = `pointer-events-auto border-l-4 px-4 py-3 rounded-lg shadow-xl text-xs leading-relaxed transition-opacity duration-300 ${colorMap[type] || colorMap.info}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 320);
    }, 3600);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  app.cloneData = cloneData;
  app.state = state;
  app.loadState = loadState;
  app.saveState = saveState;
  app.showToast = showToast;
  app.escapeHtml = escapeHtml;
})(window.CRGatekeeper = window.CRGatekeeper || {});
