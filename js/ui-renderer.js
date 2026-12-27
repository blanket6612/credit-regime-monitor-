(function (app) {
  'use strict';

  // ===================================================================
  // CHECKLIST, WATCHLIST & FULL UI RENDER PIPELINE
  // ===================================================================
  function renderChecklist(regimeCode) {
    const boxes = document.querySelectorAll('.pretrade-chk');
    let checkedCount = 0;
    boxes.forEach((cb, i) => {
      cb.checked = Boolean(app.state.checklist[i]);
      if (cb.checked) checkedCount++;
    });

    const gateBox = document.getElementById('checklistGateBox');
    const gateTitle = document.getElementById('checklistGateTitle');
    const gateSub = document.getElementById('checklistGateSub');
    const gateBadge = document.getElementById('checklistGateBadge');

    gateBadge.textContent = `${checkedCount} / 4`;

    if (regimeCode === 'RED') {
      gateBox.className = 'rounded-xl p-4 border border-rose-500/60 bg-rose-500/15 flex items-center justify-between gap-3';
      gateTitle.className = 'text-sm font-bold text-rose-300';
      gateTitle.textContent = '🔴 시스템 적색 잠금 발동 중 (신규 매수 불가)';
      gateSub.textContent = '체크리스트와 무관하게 현재 크레딧 레짐이 적색(Action Lock)이므로 매수 버튼을 억제합니다.';
      gateBadge.className = 'px-3 py-1.5 rounded-lg font-mono text-xs font-bold bg-rose-600 text-white';
      gateBadge.textContent = 'LOCKED';
    } else if (checkedCount === 4) {
      gateBox.className = 'rounded-xl p-4 border border-emerald-500/60 bg-emerald-500/15 flex items-center justify-between gap-3';
      gateTitle.className = 'text-sm font-bold text-emerald-300';
      gateTitle.textContent = '✅ 사전 점검 통과 (Pre-Trade Gate Cleared)';
      gateSub.textContent = '4대 리스크 브레이크 확인 완료 — 허용된 비중과 분할 원칙 내에서만 신중히 집행하세요.';
      gateBadge.className = 'px-3 py-1.5 rounded-lg font-mono text-xs font-bold bg-emerald-600 text-white';
      gateBadge.textContent = 'PASS 4/4';
    } else {
      gateBox.className = 'rounded-xl p-4 border t-border t-elevated flex items-center justify-between gap-3';
      gateTitle.className = 'text-sm font-bold';
      gateTitle.textContent = '⏸ 사전 점검 미완료 (매수 버튼 대기)';
      gateSub.textContent = `4개 항목 중 ${checkedCount}개 확인됨 — 주문창을 열기 전 나머지 항목을 검증하세요.`;
      gateBadge.className = 'px-3 py-1.5 rounded-lg font-mono text-xs font-bold bg-slate-700 text-slate-200';
    }
  }

  function renderWatchlist(regimeCode, bifurcation) {
    const tbody = document.getElementById('watchlistTbody');
    const list = app.state.watchlist;
    document.getElementById('watchlistCountBadge').textContent = `${list.length} 종목`;

    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="py-6 text-center t-text-mute">등록된 관심 종목이 없습니다. 상단 입력칸에서 공부 중인 종목을 추가해 보세요.</td></tr>';
      return;
    }

    const riskChip = {
      LOW: '<span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-semibold">낮음 (순현금)</span>',
      MID: '<span class="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 font-semibold">보통</span>',
      HIGH: '<span class="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-semibold">높음 (차환벽)</span>'
    };

    tbody.innerHTML = list.map((item) => {
      let statusHtml = '';
      if (regimeCode === 'RED') {
        statusHtml = '<span class="text-rose-400 font-bold">🔴 전체 매수 잠금</span>';
      } else if (item.refiRisk === 'HIGH' && bifurcation >= 1100) {
        statusHtml = '<span class="text-rose-400 font-bold">⛔ 양극화 밸류트랩 경고</span>';
      } else if (item.targetRegime.includes('청색') && regimeCode !== 'BLUE') {
        statusHtml = '<span class="t-text-mute font-medium">⏳ 800bps+ 투매 대기</span>';
      } else if (item.targetRegime.includes('녹색') && regimeCode === 'YELLOW') {
        statusHtml = '<span class="text-amber-300 font-medium">🟡 VIX 눌림목 대기</span>';
      } else if (item.targetRegime.includes('제외')) {
        statusHtml = '<span class="text-rose-300 font-medium">⛔ 매수 배제</span>';
      } else {
        statusHtml = '<span class="text-emerald-400 font-bold">✔ 분할 탐색 가능</span>';
      }

      return `
        <tr class="hover:bg-slate-500/5 transition">
          <td class="py-2.5 px-3 font-bold">${app.escapeHtml(item.ticker)}</td>
          <td class="py-2.5 px-3 t-text-sub">${app.escapeHtml(item.debtMemo)}</td>
          <td class="py-2.5 px-3 font-medium whitespace-nowrap">${app.escapeHtml(item.targetRegime)}</td>
          <td class="py-2.5 px-3 whitespace-nowrap">${riskChip[item.refiRisk] || riskChip.MID}</td>
          <td class="py-2.5 px-3 text-right whitespace-nowrap">${statusHtml}</td>
          <td class="py-2.5 px-3 text-right">
            <button type="button" data-del-id="${app.escapeHtml(item.id)}" class="btn-del-wl text-slate-400 hover:text-rose-400 px-1.5 py-0.5 rounded">✕</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  function renderAll() {
    const state = app.state;
    // Apply theme
    document.documentElement.setAttribute('data-theme', state.theme);
    document.getElementById('iconSun').classList.toggle('hidden', state.theme === 'light');
    document.getElementById('iconMoon').classList.toggle('hidden', state.theme === 'dark');

    const m = state.metrics;
    const verdict = app.evaluateRegime(m);

    // Theme classes per Regime Code
    const styleMap = {
      YELLOW: {
        topBadge: 'bg-amber-500/15 border-amber-500/45 text-amber-300',
        dot: 'bg-amber-400 text-amber-400',
        heroBorder: 'border-l-amber-400',
        chip: 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
      },
      GREEN: {
        topBadge: 'bg-emerald-500/15 border-emerald-500/45 text-emerald-300',
        dot: 'bg-emerald-400 text-emerald-400',
        heroBorder: 'border-l-emerald-400',
        chip: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
      },
      RED: {
        topBadge: 'bg-rose-500/20 border-rose-500/50 text-rose-300',
        dot: 'bg-rose-500 text-rose-500',
        heroBorder: 'border-l-rose-500',
        chip: 'bg-rose-500/25 text-rose-200 border border-rose-500/50'
      },
      BLUE: {
        topBadge: 'bg-sky-500/20 border-sky-500/50 text-sky-300',
        dot: 'bg-sky-400 text-sky-400',
        heroBorder: 'border-l-sky-400',
        chip: 'bg-sky-500/25 text-sky-200 border border-sky-500/50'
      }
    }[verdict.code];

    // Top Bar
    const topBadge = document.getElementById('topRegimeBadge');
    topBadge.className = `flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${styleMap.topBadge}`;
    document.getElementById('topRegimeDot').className = `relative w-2.5 h-2.5 rounded-full pulse-dot ${styleMap.dot}`;
    document.getElementById('topRegimeText').textContent = verdict.badgeText;
    document.getElementById('topAsOfDate').textContent = m.asOfDate;
    document.getElementById('topSourceBadge').textContent = m.sourceLabel;
    document.getElementById('mobileSourceInfo').textContent = `기준일: ${m.asOfDate} (${m.sourceLabel})`;

    // Hero Banner
    const heroBanner = document.getElementById('heroBanner');
    heroBanner.className = `t-card rounded-xl p-5 lg:p-6 border-l-4 transition-all ${styleMap.heroBorder}`;
    const heroChip = document.getElementById('heroSignalChip');
    heroChip.className = `text-xs font-mono font-bold uppercase px-2.5 py-1 rounded-md ${styleMap.chip}`;
    heroChip.textContent = verdict.chipText;

    const heroSub = document.getElementById('heroSubAlert');
    if (verdict.subAlert) {
      heroSub.classList.remove('hidden');
      heroSub.className = 'text-xs font-semibold px-2.5 py-1 rounded-md t-elevated text-rose-300';
      heroSub.textContent = verdict.subAlert;
    } else {
      heroSub.classList.add('hidden');
    }

    document.getElementById('heroTitle').textContent = verdict.title;
    document.getElementById('heroRationale').textContent = verdict.rationale;

    document.getElementById('heroStatOas').textContent = `${m.hyOas.toLocaleString()} bps`;
    document.getElementById('heroStatRoc').textContent = `${m.roc20d >= 0 ? '+' : ''}${m.roc20d} bps`;
    document.getElementById('heroStatRoc').className = `font-mono font-bold text-sm mt-0.5 ${m.roc20d >= 80 ? 'text-rose-400' : ''}`;
    document.getElementById('heroStatBifur').textContent = `${m.bifurcation.toLocaleString()} bps`;
    document.getElementById('heroStatBifur').className = `font-mono font-bold text-sm mt-0.5 ${m.bifurcation >= 1100 ? 'text-rose-400' : ''}`;
    document.getElementById('heroStatVixCds').textContent = `${Number(m.vix).toFixed(1)} / ${Number(m.krCds).toFixed(1)}`;

    document.getElementById('heroAllowedList').innerHTML = verdict.allowed
      .map((item) => `<li class="flex items-start gap-2"><span class="text-emerald-400 font-bold">•</span><span>${item}</span></li>`)
      .join('');
    document.getElementById('heroSuppressedList').innerHTML = verdict.suppressed
      .map((item) => `<li class="flex items-start gap-2"><span class="text-rose-400 font-bold">•</span><span>${item}</span></li>`)
      .join('');

    document.getElementById('heroParkingTip').textContent =
      `파킹 시드 참고: 미국 3M T-Bill ${Number(m.yields.us3m).toFixed(2)}% · 한국 국고채 1Y ${Number(m.yields.kr1y).toFixed(2)}%`;
    document.getElementById('heroNextTriggerTip').textContent = verdict.nextTrigger;

    // KPI 1: HY OAS
    document.getElementById('kpiHyOasVal').textContent = m.hyOas.toLocaleString();
    const dOas = m.hyOas - (m.prevHyOas || m.hyOas);
    const elDelta = document.getElementById('kpiHyOasDelta');
    elDelta.textContent = `전일비 ${dOas > 0 ? '+' : ''}${dOas} bps`;
    elDelta.className = `text-xs font-mono px-1.5 py-0.5 rounded ${dOas > 5 ? 'bg-rose-500/20 text-rose-300' : 't-elevated t-text-sub'}`;

    const hyBadge = document.getElementById('kpiHyOasBadge');
    if (m.hyOas >= 800) {
      hyBadge.textContent = m.chg5d <= 0 ? '투매 피크아웃' : '패닉 확대';
      hyBadge.className = 'text-[11px] font-bold px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/40';
    } else if (m.hyOas >= 450) {
      hyBadge.textContent = m.hyOas >= 500 ? '강제 잠금' : '경계 진입';
      hyBadge.className = 'text-[11px] font-bold px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40';
    } else if (m.hyOas < 320) {
      hyBadge.textContent = '과열·안주';
      hyBadge.className = 'text-[11px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40';
    } else {
      hyBadge.textContent = '정상 선별';
      hyBadge.className = 'text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/35';
    }
    const hyGaugePct = Math.max(2, Math.min(98, ((m.hyOas - 200) / 900) * 100));
    document.getElementById('gaugeMarkerHyOas').style.left = `${hyGaugePct.toFixed(1)}%`;
    app.renderSparkline('sparkHyOas', m.series20d.hyOas, m.hyOas >= 450 ? '#F43F5E' : '#3B82F6', 450);

    // KPI 2: Bifurcation (CCC - BB)
    document.getElementById('kpiBifurVal').textContent = m.bifurcation.toLocaleString();
    document.getElementById('kpiBifurVal').className = `text-2xl font-mono font-bold ${m.bifurcation >= 1100 ? 'text-rose-400' : ''}`;
    document.getElementById('kpiBifurSub').textContent = `CCC ${m.cccOas.toLocaleString()} / BB ${m.bbOas.toLocaleString()}`;
    const bifurBadge = document.getElementById('kpiBifurBadge');
    if (m.bifurcation >= 1100) {
      bifurBadge.textContent = '양극화 경보 (1,100+)';
      bifurBadge.className = 'text-[11px] font-bold px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40';
    } else {
      bifurBadge.textContent = '정상 분산';
      bifurBadge.className = 'text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/35';
    }
    const bifurPct = Math.max(4, Math.min(100, ((m.bifurcation - 400) / 1100) * 100));
    document.getElementById('gaugeFillBifur').style.width = `${bifurPct.toFixed(1)}%`;
    app.renderSparkline('sparkBifur', m.series20d.bifur, m.bifurcation >= 1100 ? '#FB7185' : '#60A5FA', 1100);

    // KPI 3: 20D RoC
    const impliedLow = Math.max(150, m.hyOas - m.roc20d);
    document.getElementById('kpiRocVal').textContent = `${m.roc20d >= 0 ? '+' : ''}${m.roc20d}`;
    document.getElementById('kpiRocVal').className = `text-2xl font-mono font-bold ${m.roc20d >= 80 ? 'text-rose-400' : ''}`;
    document.getElementById('kpiRocLowInfo').textContent = `(20D 저점 ${impliedLow} bps · 5D ${m.chg5d >= 0 ? '+' : ''}${m.chg5d})`;
    const rocBadge = document.getElementById('kpiRocBadge');
    if (m.roc20d >= 100) {
      rocBadge.textContent = '강제 방어 속도';
      rocBadge.className = 'text-[11px] font-bold px-2 py-0.5 rounded bg-rose-500/25 text-rose-200 border border-rose-500/50';
    } else if (m.roc20d >= 80) {
      rocBadge.textContent = '조기 잠금 발동';
      rocBadge.className = 'text-[11px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40';
    } else {
      rocBadge.textContent = '속도 안정';
      rocBadge.className = 'text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/35';
    }
    const rocGaugePct = Math.max(2, Math.min(98, (m.roc20d / 150) * 100));
    document.getElementById('gaugeMarkerRoc').style.left = `${rocGaugePct.toFixed(1)}%`;
    const rocSeries = m.series20d.hyOas.map((v, idx, arr) => {
      const sub = arr.slice(0, idx + 1);
      return Math.max(0, v - Math.min.apply(null, sub));
    });
    rocSeries[rocSeries.length - 1] = m.roc20d;
    app.renderSparkline('sparkRoc', rocSeries, m.roc20d >= 80 ? '#EF4444' : '#10B981', 80);

    // KPI 4: VIX & Futures Term Structure
    document.getElementById('kpiVixVal').textContent = Number(m.vix).toFixed(2);
    const btnTerm = document.getElementById('btnToggleVixTerm');
    if (m.vixTerm === 'BACKWARDATION') {
      btnTerm.textContent = '선물 백워데이션 (공포) ⇄';
      btnTerm.className = 'text-[11px] font-mono px-2 py-0.5 rounded border border-rose-500/50 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30 transition';
    } else {
      btnTerm.textContent = '선물 콘탱고 (정상) ⇄';
      btnTerm.className = 'text-[11px] font-mono px-2 py-0.5 rounded border border-blue-500/40 bg-blue-500/15 text-blue-300 hover:bg-blue-500/25 transition';
    }

    const vixTermMetaEl = document.getElementById('vixTermLiveMeta');
    if (vixTermMetaEl) {
      if (m.vixLiveSync && m.vixLiveSync.basis) {
        const isBack = m.vixTerm === 'BACKWARDATION';
        vixTermMetaEl.className = `text-[10px] font-mono mt-1 ${isBack ? 'text-rose-300' : 'text-emerald-400'}`;
        vixTermMetaEl.textContent = `자동반영(${m.vixLiveSync.asOfDate}): ${m.vixLiveSync.basis}`;
      } else {
        vixTermMetaEl.className = 'hidden text-[10px] font-mono text-emerald-400 mt-1';
        vixTermMetaEl.textContent = '';
      }
    }
    const vixBadge = document.getElementById('kpiVixBadge');
    if (m.vix >= 45) {
      vixBadge.textContent = '패닉 발작';
      vixBadge.className = 'text-[11px] font-bold px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40';
    } else if (m.vix >= 25) {
      vixBadge.textContent = m.hyOas < 450 && m.roc20d < 80 ? '눌림목 발작(녹색)' : '고변동성 경계';
      vixBadge.className = 'text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40';
    } else {
      vixBadge.textContent = '변동성 평온';
      vixBadge.className = 'text-[11px] font-bold px-2 py-0.5 rounded t-elevated t-text-sub';
    }
    const vixPct = Math.max(2, Math.min(98, ((m.vix - 10) / 55) * 100));
    document.getElementById('gaugeMarkerVix').style.left = `${vixPct.toFixed(1)}%`;
    app.renderSparkline('sparkVix', m.series20d.vix, m.vix >= 25 ? '#10B981' : '#818CF8', 25);

    // KPI 5: Korea 5Y Sovereign CDS
    document.getElementById('kpiCdsVal').textContent = Number(m.krCds).toFixed(2);
    const impliedPd = ((m.krCds / 100) / 0.60).toFixed(2); // R = 40% -> LGD 60%
    document.getElementById('kpiCdsPd').textContent = `내재 PD ${impliedPd}%/년`;
    const cdsBadge = document.getElementById('kpiCdsBadge');
    const fxGuide = document.getElementById('kpiFxGuide');
    if (m.krCds >= 45) {
      cdsBadge.textContent = '외화 경보 (잠금)';
      cdsBadge.className = 'text-[11px] font-bold px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40';
      fxGuide.textContent = '권고: 달러 현물·무헤지 유지 (환헤지 중단)';
      fxGuide.className = 'text-rose-400 font-sans font-semibold';
    } else if (m.krCds >= 35) {
      cdsBadge.textContent = '주의 (35+ bps)';
      cdsBadge.className = 'text-[11px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40';
      fxGuide.textContent = '권고: 비헤지 달러 비중 50%+ 확대';
      fxGuide.className = 'text-amber-400 font-sans font-semibold';
    } else {
      cdsBadge.textContent = '외화 건전';
      cdsBadge.className = 'text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/35';
      fxGuide.textContent = '권고: 비헤지 달러 버퍼 30~50% 유지';
      fxGuide.className = 'text-blue-400 font-sans font-semibold';
    }
    const cdsPct = Math.max(2, Math.min(98, ((m.krCds - 12) / 75) * 100));
    document.getElementById('gaugeMarkerCds').style.left = `${cdsPct.toFixed(1)}%`;
    app.renderSparkline('sparkCds', m.series20d.krCds, m.krCds >= 45 ? '#EF4444' : '#38BDF8', 45);

    // KPI 6: Parking Yields
    const syncNumberInput = (id, val) => {
      const el = document.getElementById(id);
      if (el && document.activeElement !== el) {
        el.value = Number(val).toFixed(2);
      }
    };
    syncNumberInput('inputUs3m', m.yields.us3m);
    syncNumberInput('inputUs10y', m.yields.us10y);
    syncNumberInput('inputKr1y', m.yields.kr1y);

    const yieldBadge = document.getElementById('yieldSyncBadge');
    if (yieldBadge) {
      if (m.yields.liveSync && m.yields.liveSync.asOfDate) {
        yieldBadge.textContent = `실시간 반영 · ${m.yields.liveSync.asOfDate}`;
        yieldBadge.className = 'text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40';
      } else {
        yieldBadge.textContent = '세전 연율(%)';
        yieldBadge.className = 'text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400';
      }
    }

    const lowPark = Math.min(Number(m.yields.kr1y), Number(m.yields.us3m)).toFixed(2);
    const highPark = Math.max(Number(m.yields.kr1y), Number(m.yields.us3m)).toFixed(2);
    const termSlopeBps = Math.round((Number(m.yields.us10y) - Number(m.yields.us3m)) * 100);
    const slopeText = `${termSlopeBps >= 0 ? '+' : ''}${termSlopeBps} bps`;
    document.getElementById('parkingYieldSummary').innerHTML =
      `무위험 대기 수익률이 연 <span class="font-mono font-semibold text-blue-400">${lowPark}% ~ ${highPark}%</span>에 형성되어 있어 매수 억제 시 기회비용이 낮습니다 <span class="font-mono text-[11px] t-text-mute">(미 장단기차 10Y−3M: ${slopeText})</span>.`;

    // Sync Sliders & Labels
    document.getElementById('simActiveTag').textContent = `현재 상태: ${m.presetName || '사용자 커스텀'}`;
    document.getElementById('sliderHyOas').value = m.hyOas;
    document.getElementById('lblSliderHyOas').textContent = `${m.hyOas} bps`;
    document.getElementById('sliderRoc20').value = m.roc20d;
    document.getElementById('lblSliderRoc20').textContent = `+${m.roc20d} bps`;
    document.getElementById('sliderChg5d').value = m.chg5d;
    document.getElementById('lblSliderChg5d').textContent = `${m.chg5d > 0 ? '+' : ''}${m.chg5d} bps`;
    document.getElementById('sliderBifur').value = m.bifurcation;
    document.getElementById('lblSliderBifur').textContent = `${m.bifurcation.toLocaleString()} bps`;
    document.getElementById('sliderVix').value = m.vix;
    document.getElementById('lblSliderVix').textContent = Number(m.vix).toFixed(2);
    document.getElementById('sliderKrCds').value = m.krCds;
    document.getElementById('lblSliderKrCds').textContent = `${Number(m.krCds).toFixed(2)} bps`;

    document.getElementById('inputHygPct').value = m.proxy.hyg5dPct;
    document.getElementById('numHygPct').value = Number(m.proxy.hyg5dPct).toFixed(2);
    document.getElementById('inputIefPct').value = m.proxy.ief5dPct;
    document.getElementById('numIefPct').value = Number(m.proxy.ief5dPct).toFixed(2);

    const liveMetaEl = document.getElementById('proxyLiveMeta');
    if (liveMetaEl) {
      const ls = m.proxy.liveSync;
      if (ls && ls.hyg && ls.ief) {
        const fmtSign = (v) => `${v >= 0 ? '+' : ''}${Number(v).toFixed(2)}%`;
        const divNote = (ls.hyg.divAdjusted || ls.ief.divAdjusted) ? ' · 배당보정 반영' : '';
        liveMetaEl.classList.remove('hidden');
        liveMetaEl.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-1 text-emerald-300 font-semibold">
            <span>실시간 시세 반영됨: HYG $${Number(ls.hyg.latestPrice).toFixed(2)} (${fmtSign(ls.hyg.pct5d)}) · IEF $${Number(ls.ief.latestPrice).toFixed(2)} (${fmtSign(ls.ief.pct5d)})</span>
            <span class="text-[10px] t-text-mute">${app.escapeHtml(ls.source || '실시간 시세')}</span>
          </div>
          <div class="text-[10px] t-text-mute mt-0.5">5거래일 비교 구간: ${app.escapeHtml(ls.hyg.baseDate)} ($${Number(ls.hyg.basePrice).toFixed(2)} / $${Number(ls.ief.basePrice).toFixed(2)}) → ${app.escapeHtml(ls.hyg.asOfDate)}${divNote}</div>
        `;
      } else {
        liveMetaEl.classList.add('hidden');
        liveMetaEl.innerHTML = '';
      }
    }

    // Update Radar, Proxy, Checklist & Watchlist
    app.updateRadarSvg(m, verdict.code);
    app.updateProxyPanel(m, verdict.code);
    renderChecklist(verdict.code);
    renderWatchlist(verdict.code, m.bifurcation);

    app.saveState();
  }

  app.renderChecklist = renderChecklist;
  app.renderWatchlist = renderWatchlist;
  app.renderAll = renderAll;
})(window.CRGatekeeper = window.CRGatekeeper || {});
