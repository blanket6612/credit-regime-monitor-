(function (app) {
  'use strict';

  // ===================================================================
  // CORE 4-STAGE TRAFFIC-LIGHT REGIME ENGINE
  // ===================================================================
  function evaluateRegime(m) {
    const oas = Number(m.hyOas);
    const roc = Number(m.roc20d);
    const chg5d = Number(m.chg5d);
    const bifur = Number(m.bifurcation);
    const vix = Number(m.vix);
    const cds = Number(m.krCds);

    // 1) BLUE: Contrarian Unlock — HY OAS >= 800 bps AND 5D change <= 0 bps (peaking out)
    if (oas >= 800 && chg5d <= 0) {
      const is900Plus = oas >= 900;
      return {
        code: 'BLUE',
        badgeText: '🔵 청색 · 역발상 분할매수 격발',
        chipText: 'CONTRARIAN UNLOCK · 역발상 격발',
        subAlert: is900Plus ? '900 bps+ 역사적 고수익 구간 (12M 중앙값 +37%)' : '800 bps+ 투매 피크아웃 확인',
        title: '패닉 투매 정점 둔화 확인 — 대기 시드를 우량 현물로 분할 전환하는 역발상 구간',
        rationale: `전체 HY OAS가 ${oas.toLocaleString()} bps 극단적 공포 구간에 진입한 뒤 최근 5거래일 변화폭(${chg5d > 0 ? '+' : ''}${chg5d} bps)이 마이너스/보합으로 꺾이며 피크아웃 신호가 켜졌습니다. 악재 헤드라인에 위축되어 손절할 자리가 아니라 파킹해 둔 안전자산을 단계적으로 위험자산으로 옮길 타이밍입니다.`,
        allowed: [
          '단기 국채(T-Bill·원화 단기채) 대기 시드를 3~5회로 나누어 대표 지수 및 우량 대형주 분할 매수',
          '미국채 장기 듀레이션 차익 실현 자금을 상위 등급(BB급·담보부) 하이일드 회사채로 리밸런싱',
          'HYG 등 크레딧 ETF가 순자산(NAV) 대비 대폭 할인 후 회복할 때 유동성 프리미엄 수취'
        ],
        suppressed: [
          '공포 뉴스에 동참한 바닥권 패닉 투매 및 보유 우량주 뒤늦은 손절 전면 금지',
          '단번에 시드 100%를 소진하는 일괄 몰빵 진입 (2차 여진 대비 분할 원칙 유지)',
          '파산 직전 한계 CCC 기업 무분별한 낙폭과대 매수 (생존 가능한 우량주·BB 등급 우선)'
        ],
        nextTrigger: '모니터링: 5일 변화폭이 다시 급등(+40 bps 이상)하면 추가 매수를 일시 멈추고 2차 고점 확인'
      };
    }

    // 2) RED: Action Lock —
    //    (a) OAS >= 800 but still widening (chg5d > 0), OR
    //    (b) OAS >= 450 (<800), OR
    //    (c) 20D RoC >= +80 (while OAS < 800), OR
    //    (d) Korea 5Y CDS >= 45 bps
    if (oas >= 800 && chg5d > 0) {
      return {
        code: 'RED',
        badgeText: '🔴 적색 · 신규 매수 잠금 (패닉 진행 중)',
        chipText: 'ACTION LOCK · 떨어지는 칼날 대기',
        subAlert: `800 bps 돌파했으나 5D +${chg5d} bps 확대 진행 중`,
        title: '극단적 신용 투매가 아직 진행 중입니다 — 피크아웃(5D ≤ 0) 확인 전까지 매수 잠금',
        rationale: `전체 HY OAS가 ${oas.toLocaleString()} bps로 역발상 권역(800 bps+)에 들어섰으나 최근 5거래일 동안 +${chg5d} bps 추가 확대 중입니다. 스프레드 급등 모멘텀이 둔화되기 전에 성급히 받으면 지하실 구간에 노출되므로 주간 확대폭이 멈출 때까지 한 템포 대기합니다.`,
        allowed: [
          '기존 단기 국채·비헤지 달러 현금 버퍼 보유 유지 및 역발상 투입 관심종목 최종 점검',
          '5거래일 스프레드 변화폭(5D Chg)이 0 bps 이하로 꺾이는 피크아웃 시점 일별 추적'
        ],
        suppressed: [
          '스프레드가 수직 폭등하는 도중의 섣부른 바닥 예단 매수 및 물타기 전면 잠금',
          '변동성 극단 구간에서의 레버리지 ETF·신용 미수 진입'
        ],
        nextTrigger: '잠금 해제 조건: HY OAS ≥ 800 bps 상태에서 최근 5거래일 변화폭 ≤ 0 bps 전환 시 🔵 청색 격발'
      };
    }

    if (oas >= 450 || (oas < 800 && roc >= 80) || cds >= 45) {
      const reasons = [];
      if (oas >= 500) reasons.push(`전체 HY OAS ${oas} bps(강제 잠금선 500+ 돌파)`);
      else if (oas >= 450) reasons.push(`전체 HY OAS ${oas} bps(경계선 450~500 진입)`);
      if (roc >= 80) reasons.push(`20D 저점 대비 +${roc} bps 급등(속도 경보 +80 이상)`);
      if (cds >= 45) reasons.push(`한국 5Y CDS ${cds.toFixed(1)} bps(외화 유동성 경보 45+ 돌파)`);

      return {
        code: 'RED',
        badgeText: '🔴 적색 · 신규 매수 잠금 (Action Lock)',
        chipText: 'ACTION LOCK · 매수 버튼 강제 억제',
        subAlert: oas >= 500 || roc >= 100 ? '강제 방어 구간 발동' : '조기 경계 방어 트리거 발동',
        title: '신용 지반 균열 감지 — 기술적 과매도 타점이 와도 신규 매수와 물타기를 전면 억제합니다',
        rationale: `발동 사유: ${reasons.join(' · ')}. 기업 대차대조표와 자금조달 시장에서 위험 신호가 먼저 켜진 상태입니다. 주가 차트가 싸 보인다는 이유로 역추세 매수에 나서면 신용 경색 본류에 휘말릴 위험이 크므로 현금·단기국채·달러 방어막을 우선합니다.`,
        allowed: [
          '신규 현물 매수 보류 및 포트폴리오 내 고부채·한계 소형주 비중 선제 축소',
          '미국 초단기 국채(T-Bill)·원화 단기채 및 비헤지 달러 예수금 방어 버퍼 유지',
          '향후 HY OAS 800~900 bps 투매 국면 도래 시 매수할 우량 기업 리스트 사전 연구'
        ],
        suppressed: [
          '기술적 지표(RSI 과매도 등)만 보고 들어가는 성급한 저가 매수·물타기 전면 금지',
          '고레버리지 중소형주·하위 등급 회사채 보유 버티기 및 비중 확대',
          '한국 CDS 급등기 해외자산에 대한 섣부른 100% 원화 환헤지 (자연 달러 방어력 훼손)'
        ],
        nextTrigger: '다음 분기: OAS < 450 & RoC < +80 안정화 복귀 시 해제, 또는 800+ 폭등 후 피크아웃 시 🔵 청색 전환'
      };
    }

    // 3) GREEN: Technical Dip-Buy Allowed — HY OAS < 450, 20D RoC < +80, VIX >= 25
    if (vix >= 25) {
      return {
        code: 'GREEN',
        badgeText: '🟢 녹색 · 기술적 눌림목 허용',
        chipText: 'DIP-BUY ALLOWED · 수급 발작 눌림목',
        subAlert: `신용 건전(OAS ${oas} bps) vs VIX ${vix.toFixed(1)} 괴리`,
        title: '신용 훼손 없는 단기 수급 청산 국면 — 사전 검증된 우량 종목의 눌림목 분할 매수를 허용합니다',
        rationale: `VIX가 ${vix.toFixed(2)}로 급등해 주식 시장에 단기 공포가 번졌으나, 다년간의 파산 위험을 재는 전체 HY OAS(${oas} bps)와 20일 변화폭(+${roc} bps)은 안정권에 머물러 있습니다. 2024년 8월 엔캐리 청산 당시처럼 대차대조표 훼손 없는 포지션 청산 발작일 가능성이 높습니다.`,
        allowed: [
          '탐색 기간에 미리 재무 건전성을 검증해 둔 순현금·우량 대형주 눌림목 분할 매수 실행',
          '과장된 공포 프리미엄을 반영한 지수 ETF 단계적 적립 (단, 잔여 시드 버퍼 유지)',
          bifur >= 1100 ? '단, CCC−BB 양극화(1,100+ bps)는 여전하므로 매수 대상은 대형 우량주로만 한정' : '우량 크레딧 및 핵심 성장주 계획된 비중 내 리밸런싱'
        ],
        suppressed: [
          'VIX 급등 헤드라인에 놀라 건전한 우량 현물까지 헐값에 던지는 공포 매도',
          '만약 뒤늦게 HY OAS가 450 bps를 돌파하거나 20D RoC가 +80 bps를 넘기면 즉시 매수 중단(적색 전환)'
        ],
        nextTrigger: '주의 경계선: HY OAS 450 bps 돌파 또는 20D RoC +80 bps 도달 시 즉시 🔴 적색 잠금으로 격상'
      };
    }

    // 4) YELLOW: Selective / Quality Only (Default calm regime: OAS < 450, RoC < 80, VIX < 25)
    const isBifurcated = bifur >= 1100;
    const isOverheated = oas < 320;

    let subAlert = '정상 확장 · 우량주 선별 구간';
    if (isBifurcated && isOverheated) subAlert = '과열(<320 bps) + 등급 양극화 동시 경계';
    else if (isBifurcated) subAlert = `CCC−BB ${bifur.toLocaleString()} bps 양극화 경보 (한계기업 배제)`;
    else if (isOverheated) subAlert = `HY OAS ${oas} bps 과열 안주 구간 (추격 매수 억제)`;

    return {
      code: 'YELLOW',
      badgeText: '🟡 황색 · 선별 및 추격 억제',
      chipText: 'SELECTIVE / QUALITY ONLY · 탐색 및 선별',
      subAlert,
      title: isOverheated
        ? '신용 스프레드 과열·안주 구간 — 고점 추격 매수를 억제하고 저비용 하방 보험을 점검하세요'
        : '표면 지수는 평온하나 한계기업 양극화가 깊습니다 — 시드를 파킹하고 우량주만 선별 탐색하세요',
      rationale: `전체 HY OAS(${oas} bps), 20D 변화폭(+${roc} bps), VIX(${vix.toFixed(2)}) 모두 패닉 할인이 없는 평온 구간입니다. ${
        isBifurcated
          ? `특히 CCC 이하와 BB 등급 간 격차가 ${bifur.toLocaleString()} bps로 침체 임계치(1,100 bps)를 넘어 수면 아래 한계기업 부실이 집중되고 있으므로, 지금을 '바닥권 역발상 매수 타이밍'으로 오인해 저P/E 고부채 종목을 담으면 위험합니다.`
          : '무리하게 매수 버튼을 누르기보다 단기 국채 이자를 수취하며 목표 기업의 재무 체력을 검증하기 좋은 구간입니다.'
      }`,
      allowed: [
        '대기 시드를 단기 국채(미국 3M T-Bill · 한국 단기 국고채)에 파킹해 무위험 이자 확보 및 기업 분석',
        '자체 영업현금흐름이 풍부하고 2년 내 차환 부담이 없는 대형 우량주(Quality)에 한해 소액 분할 적립',
        m.vixTerm === 'BACKWARDATION'
          ? 'VIX 선물 백워데이션(단기 경계) 역전 감지 — 단기 수급 흔들림에 대비해 분할 진입 간격을 넓혀 대응'
          : (isOverheated || vix < 18
            ? 'VIX 저평가·콘탱고 구간을 활용한 저비용 외가격(OTM) 풋 스프레드 등 테일 리스크 헤지 점검'
            : '한국 5Y CDS 안정기를 활용해 비헤지 달러 현금 버퍼 일정 비중 확보')
      ],
      suppressed: [
        isBifurcated ? 'CCC−BB > 1,100 bps 경고 발동 중: 2년 내 차환이 돌아오는 고부채 소형주·한계 가치주(밸류 트랩) 매수 금지' : '차환 능력이 검증되지 않은 하위 등급 고위험 채권 추격 매수 자제',
        '현재 구간을 패닉 바겐세일(800~900+ bps)로 착각한 시드 일괄 투입 및 고점 포모(FOMO) 추격 매수',
        '대기 현금 버퍼를 모두 소진하는 공격적 레버리지 베팅'
      ],
      nextTrigger: '모드 전환 기준: VIX ≥ 25 단독 급등 시 🟢 녹색 눌림목 | HY OAS ≥ 450 또는 20D +80 bps 시 🔴 적색 잠금'
    };
  }

  app.evaluateRegime = evaluateRegime;
})(window.CRGatekeeper = window.CRGatekeeper || {});
