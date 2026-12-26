/**
 * LabInsight — Crisp Interactive Inline SVG Chart Engine
 */
window.LABINSIGHT_CHARTS = (function () {
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showTooltip(evt, html) {
    const tip = document.getElementById('chart-tooltip');
    if (!tip) return;
    tip.innerHTML = html;
    tip.classList.add('visible');
    const pad = 14;
    let x = evt.clientX + pad;
    let y = evt.clientY - 12;
    const rect = tip.getBoundingClientRect();
    if (x + rect.width > window.innerWidth - 10) {
      x = evt.clientX - rect.width - pad;
    }
    if (y + rect.height > window.innerHeight - 10) {
      y = evt.clientY - rect.height - pad;
    }
    tip.style.left = `${Math.max(8, x)}px`;
    tip.style.top = `${Math.max(8, y)}px`;
  }

  function hideTooltip() {
    const tip = document.getElementById('chart-tooltip');
    if (tip) tip.classList.remove('visible');
  }

  function renderTrendChart(container, points, bm, stats) {
    if (!points.length) {
      container.innerHTML = '<div class="callout">No measurements found for this biomarker.</div>';
      return;
    }

    if (bm.type === 'qualitative') {
      const items = points
        .map((p) => {
          const isNorm = (bm.normalValues || ['negative', 'nil']).includes(String(p.value).toLowerCase());
          const cls = isNorm ? 'normal' : 'abnormal';
          return `
            <div class="tl-pill ${cls}" style="min-width:132px;padding:12px 14px;">
              <div style="font-size:0.74rem;opacity:0.8;">${esc(p.displayDate)}</div>
              <div style="font-size:1.05rem;font-weight:700;margin:4px 0;">${esc(p.value)}</div>
              <div style="font-size:0.72rem;opacity:0.8;">${esc(p.lab)}</div>
            </div>`;
        })
        .join('<span style="color:var(--text-muted);font-weight:600;">→</span>');

      container.innerHTML = `
        <div class="callout mb-4">
          Qualitative urine findings are preserved exactly as printed (e.g., <em>"Negative"</em>, <em>"Trace"</em>) and are intentionally never converted into arbitrary numeric curves.
        </div>
        <div class="timeline-dots">${items}</div>
      `;
      return;
    }

    const W = 680;
    const H = 268;
    const margin = { top: 24, right: 34, bottom: 42, left: 54 };
    const plotW = W - margin.left - margin.right;
    const plotH = H - margin.top - margin.bottom;

    const vals = points.map((p) => Number(p.value));
    const minBand = bm.refLow != null ? bm.refLow : 0;
    const maxBand = bm.refHigh != null ? bm.refHigh : Math.max(...vals);

    let yMin = Math.min(...vals, bm.refLow != null ? bm.refLow : Math.min(...vals));
    let yMax = Math.max(...vals, bm.refHigh != null ? bm.refHigh : Math.max(...vals));

    // Give breathing room without squashing close trends (like Vitamin B12 inside 200-900)
    const span = Math.max(yMax - yMin, 1);
    if (bm.id === 'vitamin_b12' && Math.max(...vals) < 350) {
      yMin = Math.min(...vals, 180);
      yMax = Math.max(...vals, 290);
    } else if (bm.id === 'ferritin' && Math.max(...vals) < 50) {
      yMin = 0;
      yMax = Math.max(...vals, 30);
    } else {
      yMin = Math.max(0, yMin - span * 0.16);
      yMax = yMax + span * 0.16;
    }
    const ySpan = Math.max(yMax - yMin, 0.1);

    const xPos = (i) =>
      points.length === 1 ? margin.left + plotW / 2 : margin.left + (i / (points.length - 1)) * plotW;
    const yPos = (v) => margin.top + plotH - ((v - yMin) / ySpan) * plotH;

    // Clamped reference band
    const bandTopVal = Math.min(maxBand, yMax);
    const bandBotVal = Math.max(minBand, yMin);
    const bandY = yPos(bandTopVal);
    const bandH = Math.max(0, yPos(bandBotVal) - bandY);

    // Y ticks
    const tickCount = 4;
    let gridSvg = '';
    for (let i = 0; i <= tickCount; i++) {
      const tv = yMin + (i / tickCount) * ySpan;
      const ty = yPos(tv);
      const label = ySpan < 10 ? tv.toFixed(1) : Math.round(tv);
      gridSvg += `
        <line x1="${margin.left}" y1="${ty}" x2="${W - margin.right}" y2="${ty}" stroke="var(--chart-grid)" stroke-width="1" />
        <text x="${margin.left - 10}" y="${ty + 4}" text-anchor="end" font-size="11" fill="var(--text-muted)" font-family="var(--font-mono)">${label}</text>
      `;
    }

    // Baseline mean line
    let baselineSvg = '';
    if (stats && stats.mean != null && points.length >= 2) {
      const by = yPos(stats.mean);
      if (by >= margin.top && by <= margin.top + plotH) {
        baselineSvg = `
          <line x1="${margin.left}" y1="${by}" x2="${W - margin.right}" y2="${by}" stroke="var(--chart-baseline)" stroke-width="1.5" stroke-dasharray="5 4" />
          <text x="${W - margin.right - 2}" y="${by - 6}" text-anchor="end" font-size="10.5" font-weight="600" fill="var(--chart-baseline)" font-family="var(--font-mono)">mean ${stats.mean}</text>
        `;
      }
    }

    // Ref band label
    let refLabelSvg = '';
    if (bandH > 14) {
      refLabelSvg = `<text x="${margin.left + 8}" y="${bandY + 14}" font-size="10.5" fill="var(--ok)" font-weight="600">Lab Ref: ${esc(bm.refText)}</text>`;
    }

    // Polyline
    const linePts = points.map((p, i) => `${xPos(i)},${yPos(Number(p.value))}`).join(' ');

    // Data nodes
    const nodesSvg = points
      .map((p, i) => {
        const cx = xPos(i);
        const cy = yPos(Number(p.value));
        const val = Number(p.value);
        const outLow = bm.refLow != null && val < bm.refLow;
        const outHigh = bm.refHigh != null && val > bm.refHigh;
        const isOut = outLow || outHigh;
        const color = isOut ? 'var(--danger)' : 'var(--chart-line)';
        const labelVal = `${val} ${bm.canonicalUnit}`;
        const labelY = cy < margin.top + 22 ? cy + 19 : cy - 12;

        return `
          <g class="chart-node" data-idx="${i}" style="cursor:pointer;">
            <circle cx="${cx}" cy="${cy}" r="14" fill="transparent" />
            <circle cx="${cx}" cy="${cy}" r="5.5" fill="var(--bg-elevated)" stroke="${color}" stroke-width="2.5" />
            <text x="${cx}" y="${labelY}" text-anchor="middle" font-size="11" font-weight="700" fill="${color}" font-family="var(--font-mono)">${esc(val)}</text>
            <text x="${cx}" y="${H - 14}" text-anchor="middle" font-size="11" fill="var(--text-secondary)">${esc(p.displayDate)}</text>
          </g>
        `;
      })
      .join('');

    container.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" class="chart-svg" role="img" aria-label="${esc(bm.name)} historical chart">
        ${gridSvg}
        ${bandH > 0 ? `<rect x="${margin.left}" y="${bandY}" width="${plotW}" height="${bandH}" fill="var(--chart-band)" rx="3" />` : ''}
        ${refLabelSvg}
        ${baselineSvg}
        ${points.length >= 2 ? `<polyline points="${linePts}" fill="none" stroke="var(--chart-line)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />` : ''}
        ${nodesSvg}
      </svg>
    `;

    container.querySelectorAll('.chart-node').forEach((node) => {
      const idx = Number(node.getAttribute('data-idx'));
      const p = points[idx];
      node.addEventListener('mousemove', (evt) => {
        showTooltip(
          evt,
          `<strong>${esc(bm.name)}</strong><br/>
           <span class="mono">${esc(p.value)} ${esc(p.unit)}</span> · ${esc(p.displayDate)}<br/>
           <span style="opacity:0.85;">${esc(p.lab)}</span><br/>
           <span style="opacity:0.75;">Label: "${esc(p.rawName)}" · ${esc(p.fileName)}</span>`
        );
      });
      node.addEventListener('mouseleave', hideTooltip);
    });
  }

  function renderDumbbellSvg(beforeVal, afterVal, bm) {
    const W = 280;
    const H = 38;
    const pad = 14;
    const usable = W - pad * 2;
    const vals = [beforeVal, afterVal].filter((v) => v != null).map(Number);
    const lowRef = bm.refLow != null ? bm.refLow : 0;
    const highRef = bm.refHigh != null ? bm.refHigh : Math.max(...vals);
    const minV = Math.min(...vals, lowRef) * 0.88;
    const maxV = Math.max(...vals, highRef) * 1.08;
    const span = Math.max(maxV - minV, 1);
    const x = (v) => pad + ((v - minV) / span) * usable;

    const bx1 = x(Math.max(lowRef, minV));
    const bx2 = x(Math.min(highRef, maxV));

    let seg = '';
    if (beforeVal != null && afterVal != null) {
      seg = `<line x1="${x(beforeVal)}" y1="19" x2="${x(afterVal)}" y2="19" stroke="var(--text-muted)" stroke-width="2" />`;
    }
    const dotBefore =
      beforeVal != null
        ? `<circle cx="${x(beforeVal)}" cy="19" r="5" fill="var(--bg-elevated)" stroke="var(--text-secondary)" stroke-width="2" />`
        : '';
    const dotAfter =
      afterVal != null
        ? `<circle cx="${x(afterVal)}" cy="19" r="5.5" fill="var(--primary)" stroke="var(--bg-elevated)" stroke-width="1.5" />`
        : '';

    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:340px;height:38px;display:block;">
        <line x1="${pad}" y1="19" x2="${W - pad}" y2="19" stroke="var(--border-strong)" stroke-width="2" stroke-linecap="round" />
        <rect x="${bx1}" y="13" width="${Math.max(4, bx2 - bx1)}" height="12" rx="4" fill="var(--chart-band)" />
        ${seg}
        ${dotBefore}
        ${dotAfter}
      </svg>
    `;
  }

  return {
    renderTrendChart,
    renderDumbbellSvg
  };
})();
