(function (app) {
  'use strict';

  // ===================================================================
  // INTRADAY PROXY (HYG/IEF) DURATION CORRECTION ENGINE
  // ===================================================================
  function updateProxyPanel(m, regimeCode) {
    const durHyg = 3.13;
    const durIef = 6.90;
    const hedgeRatio = durHyg / durIef; // ~0.4536

    const dHyg = Number(m.proxy.hyg5dPct);
    const dIef = Number(m.proxy.ief5dPct);

    const rawDiff = dHyg - dIef;
    const adjResidual = dHyg - hedgeRatio * dIef;
    // Implied credit spread change in bps: approx -adjResidual / 3.13 * 100
    const impliedSpreadBps = Math.round((-adjResidual / durHyg) * 100);

    const fmtPct = (v) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}%p`;
    const elRaw = document.getElementById('valRawProxy');
    const elAdj = document.getElementById('valAdjResidual');

    elRaw.textContent = fmtPct(rawDiff);
    elRaw.className = `text-xl font-mono font-bold mt-1.5 ${rawDiff < -0.5 ? 'text-rose-400' : rawDiff > 0.3 ? 'text-emerald-400' : ''}`;

    elAdj.textContent = fmtPct(adjResidual);
    elAdj.className = `text-xl font-mono font-bold mt-1.5 ${adjResidual < -0.6 ? 'text-rose-400' : adjResidual > 0.3 ? 'text-emerald-400' : 'text-blue-400'}`;

    document.getElementById('descRawProxy').textContent =
      rawDiff < -0.5 ? '표면 HYG/IEF 비율 하락 이탈' : rawDiff > 0.3 ? '표면 HYG/IEF 비율 상승' : '표면 비율 중립 등락';
    document.getElementById('descAdjResidual').textContent =
      `내재 신용 스프레드 약 ${impliedSpreadBps > 0 ? '+' : ''}${impliedSpreadBps} bps 추정`;

    // Update SVG bars (center x=180, scale 1%p = 45px, clamped to +-3.2%p)
    const setBar = (id, val, negColor, posColor) => {
      const bar = document.getElementById(id);
      const clamped = Math.max(-3.2, Math.min(3.2, val));
      const px = Math.abs(clamped) * 45;
      bar.setAttribute('x', clamped >= 0 ? '180' : (180 - px).toFixed(1));
      bar.setAttribute('width', Math.max(3, px).toFixed(1));
      bar.setAttribute('fill', val < -0.5 ? negColor : posColor);
    };
    setBar('barRawProxy', rawDiff, '#FB7185', '#94A3B8');
    setBar('barAdjProxy', adjResidual, '#EF4444', '#3B82F6');

    // Verdict & T+1 Double-Check Logic
    const box = document.getElementById('proxyVerdictBox');
    const title = document.getElementById('proxyVerdictTitle');
    const chip = document.getElementById('proxyDoubleCheckChip');
    const desc = document.getElementById('proxyVerdictDesc');

    const officialStressed = (m.hyOas >= 450 || m.roc20d >= 80 || m.chg5d >= 25);

    if (rawDiff <= -0.55 && adjResidual > -0.40) {
      // Rate-drop optical illusion!
      box.className = 'rounded-xl p-3.5 border border-amber-500/40 bg-amber-500/10 text-xs leading-relaxed';
      title.className = 'text-amber-300 font-bold';
      title.textContent = '판정: 국채 금리 하락에 따른 [듀레이션 금리 착시]';
      chip.className = 'text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-200';
      chip.textContent = '오작동 필터링됨';
      desc.textContent = `단순 HYG/IEF 비율은 ${fmtPct(rawDiff)} 하락했으나, 이는 IEF(+${dIef.toFixed(2)}%)의 긴 듀레이션(6.90년) 때문이며 듀레이션 보정 순수 신용 잔차는 ${fmtPct(adjResidual)}로 양호합니다. 성급히 신용 경색으로 오판하지 마세요.`;
    } else if (adjResidual <= -0.65) {
      if (officialStressed || regimeCode === 'RED') {
        box.className = 'rounded-xl p-3.5 border border-rose-500/50 bg-rose-500/15 text-xs leading-relaxed';
        title.className = 'text-rose-300 font-bold';
        title.textContent = '판정: 장중 순수 신용 악화 + T+1 공식 OAS 동반 악화 [이중 확정]';
        chip.className = 'text-[10px] font-mono px-2 py-0.5 rounded bg-rose-500/30 text-rose-200';
        chip.textContent = '매수 잠금 확정';
        desc.textContent = `금리 효과를 제거한 순수 신용 잔차가 ${fmtPct(adjResidual)}(내재 +${impliedSpreadBps} bps) 급락했고 공식 OAS 지표도 경계 방향과 일치합니다. 신규 매수를 전면 잠급니다.`;
      } else {
        box.className = 'rounded-xl p-3.5 border border-amber-500/50 bg-amber-500/10 text-xs leading-relaxed';
        title.className = 'text-amber-300 font-bold';
        title.textContent = '판정: 장중 순수 신용 이탈 감지 — [일시 대기 경고 (Pre-Lock)]';
        chip.className = 'text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/25 text-amber-200';
        chip.textContent = 'T+1 공식 OAS 대기';
        desc.textContent = `듀레이션 보정 신용 잔차가 ${fmtPct(adjResidual)}로 악화되었습니다. 공식 FRED OAS는 T+1 시차가 있으므로 오늘 장중 신규 매수는 일시 보류하고 익일 공식 OAS 및 CDX 방향을 이중 확인하세요.`;
      }
    } else {
      box.className = 'rounded-xl p-3.5 border border-emerald-500/35 bg-emerald-500/10 text-xs leading-relaxed';
      title.className = 'text-emerald-300 font-bold';
      title.textContent = '판정: 장중 크레딧 프록시 정상 · T+1 공식 지표와 괴리 없음';
      chip.className = 'text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200';
      chip.textContent = '이중 확인 정상';
      desc.textContent = `듀레이션 보정 신용 잔차(${fmtPct(adjResidual)})가 안정 범위 내에 있어 장중 돌발 신용 경색 징후가 관측되지 않습니다. 상단 메인 신호등 레짐 지침을 그대로 따릅니다.`;
    }
  }

  app.updateProxyPanel = updateProxyPanel;
})(window.CRGatekeeper = window.CRGatekeeper || {});
