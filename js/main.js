(function (app) {
  'use strict';

  // ===================================================================
  // EVENT LISTENERS, INTERACTION WIRING & APP BOOTSTRAP
  // ===================================================================
  function bindEvents() {
    const state = app.state;

    // Theme toggle
    document.getElementById('btnToggleTheme').addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      app.renderAll();
    });

    // Reset to Dec 2026 verified baseline
    document.getElementById('btnResetDefault').addEventListener('click', () => {
      state.metrics = app.cloneData(app.INITIAL_BASELINE);
      app.renderAll();
      app.showToast('2026년 12월 초기 교차검증 스냅샷으로 복원되었습니다.', 'info');
    });

    // VIX Term structure manual toggle & one-click live auto-sync
    document.getElementById('btnToggleVixTerm').addEventListener('click', () => {
      state.metrics.vixTerm = state.metrics.vixTerm === 'CONTANGO' ? 'BACKWARDATION' : 'CONTANGO';
      state.metrics.vixLiveSync = null;
      app.renderAll();
    });

    let isFetchingVixTerm = false;
    const btnFetchLiveVixTerm = document.getElementById('btnFetchLiveVixTerm');
    if (btnFetchLiveVixTerm) {
      btnFetchLiveVixTerm.addEventListener('click', async () => {
        if (isFetchingVixTerm) return;
        isFetchingVixTerm = true;
        const icon = document.getElementById('iconFetchVixTerm');
        const lbl = document.getElementById('lblFetchVixTerm');
        const origLabel = lbl.textContent;

        btnFetchLiveVixTerm.disabled = true;
        btnFetchLiveVixTerm.classList.add('opacity-75', 'cursor-wait');
        icon.classList.add('animate-spin');
        lbl.textContent = '기간구조 조회 중...';

        try {
          await app.fetchLiveVixTermStructure();
        } finally {
          isFetchingVixTerm = false;
          btnFetchLiveVixTerm.disabled = false;
          btnFetchLiveVixTerm.classList.remove('opacity-75', 'cursor-wait');
          icon.classList.remove('animate-spin');
          lbl.textContent = origLabel;
        }
      });
    }

    // Editable Parking Yields & One-Click Live Sovereign Yield Sync
    ['inputUs3m', 'inputUs10y', 'inputKr1y'].forEach((id) => {
      document.getElementById(id).addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        if (isNaN(val)) return;
        if (id === 'inputUs3m') state.metrics.yields.us3m = val;
        if (id === 'inputUs10y') state.metrics.yields.us10y = val;
        if (id === 'inputKr1y') state.metrics.yields.kr1y = val;
        state.metrics.yields.liveSync = null;
        app.renderAll();
      });
    });

    let isFetchingLiveYields = false;
    const btnFetchLiveYields = document.getElementById('btnFetchLiveYields');
    if (btnFetchLiveYields) {
      btnFetchLiveYields.addEventListener('click', async () => {
        if (isFetchingLiveYields) return;
        isFetchingLiveYields = true;
        const icon = document.getElementById('iconFetchYields');
        const lbl = document.getElementById('lblFetchYields');
        const origLabel = lbl.textContent;

        btnFetchLiveYields.disabled = true;
        btnFetchLiveYields.classList.add('opacity-75', 'cursor-wait');
        icon.classList.add('animate-spin');
        lbl.textContent = '미국 3M·10Y / 한국 1Y 국채 금리 조회 중...';

        try {
          await app.fetchLiveParkingYields();
        } finally {
          isFetchingLiveYields = false;
          btnFetchLiveYields.disabled = false;
          btnFetchLiveYields.classList.remove('opacity-75', 'cursor-wait');
          icon.classList.remove('animate-spin');
          lbl.textContent = origLabel;
        }
      });
    }

    // Scenario Preset Buttons
    document.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-preset');
        const p = app.SCENARIO_PRESETS[key];
        if (!p) return;
        const m = state.metrics;
        m.presetName = p.label;
        m.asOfDate = p.asOfDate;
        m.sourceLabel = p.sourceLabel;
        m.hyOas = p.hyOas;
        m.prevHyOas = p.prevHyOas;
        m.roc20d = p.roc20d;
        m.chg5d = p.chg5d;
        m.cccOas = p.cccOas;
        m.bbOas = p.bbOas;
        m.bifurcation = p.bifurcation;
        m.vix = p.vix;
        m.vixTerm = p.vixTerm;
        m.vixLiveSync = null;
        m.krCds = p.krCds;
        m.proxy.hyg5dPct = p.hyg5dPct;
        m.proxy.ief5dPct = p.ief5dPct;
        m.proxy.liveSync = null;
        m.series20d.hyOas = p.hySeries.slice();
        m.series20d.bifur[m.series20d.bifur.length - 1] = p.bifurcation;
        m.series20d.vix[m.series20d.vix.length - 1] = p.vix;
        m.series20d.krCds[m.series20d.krCds.length - 1] = p.krCds;
        app.renderAll();
        app.showToast(`시나리오 적용: ${p.label}`, 'info');
      });
    });

    // Manual Stress Sliders
    const bindSlider = (id, fn) => {
      document.getElementById(id).addEventListener('input', (e) => {
        fn(parseFloat(e.target.value));
        state.metrics.sourceLabel = '시나리오 시뮬레이션';
        state.metrics.presetName = '수동 슬라이더 조절';
        app.renderAll();
      });
    };

    bindSlider('sliderHyOas', (v) => {
      state.metrics.hyOas = Math.round(v);
      state.metrics.series20d.hyOas[state.metrics.series20d.hyOas.length - 1] = Math.round(v);
    });
    bindSlider('sliderRoc20', (v) => { state.metrics.roc20d = Math.round(v); });
    bindSlider('sliderChg5d', (v) => { state.metrics.chg5d = Math.round(v); });
    bindSlider('sliderBifur', (v) => {
      state.metrics.bifurcation = Math.round(v);
      state.metrics.cccOas = state.metrics.bbOas + Math.round(v);
      state.metrics.series20d.bifur[state.metrics.series20d.bifur.length - 1] = Math.round(v);
    });
    bindSlider('sliderVix', (v) => {
      state.metrics.vix = v;
      state.metrics.vixLiveSync = null;
      state.metrics.series20d.vix[state.metrics.series20d.vix.length - 1] = v;
    });
    bindSlider('sliderKrCds', (v) => {
      state.metrics.krCds = v;
      state.metrics.series20d.krCds[state.metrics.series20d.krCds.length - 1] = v;
    });

    // HYG / IEF Proxy Controls & One-Click Live Sync
    const syncProxy = (hygVal, iefVal) => {
      if (hygVal !== null && !isNaN(hygVal)) state.metrics.proxy.hyg5dPct = hygVal;
      if (iefVal !== null && !isNaN(iefVal)) state.metrics.proxy.ief5dPct = iefVal;
      state.metrics.proxy.liveSync = null;
      app.renderAll();
    };
    document.getElementById('inputHygPct').addEventListener('input', (e) => syncProxy(parseFloat(e.target.value), null));
    document.getElementById('numHygPct').addEventListener('input', (e) => syncProxy(parseFloat(e.target.value), null));
    document.getElementById('inputIefPct').addEventListener('input', (e) => syncProxy(null, parseFloat(e.target.value)));
    document.getElementById('numIefPct').addEventListener('input', (e) => syncProxy(null, parseFloat(e.target.value)));

    document.querySelectorAll('.proxy-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncProxy(parseFloat(btn.getAttribute('data-hyg')), parseFloat(btn.getAttribute('data-ief')));
      });
    });

    let isFetchingLiveProxy = false;
    const btnFetchLiveProxy = document.getElementById('btnFetchLiveProxy');
    if (btnFetchLiveProxy) {
      btnFetchLiveProxy.addEventListener('click', async () => {
        if (isFetchingLiveProxy) return;
        isFetchingLiveProxy = true;
        const icon = document.getElementById('iconFetchProxy');
        const lbl = document.getElementById('lblFetchProxy');
        const origLabel = lbl.textContent;

        btnFetchLiveProxy.disabled = true;
        btnFetchLiveProxy.classList.add('opacity-75', 'cursor-wait');
        icon.classList.add('animate-spin');
        lbl.textContent = 'HYG · IEF 최근 5거래일 시세 조회 중...';

        try {
          await app.fetchLiveProxy5d();
        } finally {
          isFetchingLiveProxy = false;
          btnFetchLiveProxy.disabled = false;
          btnFetchLiveProxy.classList.remove('opacity-75', 'cursor-wait');
          icon.classList.remove('animate-spin');
          lbl.textContent = origLabel;
        }
      });
    }

    // Pre-Trade 5-Second Checklist
    document.querySelectorAll('.pretrade-chk').forEach((cb) => {
      cb.addEventListener('change', (e) => {
        const idx = Number(e.target.getAttribute('data-chk'));
        state.checklist[idx] = e.target.checked;
        app.renderAll();
      });
    });
    document.getElementById('btnUncheckAll').addEventListener('click', () => {
      state.checklist = [false, false, false, false];
      app.renderAll();
    });

    // Watchlist Add & Delete
    document.getElementById('watchlistForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const ticker = document.getElementById('wlTicker').value.trim();
      const debtMemo = document.getElementById('wlDebtMemo').value.trim();
      const targetRegime = document.getElementById('wlTargetRegime').value;
      const refiRisk = document.getElementById('wlRefiRisk').value;
      if (!ticker || !debtMemo) return;

      state.watchlist.unshift({
        id: 'wl-' + Date.now(),
        ticker,
        debtMemo,
        targetRegime,
        refiRisk
      });
      document.getElementById('wlTicker').value = '';
      document.getElementById('wlDebtMemo').value = '';
      app.renderAll();
      app.showToast(`관심종목 [${ticker}] 차환 메모가 저장되었습니다.`, 'success');
    });

    document.getElementById('watchlistTbody').addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-del-wl');
      if (!btn) return;
      const id = btn.getAttribute('data-del-id');
      state.watchlist = state.watchlist.filter((item) => item.id !== id);
      app.renderAll();
    });

    // Modal Open / Close
    const modal = document.getElementById('settingsModal');
    const openModal = () => {
      document.getElementById('inputFredKey').value = state.apiConfig.fredApiKey || '';
      document.getElementById('inputProxyUrl').value = state.apiConfig.proxyUrl || '';
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    };
    const closeModal = () => {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    };
    document.getElementById('btnOpenCsvQuick').addEventListener('click', openModal);
    document.getElementById('btnCloseModal').addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

    // CSV Drag & Drop + File Input
    const dropZone = document.getElementById('csvDropZone');
    const fileInput = document.getElementById('inputCsvFiles');
    dropZone.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => app.handleCsvFiles(e.target.files));

    dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.classList.add('border-blue-400');
    });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('border-blue-400'));
    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('border-blue-400');
      app.handleCsvFiles(e.dataTransfer.files);
    });

    // API Config Save / Fetch / Clear
    document.getElementById('btnSaveApiConfig').addEventListener('click', () => {
      state.apiConfig.fredApiKey = document.getElementById('inputFredKey').value.trim();
      state.apiConfig.proxyUrl = document.getElementById('inputProxyUrl').value.trim();
      app.saveState();
      app.showToast('FRED API 키와 프록시 주소가 브라우저 localStorage에 저장되었습니다.', 'success');
    });
    document.getElementById('btnFetchFredNow').addEventListener('click', app.fetchFromFredViaProxy);
    document.getElementById('btnClearApiConfig').addEventListener('click', () => {
      state.apiConfig = { fredApiKey: '', proxyUrl: '' };
      document.getElementById('inputFredKey').value = '';
      document.getElementById('inputProxyUrl').value = '';
      app.saveState();
      app.showToast('저장된 API 키 정보가 삭제되었습니다.', 'info');
    });

    // Copy Worker Code (Clipboard API with execCommand fallback)
    document.getElementById('btnCopyWorkerCode').addEventListener('click', () => {
      const code = document.getElementById('workerCodeBlock').textContent;
      const ta = document.createElement('textarea');
      ta.value = code;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        app.showToast('Cloudflare Worker 프록시 코드가 클립보드에 복사되었습니다.', 'success');
      } catch (err) {
        app.showToast('복사에 실패했습니다. 코드 블록을 직접 드래그해 복사해 주세요.', 'warn');
      }
      ta.remove();
    });

    // JSON Backup & Restore
    document.getElementById('btnExportJson').addEventListener('click', () => {
      const exportPayload = {
        exportedAt: new Date().toISOString(),
        theme: state.theme,
        metrics: state.metrics,
        checklist: state.checklist,
        watchlist: state.watchlist
      };
      const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `credit-regime-gatekeeper-${state.metrics.asOfDate}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      app.showToast('현재 레짐 데이터와 관심종목 메모가 JSON 파일로 백업되었습니다.', 'success');
    });

    document.getElementById('inputRestoreJson').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const data = JSON.parse(String(ev.target.result || '{}'));
          if (data.metrics && data.metrics.hyOas !== undefined) {
            state.theme = data.theme || state.theme;
            state.metrics = Object.assign({}, state.metrics, data.metrics);
            if (Array.isArray(data.checklist)) state.checklist = data.checklist;
            if (Array.isArray(data.watchlist)) state.watchlist = data.watchlist;
            app.renderAll();
            app.showToast('JSON 백업 상태가 성공적으로 복원되었습니다.', 'success');
          } else {
            app.showToast('유효한 크레딧 게이트키퍼 백업 JSON 형식이 아닙니다.', 'error');
          }
        } catch (err) {
          app.showToast('JSON 파일 파싱 중 오류가 발생했습니다.', 'error');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });
  }

  app.bindEvents = bindEvents;

  // Initialize App
  app.loadState();
  app.bindEvents();
  app.renderAll();
})(window.CRGatekeeper = window.CRGatekeeper || {});
