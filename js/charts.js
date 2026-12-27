(function (app) {
  'use strict';

  // ===================================================================
  // PURE SVG SPARKLINE & RADAR RENDERERS
  // ===================================================================
  function renderSparkline(containerId, values, colorHex, thresholdVal) {
    const el = document.getElementById(containerId);
    if (!el || !Array.isArray(values) || values.length < 2) return;

    const w = 240;
    const h = 46;
    const pad = 4;
    const allVals = thresholdVal !== undefined ? values.concat([thresholdVal]) : values;
    let minV = Math.min.apply(null, allVals);
    let maxV = Math.max.apply(null, allVals);
    if (maxV - minV < 1e-6) { maxV += 1; minV -= 1; }

    const toX = (i) => pad + (i / (values.length - 1)) * (w - pad * 2);
    const toY = (v) => h - pad - ((v - minV) / (maxV - minV)) * (h - pad * 2);

    const pts = values.map((v, i) => `${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(' ');
    const lastX = toX(values.length - 1).toFixed(1);
    const lastY = toY(values[values.length - 1]).toFixed(1);
    const areaPts = `${pad},${h - pad} ${pts} ${lastX},${h - pad}`;

    let threshLine = '';
    if (thresholdVal !== undefined && thresholdVal >= minV && thresholdVal <= maxV) {
      const ty = toY(thresholdVal).toFixed(1);
      threshLine = `<line x1="${pad}" y1="${ty}" x2="${w - pad}" y2="${ty}" stroke="#EF4444" stroke-width="1" stroke-dasharray="3,3" opacity="0.65"/>`;
    }

    el.innerHTML = `
      <svg viewBox="0 0 ${w} ${h}" class="w-full h-full overflow-visible">
        ${threshLine}
        <polygon points="${areaPts}" fill="${colorHex}" opacity="0.12"/>
        <polyline points="${pts}" fill="none" stroke="${colorHex}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="${lastX}" cy="${lastY}" r="3.2" fill="${colorHex}" stroke="#FFFFFF" stroke-width="1.2"/>
      </svg>
    `;
  }

  function updateRadarSvg(m, regimeCode) {
    // X: 200..1200 -> 60..650 (0.59 px/bps)
    // For BLUE mode check, if OAS >= 800 and chg5d <= 0, plot Y using chg5d so dot lands cleanly in Blue Contrarian box (y > 217)
    const clampedOas = Math.max(200, Math.min(1200, m.hyOas));
    const x = 60 + (clampedOas - 200) * 0.59;

    const effectiveYMetric = (m.hyOas >= 800 && m.chg5d <= 0) ? Math.max(-38, m.chg5d) : m.roc20d;
    const clampedYVal = Math.max(-40, Math.min(160, effectiveYMetric));
    const y = 265 - (clampedYVal - (-40)) * 1.2;

    const palette = {
      YELLOW: { fill: '#FACC15', halo: 'rgba(250, 204, 21, 0.28)' },
      GREEN:  { fill: '#10B981', halo: 'rgba(16, 185, 129, 0.30)' },
      RED:    { fill: '#EF4444', halo: 'rgba(239, 68, 68, 0.32)' },
      BLUE:   { fill: '#38BDF8', halo: 'rgba(56, 189, 248, 0.32)' }
    }[regimeCode];

    document.getElementById('radarCrossX').setAttribute('x1', x.toFixed(1));
    document.getElementById('radarCrossX').setAttribute('x2', x.toFixed(1));
    document.getElementById('radarCrossY').setAttribute('y1', y.toFixed(1));
    document.getElementById('radarCrossY').setAttribute('y2', y.toFixed(1));

    const dot = document.getElementById('radarDot');
    const halo = document.getElementById('radarOuterHalo');
    dot.setAttribute('cx', x.toFixed(1));
    dot.setAttribute('cy', y.toFixed(1));
    dot.setAttribute('fill', palette.fill);
    halo.setAttribute('cx', x.toFixed(1));
    halo.setAttribute('cy', y.toFixed(1));
    halo.setAttribute('fill', palette.halo);

    const labelText = (m.hyOas >= 800 && m.chg5d <= 0)
      ? `${m.hyOas}bps / 5D ${m.chg5d}bps`
      : `${m.hyOas}bps / +${m.roc20d}bps`;
    document.getElementById('radarDotLabel').textContent = labelText;

    const labelX = x > 495 ? x - 146 : x + 10;
    const labelY = y < 48 ? y + 18 : y - 5;
    document.getElementById('radarLabelGroup').setAttribute('transform', `translate(${labelX.toFixed(1)}, ${labelY.toFixed(1)})`);
  }

  app.renderSparkline = renderSparkline;
  app.updateRadarSvg = updateRadarSvg;
})(window.CRGatekeeper = window.CRGatekeeper || {});
