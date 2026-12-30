/**
 * LabInsight — Interactive Application Logic
 */
(function () {
  const STORAGE_KEY = 'labinsight_reports_v1';
  const DATA = window.LABINSIGHT_DATA;
  const CHARTS = window.LABINSIGHT_CHARTS;

  let reports = loadReports();
  let selectedTrendBmId = 'vitamin_b12';
  let attachedFileMeta = null;

  function loadReports() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return sortReports(parsed);
      }
    } catch (_) {}
    return sortReports(JSON.parse(JSON.stringify(DATA.INITIAL_REPORTS)));
  }

  function saveReports() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(reports));
    } catch (_) {}
  }

  function sortReports(list) {
    return list.slice().sort((a, b) => a.date.localeCompare(b.date));
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDateDisplay(isoDate) {
    const d = new Date(isoDate + 'T00:00:00');
    if (isNaN(d.getTime())) return isoDate;
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function daysBetween(isoA, isoB) {
    const a = new Date(isoA + 'T00:00:00');
    const b = new Date(isoB + 'T00:00:00');
    return Math.round((b - a) / 86400000);
  }

  function toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2800);
  }

  function evaluateResultStatus(biomarkerId, value, refLow, refHigh) {
    const bm = DATA.BIOMARKERS[biomarkerId];
    if (!bm) {
      return { state: 'normal', label: 'Recorded' };
    }
    if (bm.type === 'qualitative') {
      const low = String(value).trim().toLowerCase();
      const normList = bm.normalValues || ['negative', 'nil', 'absent', 'none'];
      return normList.includes(low)
        ? { state: 'normal', label: 'Normal' }
        : { state: 'abnormal', label: `Flagged: ${value}` };
    }
    const num = Number(value);
    const lo = refLow !== undefined ? refLow : bm.refLow;
    const hi = refHigh !== undefined ? refHigh : bm.refHigh;
    if (lo != null && num < lo) return { state: 'low', label: 'Low' };
    if (hi != null && num > hi) return { state: 'high', label: 'High' };
    return { state: 'normal', label: 'Normal' };
  }

  function getBiomarkerSeries(biomarkerId) {
    const pts = [];
    for (const rpt of reports) {
      const hit = rpt.results.find((r) => r.biomarkerId === biomarkerId);
      if (hit) {
        pts.push({
          reportId: rpt.id,
          date: rpt.date,
          displayDate: rpt.displayDate,
          lab: rpt.lab,
          fileName: rpt.fileName,
          rawName: hit.rawName || DATA.BIOMARKERS[biomarkerId]?.name || biomarkerId,
          value: hit.value,
          unit: hit.unit || '',
          refLow: hit.refLow,
          refHigh: hit.refHigh,
          refText: hit.refText || DATA.BIOMARKERS[biomarkerId]?.refText || '—'
        });
      }
    }
    return pts;
  }

  // INNOVATION 1: Unresolved Abnormality Detection
  function computeAbnormalityTracker() {
    const allIds = Object.keys(DATA.BIOMARKERS);
    const unresolved = [];
    const resolved = [];

    for (const bmId of allIds) {
      const bm = DATA.BIOMARKERS[bmId];
      const series = getBiomarkerSeries(bmId);
      if (!series.length) continue;

      const abnormalEntries = series
        .map((p) => ({
          ...p,
          status: evaluateResultStatus(bmId, p.value, p.refLow, p.refHigh)
        }))
        .filter((p) => p.status.state !== 'normal');

      if (!abnormalEntries.length) continue;

      const latestAbnormal = abnormalEntries[abnormalEntries.length - 1];
      const laterResults = series.filter((p) => p.date > latestAbnormal.date);

      const timeline = reports.map((rpt) => {
        const res = rpt.results.find((r) => r.biomarkerId === bmId);
        if (!res) return { displayDate: rpt.displayDate, text: 'Not tested', kind: 'missing' };
        const st = evaluateResultStatus(bmId, res.value, res.refLow, res.refHigh);
        return {
          displayDate: rpt.displayDate,
          text: `${res.value}${res.unit ? ' ' + res.unit : ''}`,
          kind: st.state === 'normal' ? 'normal' : 'abnormal'
        };
      });

      if (!laterResults.length) {
        const latestOverallReport = reports[reports.length - 1];
        const hasNewerReports = latestOverallReport && latestOverallReport.date > latestAbnormal.date;
        const daysElapsed = latestOverallReport ? daysBetween(latestAbnormal.date, latestOverallReport.date) : 0;

        unresolved.push({
          bm,
          latestAbnormal,
          status: hasNewerReports ? 'unfollowed' : 'active_abnormal',
          headline: hasNewerReports
            ? `No later ${bm.name.toLowerCase()} result found in your uploaded reports.`
            : `Flagged in your most recent uploaded report (${latestAbnormal.displayDate}).`,
          daysElapsed,
          timeline
        });
      } else {
        const newest = laterResults[laterResults.length - 1];
        const st = evaluateResultStatus(bmId, newest.value, newest.refLow, newest.refHigh);
        if (st.state === 'normal') {
          resolved.push({
            bm,
            firstAbnormal: abnormalEntries[0],
            resolvedAt: newest,
            timeline
          });
        } else {
          unresolved.push({
            bm,
            latestAbnormal: newest,
            status: 'persisting',
            headline: `Retested on ${newest.displayDate} and remains outside the laboratory reference range.`,
            daysElapsed: 0,
            timeline
          });
        }
      }
    }

    return { unresolved, resolved };
  }

  // INNOVATION 2: Personal Baseline & Monotonic Trend Detection
  function analyzeTrend(biomarkerId) {
    const bm = DATA.BIOMARKERS[biomarkerId];
    const pts = getBiomarkerSeries(biomarkerId);
    if (!bm || bm.type === 'qualitative' || pts.length === 0) {
      return { bm, pts, stats: null, trendAlert: null };
    }
    const vals = pts.map((p) => Number(p.value));
    const n = vals.length;
    const mean = vals.reduce((a, b) => a + b, 0) / n;
    const variance = vals.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / n;
    const std = Math.sqrt(variance);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const first = vals[0];
    const latest = vals[n - 1];
    const pctChange = first !== 0 ? ((latest - first) / first) * 100 : 0;

    // Detect consecutive monotonic steps
    let decSteps = 0;
    let incSteps = 0;
    for (let i = 1; i < vals.length; i++) {
      if (vals[i] < vals[i - 1]) {
        decSteps++;
        incSteps = 0;
      } else if (vals[i] > vals[i - 1]) {
        incSteps++;
        decSteps = 0;
      }
    }

    const allNormal = pts.every((p) => evaluateResultStatus(biomarkerId, p.value, p.refLow, p.refHigh).state === 'normal');
    let trendAlert = null;

    if (decSteps >= 3 && allNormal) {
      trendAlert = {
        kind: 'warn',
        title: `${n}-Test Consistent Decline Within Reference Range`,
        message: `${bm.name} decreased across ${decSteps + 1} consecutive reports (${first} → ${latest} ${bm.canonicalUnit}, ${pctChange.toFixed(1)}%) even though every reading remained inside the lab reference range (${bm.refText}). Worth discussing with your doctor.`
      };
    } else if (decSteps >= 2 && allNormal && bm.id === 'vitamin_b12') {
      trendAlert = {
        kind: 'warn',
        title: `Steady Decline Observed`,
        message: `${bm.name} has moved downward toward the lower boundary (${bm.refLow} ${bm.canonicalUnit}).`
      };
    } else if (incSteps >= 3 && allNormal) {
      trendAlert = {
        kind: 'ok',
        title: `${n}-Test Consistent Upward Movement`,
        message: `${bm.name} rose steadily across consecutive tests (${first} → ${latest} ${bm.canonicalUnit}, +${pctChange.toFixed(1)}%) within range.`
      };
    } else if (Math.abs(pctChange) >= 20 && n >= 2) {
      trendAlert = {
        kind: pctChange > 0 && (bm.id === 'vitamin_d' || bm.id === 'haemoglobin') ? 'ok' : 'warn',
        title: `Notable Shift from First Measurement (${pctChange > 0 ? '+' : ''}${pctChange.toFixed(1)}%)`,
        message: `${bm.name} shifted from ${first} to ${latest} ${bm.canonicalUnit} between ${pts[0].displayDate} and ${pts[n - 1].displayDate}.`
      };
    }

    return {
      bm,
      pts,
      stats: {
        mean: +mean.toFixed(mean < 10 ? 2 : 1),
        std: +std.toFixed(mean < 10 ? 2 : 1),
        min,
        max,
        latest,
        pctChange: +pctChange.toFixed(1)
      },
      trendAlert
    };
  }

  // Navigation
  function switchView(viewName) {
    document.querySelectorAll('.view-section').forEach((sec) => sec.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach((btn) => btn.classList.remove('active'));

    const target = document.getElementById(`view-${viewName}`);
    if (target) target.classList.add('active');
    const navBtn = document.getElementById(`nav-${viewName}`);
    if (navBtn) navBtn.classList.add('active');

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // RENDER ALL
  function renderAll() {
    const tracker = computeAbnormalityTracker();
    const countEl = document.getElementById('nav-unresolved-count');
    if (countEl) countEl.textContent = tracker.unresolved.length;

    renderOverview(tracker);
    renderCompareSelectors();
    renderCompareTable();
    renderTrendsSidebar();
    renderTrendDetail(selectedTrendBmId);
    renderUnresolvedView(tracker);
    renderInterventionSelectors();
    renderInterventionView();
    renderRecommendations(tracker);
  }

  function renderOverview(tracker) {
    const totalMeasurements = reports.reduce((sum, r) => sum + r.results.length, 0);
    const trendAlerts = Object.keys(DATA.BIOMARKERS).filter((id) => {
      const t = analyzeTrend(id);
      return t.trendAlert && t.trendAlert.kind === 'warn';
    }).length;

    document.getElementById('overview-kpis').innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Linked Reports</div>
        <div class="kpi-value mono">${reports.length}</div>
        <div class="kpi-note">${esc(reports[0].displayDate)} – ${esc(reports[reports.length - 1].displayDate)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Normalized Measurements</div>
        <div class="kpi-value mono">${totalMeasurements}</div>
        <div class="kpi-note">Matched across lab aliases</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Unresolved Findings</div>
        <div class="kpi-value mono" style="color:var(--danger);">${tracker.unresolved.length}</div>
        <div class="kpi-note">Still need follow-up or review</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Subtle Trend Watches</div>
        <div class="kpi-value mono" style="color:var(--warn);">${trendAlerts}</div>
        <div class="kpi-note">Shifts inside normal lab ranges</div>
      </div>
    `;

    // Snapshot list in hero
    const snapshotItems = [];
    for (const u of tracker.unresolved.slice(0, 2)) {
      snapshotItems.push(`
        <div class="snapshot-item" data-jump="unresolved">
          <div>
            <div class="snapshot-item-title">${esc(u.bm.name)}: ${esc(u.latestAbnormal.value)} ${esc(u.latestAbnormal.unit)}</div>
            <div class="snapshot-item-sub">${esc(u.headline)}</div>
          </div>
          <span class="badge badge-danger">${u.status === 'unfollowed' ? 'Unfollowed' : 'Abnormal'}</span>
        </div>
      `);
    }

    const b12 = analyzeTrend('vitamin_b12');
    if (b12.trendAlert) {
      snapshotItems.push(`
        <div class="snapshot-item" data-jump="trends" data-bm="vitamin_b12">
          <div>
            <div class="snapshot-item-title">Vitamin B12: ${b12.pts[0].value} → ${b12.stats.latest} pg/mL</div>
            <div class="snapshot-item-sub">${b12.pts.length}-test decline while inside 200–900 pg/mL range.</div>
          </div>
          <span class="badge badge-warn">Trend Watch</span>
        </div>
      `);
    }

    const vitD = analyzeTrend('vitamin_d');
    if (vitD.pts.length >= 2) {
      snapshotItems.push(`
        <div class="snapshot-item" data-jump="interventions">
          <div>
            <div class="snapshot-item-title">Vitamin D: ${vitD.pts[0].value} → ${vitD.stats.latest} ng/mL</div>
            <div class="snapshot-item-sub">Returned within range after logged D3 course.</div>
          </div>
          <span class="badge badge-ok">Resolved</span>
        </div>
      `);
    }

    const snapEl = document.getElementById('overview-snapshot-list');
    snapEl.innerHTML = snapshotItems.join('');
    snapEl.querySelectorAll('.snapshot-item').forEach((el) => {
      el.addEventListener('click', () => {
        const bm = el.getAttribute('data-bm');
        if (bm) {
          selectedTrendBmId = bm;
          renderTrendsSidebar();
          renderTrendDetail(bm);
        }
        switchView(el.getAttribute('data-jump'));
      });
    });

    // Tech stack grid
    document.getElementById('tech-stack-grid').innerHTML = DATA.TECH_STACK.map(
      (t) => `
      <div class="arch-card">
        <h4>${esc(t.name)}</h4>
        <div class="arch-role">${esc(t.role)}</div>
        <p>${esc(t.desc)}</p>
      </div>`
    ).join('');
  }

  // COMPARE VIEW
  function renderCompareSelectors() {
    const prevSel = document.getElementById('compare-prev');
    const currSel = document.getElementById('compare-curr');
    const prevVal = prevSel.value;
    const currVal = currSel.value;

    const opts = reports
      .map((r) => `<option value="${esc(r.id)}">${esc(r.displayDate)} — ${esc(r.lab)}</option>`)
      .join('');
    prevSel.innerHTML = opts;
    currSel.innerHTML = opts;

    prevSel.value = reports.some((r) => r.id === prevVal) ? prevVal : reports[0].id;
    currSel.value = reports.some((r) => r.id === currVal) ? currVal : reports[reports.length - 1].id;
  }

  function renderCompareTable() {
    const prevId = document.getElementById('compare-prev').value;
    const currId = document.getElementById('compare-curr').value;
    const filter = document.getElementById('compare-filter').value;

    const prevRpt = reports.find((r) => r.id === prevId) || reports[0];
    const currRpt = reports.find((r) => r.id === currId) || reports[reports.length - 1];

    document.getElementById('compare-report-meta').innerHTML = `
      <div class="patient-meta">
        <span><strong>Previous:</strong> ${esc(prevRpt.displayDate)} (${esc(prevRpt.lab)}) · <code>${esc(prevRpt.fileName)}</code></span>
        <span><strong>Current:</strong> ${esc(currRpt.displayDate)} (${esc(currRpt.lab)}) · <code>${esc(currRpt.fileName)}</code></span>
      </div>
      <span class="badge badge-neutral">Demo Profile: Priya Nair</span>
    `;

    const allIds = Object.keys(DATA.BIOMARKERS);
    const rows = [];

    for (const bmId of allIds) {
      const bm = DATA.BIOMARKERS[bmId];
      const pRes = prevRpt.results.find((r) => r.biomarkerId === bmId);
      const cRes = currRpt.results.find((r) => r.biomarkerId === bmId);
      if (!pRes && !cRes) continue;

      if (filter === 'blood' && bm.sampleType !== 'Blood') continue;
      if (filter === 'urine' && bm.sampleType !== 'Urine') continue;

      const pSt = pRes ? evaluateResultStatus(bmId, pRes.value, pRes.refLow, pRes.refHigh) : null;
      const cSt = cRes ? evaluateResultStatus(bmId, cRes.value, cRes.refLow, cRes.refHigh) : null;
      const needsAttention =
        (pSt && pSt.state !== 'normal' && !cRes) ||
        (cSt && cSt.state !== 'normal');

      if (filter === 'attention' && !needsAttention) continue;

      let changeHtml = '<span class="delta-flat">—</span>';
      if (bm.type === 'quantitative' && pRes && cRes) {
        const diff = Number(cRes.value) - Number(pRes.value);
        const sign = diff > 0 ? '+' : '';
        const cls = diff === 0 ? 'delta-flat' : (bm.id === 'ldl' ? (diff < 0 ? 'delta-up' : 'delta-down') : (diff > 0 ? 'delta-up' : 'delta-down'));
        changeHtml = `<span class="mono ${cls}">${sign}${Math.abs(diff) < 10 ? diff.toFixed(1) : Math.round(diff)} ${esc(bm.canonicalUnit)}</span>`;
      } else if (pRes && !cRes && pSt.state !== 'normal') {
        changeHtml = `<span style="font-size:0.78rem;color:var(--danger);font-weight:600;">Not retested</span>`;
      } else if (pRes && !cRes) {
        changeHtml = `<span style="font-size:0.78rem;color:var(--text-muted);">Omitted</span>`;
      } else if (!pRes && cRes) {
        changeHtml = `<span style="font-size:0.78rem;color:var(--text-muted);">New entry</span>`;
      }

      let badgeHtml = '<span class="badge badge-ok">In Range</span>';
      if (cSt && cSt.state !== 'normal') {
        badgeHtml = `<span class="badge badge-danger">${esc(cSt.label)}</span>`;
      } else if (!cRes && pSt && pSt.state !== 'normal') {
        badgeHtml = `<span class="badge badge-danger">Unresolved (${esc(pSt.label)})</span>`;
      } else if (pSt && pSt.state !== 'normal' && cSt && cSt.state === 'normal') {
        badgeHtml = `<span class="badge badge-ok">Resolved</span>`;
      } else if (!cRes) {
        badgeHtml = `<span class="badge badge-neutral">Not in Current</span>`;
      }

      const aliasParts = [];
      if (pRes && pRes.rawName && pRes.rawName !== bm.name) aliasParts.push(`"${pRes.rawName}"`);
      if (cRes && cRes.rawName && cRes.rawName !== bm.name && cRes.rawName !== (pRes && pRes.rawName)) aliasParts.push(`"${cRes.rawName}"`);
      const aliasLine = aliasParts.length ? `Matched alias: ${aliasParts.join(' / ')}` : bm.category;

      rows.push(`
        <tr>
          <td>
            <div class="biomarker-cell">
              <span class="biomarker-name">${esc(bm.name)}</span>
              <span class="biomarker-alias">${esc(aliasLine)}</span>
            </div>
          </td>
          <td class="mono">${pRes ? `${esc(pRes.value)} ${esc(pRes.unit)}` : '<span style="color:var(--text-muted);">Not tested</span>'}</td>
          <td class="mono"><strong>${cRes ? `${esc(cRes.value)} ${esc(cRes.unit)}` : '<span style="color:var(--text-muted);">Not tested</span>'}</strong></td>
          <td class="mono" style="font-size:0.82rem;color:var(--text-secondary);">${esc(bm.refText)}</td>
          <td>${changeHtml}</td>
          <td>${badgeHtml}</td>
          <td>
            <button class="btn btn-ghost btn-sm" data-open-trend="${esc(bmId)}" style="padding:4px 8px;">History →</button>
          </td>
        </tr>
      `);
    }

    // Also include custom extracted biomarkers (e.g., WBC, Platelets, Creatinine, HbA1c)
    const customNames = new Map();
    [...prevRpt.results, ...currRpt.results].forEach((r) => {
      if (r.isCustom || !DATA.BIOMARKERS[r.biomarkerId]) {
        const key = (r.rawName || r.biomarkerId || '').toLowerCase();
        if (key && !customNames.has(key)) customNames.set(key, r.rawName || r.biomarkerId);
      }
    });
    for (const [key, displayName] of customNames.entries()) {
      if (filter === 'attention') continue;
      const pRes = prevRpt.results.find((r) => (r.isCustom || !DATA.BIOMARKERS[r.biomarkerId]) && (r.rawName || r.biomarkerId || '').toLowerCase() === key);
      const cRes = currRpt.results.find((r) => (r.isCustom || !DATA.BIOMARKERS[r.biomarkerId]) && (r.rawName || r.biomarkerId || '').toLowerCase() === key);
      const sample = (cRes || pRes).sampleType || 'Blood';
      if (filter === 'blood' && sample === 'Urine') continue;
      if (filter === 'urine' && sample !== 'Urine') continue;

      let changeHtml = '<span class="delta-flat">—</span>';
      if (pRes && cRes && !isNaN(Number(pRes.value)) && !isNaN(Number(cRes.value))) {
        const diff = Number(cRes.value) - Number(pRes.value);
        const sign = diff > 0 ? '+' : '';
        changeHtml = `<span class="mono delta-flat">${sign}${Math.abs(diff) < 10 ? diff.toFixed(1) : Math.round(diff)} ${esc(cRes.unit || '')}</span>`;
      } else if (!pRes && cRes) {
        changeHtml = `<span style="font-size:0.78rem;color:var(--text-muted);">New entry</span>`;
      }
      rows.push(`
        <tr>
          <td>
            <div class="biomarker-cell">
              <span class="biomarker-name">${esc(displayName)}</span>
              <span class="biomarker-alias">Extracted · Additional parameter</span>
            </div>
          </td>
          <td class="mono">${pRes ? `${esc(pRes.value)} ${esc(pRes.unit || '')}` : '<span style="color:var(--text-muted);">Not tested</span>'}</td>
          <td class="mono"><strong>${cRes ? `${esc(cRes.value)} ${esc(cRes.unit || '')}` : '<span style="color:var(--text-muted);">Not tested</span>'}</strong></td>
          <td class="mono" style="font-size:0.82rem;color:var(--text-secondary);">${esc((cRes || pRes).refText || '—')}</td>
          <td>${changeHtml}</td>
          <td><span class="badge badge-neutral">Recorded</span></td>
          <td style="font-size:0.76rem;color:var(--text-muted);">Custom</td>
        </tr>
      `);
    }

    document.getElementById('compare-tbody').innerHTML =
      rows.length > 0
        ? rows.join('')
        : '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:28px;">No biomarkers match this filter.</td></tr>';

    document.querySelectorAll('[data-open-trend]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedTrendBmId = btn.getAttribute('data-open-trend');
        renderTrendsSidebar();
        renderTrendDetail(selectedTrendBmId);
        switchView('trends');
      });
    });
  }

  // TRENDS VIEW
  function renderTrendsSidebar() {
    const listEl = document.getElementById('trend-biomarker-list');
    listEl.innerHTML = Object.keys(DATA.BIOMARKERS)
      .map((bmId) => {
        const t = analyzeTrend(bmId);
        const pts = getBiomarkerSeries(bmId);
        if (!pts.length) return '';
        const latest = pts[pts.length - 1];
        const st = evaluateResultStatus(bmId, latest.value, latest.refLow, latest.refHigh);

        let badge = '';
        if (st.state !== 'normal') {
          badge = `<span class="badge badge-danger" style="font-size:0.7rem;">${esc(st.label)}</span>`;
        } else if (t.trendAlert && t.trendAlert.kind === 'warn') {
          badge = `<span class="badge badge-warn" style="font-size:0.7rem;">Trend</span>`;
        }

        return `
          <button class="bm-item ${bmId === selectedTrendBmId ? 'active' : ''}" data-bm-id="${esc(bmId)}">
            <span>
              <span class="bm-item-name">${esc(t.bm.name)}</span>
              <span class="bm-item-sub mono">${esc(latest.value)} ${esc(latest.unit)} · ${pts.length} pts</span>
            </span>
            ${badge}
          </button>
        `;
      })
      .join('');

    listEl.querySelectorAll('.bm-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedTrendBmId = btn.getAttribute('data-bm-id');
        renderTrendsSidebar();
        renderTrendDetail(selectedTrendBmId);
      });
    });
  }

  function renderTrendDetail(bmId) {
    const t = analyzeTrend(bmId);
    const bm = t.bm;
    const pts = t.pts;
    if (!bm) return;

    document.getElementById('trend-category').textContent = bm.category;
    document.getElementById('trend-title').textContent = bm.name;
    document.getElementById('trend-summary').textContent = bm.summary;

    const latest = pts[pts.length - 1];
    const latestSt = latest ? evaluateResultStatus(bmId, latest.value, latest.refLow, latest.refHigh) : null;
    document.getElementById('trend-badge-wrap').innerHTML = latestSt
      ? latestSt.state === 'normal'
        ? `<span class="badge badge-ok">Latest: ${esc(latest.value)} ${esc(latest.unit)} (In Range)</span>`
        : `<span class="badge badge-danger">Latest: ${esc(latest.value)} ${esc(latest.unit)} (${esc(latestSt.label)})</span>`
      : '';

    const alertBox = document.getElementById('trend-alert-box');
    if (t.trendAlert) {
      const cls = t.trendAlert.kind === 'warn' ? 'callout-warn' : 'callout-ok';
      alertBox.innerHTML = `<div class="callout ${cls}"><strong>${esc(t.trendAlert.title)}:</strong> ${esc(t.trendAlert.message)}</div>`;
    } else if (bm.id === 'ferritin' && pts.length === 1) {
      alertBox.innerHTML = `<div class="callout callout-danger"><strong>Unresolved Abnormality:</strong> Only one ferritin reading is on file (${esc(pts[0].value)} ${esc(pts[0].unit)} on ${esc(pts[0].displayDate)}). No later ferritin result found in your uploaded reports.</div>`;
    } else {
      alertBox.innerHTML = '';
    }

    CHARTS.renderTrendChart(document.getElementById('trend-chart-container'), pts, bm, t.stats);

    const legendEl = document.getElementById('trend-legend');
    legendEl.style.display = bm.type === 'qualitative' ? 'none' : 'flex';

    const statsEl = document.getElementById('trend-stats');
    if (t.stats) {
      statsEl.style.display = 'grid';
      statsEl.innerHTML = `
        <div class="mini-stat">
          <div class="mini-stat-label">Personal Baseline Mean</div>
          <div class="mini-stat-value mono">${t.stats.mean} ${esc(bm.canonicalUnit)}</div>
        </div>
        <div class="mini-stat">
          <div class="mini-stat-label">Observed Range</div>
          <div class="mini-stat-value mono">${t.stats.min}–${t.stats.max}</div>
        </div>
        <div class="mini-stat">
          <div class="mini-stat-label">Overall Change</div>
          <div class="mini-stat-value mono">${t.stats.pctChange > 0 ? '+' : ''}${t.stats.pctChange}%</div>
        </div>
        <div class="mini-stat">
          <div class="mini-stat-label">Lab Reference</div>
          <div class="mini-stat-value mono" style="font-size:0.88rem;">${esc(bm.refText)}</div>
        </div>
      `;
    } else {
      statsEl.style.display = 'none';
    }

    document.getElementById('trend-history-tbody').innerHTML = pts
      .slice()
      .reverse()
      .map(
        (p) => `
      <tr>
        <td>${esc(p.displayDate)}</td>
        <td><code>${esc(p.rawName)}</code></td>
        <td class="mono"><strong>${esc(p.value)} ${esc(p.unit)}</strong></td>
        <td>${esc(p.lab)}</td>
        <td><code>${esc(p.fileName)}</code></td>
      </tr>`
      )
      .join('');
  }

  // UNRESOLVED VIEW
  function renderUnresolvedView(tracker) {
    const uEl = document.getElementById('unresolved-list');
    if (!tracker.unresolved.length) {
      uEl.innerHTML = `<div class="callout callout-ok"><strong>All clear:</strong> Every previously flagged abnormality has a follow-up measurement within the laboratory reference range.</div>`;
    } else {
      uEl.innerHTML = tracker.unresolved
        .map(
          (item) => `
        <article class="finding-card">
          <div class="finding-top">
            <div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
                <h3 style="margin:0;font-size:1.15rem;">${esc(item.bm.name)}</h3>
                <span class="badge badge-danger">${item.status === 'unfollowed' ? 'No Follow-Up Found' : item.status === 'persisting' ? 'Persisting Abnormal' : 'Flagged in Latest'}</span>
                ${item.daysElapsed > 0 ? `<span class="badge badge-neutral">${item.daysElapsed} days since flagged</span>` : ''}
              </div>
              <p style="margin:0;font-size:0.9rem;color:var(--text-secondary);">${esc(item.headline)}</p>
            </div>
            <div style="text-align:right;">
              <div class="mono" style="font-size:1.2rem;font-weight:750;color:var(--danger);">${esc(item.latestAbnormal.value)} ${esc(item.latestAbnormal.unit)}</div>
              <div style="font-size:0.78rem;color:var(--text-muted);">Ref: ${esc(item.bm.refText)} · ${esc(item.latestAbnormal.displayDate)}</div>
            </div>
          </div>

          <div class="timeline-dots">
            ${item.timeline
              .map(
                (t) => `
              <div class="tl-pill ${t.kind}">
                <div style="font-size:0.7rem;opacity:0.8;">${esc(t.displayDate)}</div>
                <div>${esc(t.text)}</div>
              </div>`
              )
              .join('<span style="color:var(--text-muted);">→</span>')}
          </div>

          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;padding-top:10px;border-top:1px solid var(--border);font-size:0.8rem;color:var(--text-muted);">
            <span>Source: <code>${esc(item.latestAbnormal.fileName)}</code> · ${esc(item.latestAbnormal.lab)}</span>
            <div style="display:flex;gap:8px;">
              <button class="btn btn-secondary btn-sm" data-open-rec="${esc(item.bm.id)}">View Guidance</button>
              <button class="btn btn-primary btn-sm" data-prefill-bm="${esc(item.bm.name)}">Log Retest Result</button>
            </div>
          </div>
        </article>`
        )
        .join('');
    }

    document.getElementById('resolved-list').innerHTML = tracker.resolved.length
      ? tracker.resolved
          .map(
            (r) => `
        <div class="finding-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
            <strong>${esc(r.bm.name)}</strong>
            <span class="badge badge-ok">Returned Within Range</span>
          </div>
          <p style="margin:0;font-size:0.86rem;color:var(--text-secondary);">
            Previously <strong class="mono">${esc(r.firstAbnormal.value)} ${esc(r.firstAbnormal.unit)}</strong> (${esc(r.firstAbnormal.displayDate)}) →
            now <strong class="mono" style="color:var(--ok);">${esc(r.resolvedAt.value)} ${esc(r.resolvedAt.unit)}</strong> (${esc(r.resolvedAt.displayDate)}).
          </p>
          <div style="font-size:0.76rem;color:var(--text-muted);margin-top:8px;">
            Linked source: <code>${esc(r.resolvedAt.fileName)}</code>
          </div>
        </div>`
          )
          .join('')
      : '<div class="callout">No previously flagged findings have resolved yet.</div>';

    uEl.querySelectorAll('[data-open-rec]').forEach((b) =>
      b.addEventListener('click', () => switchView('recommendations'))
    );
    uEl.querySelectorAll('[data-prefill-bm]').forEach((b) =>
      b.addEventListener('click', () => {
        prefillFollowUp(b.getAttribute('data-prefill-bm'));
        switchView('upload');
      })
    );
  }

  // INTERVENTIONS VIEW
  function renderInterventionSelectors() {
    const bSel = document.getElementById('iv-before');
    const aSel = document.getElementById('iv-after');
    const prevB = bSel.value;
    const prevA = aSel.value;

    const opts = reports
      .map((r) => `<option value="${esc(r.id)}">${esc(r.displayDate)} — ${esc(r.lab)}</option>`)
      .join('');
    bSel.innerHTML = opts;
    aSel.innerHTML = opts;

    bSel.value = reports.some((r) => r.id === prevB) ? prevB : reports[0].id;
    aSel.value = reports.some((r) => r.id === prevA) ? prevA : reports[reports.length - 1].id;
  }

  function renderInterventionView() {
    const beforeId = document.getElementById('iv-before').value;
    const afterId = document.getElementById('iv-after').value;
    const beforeRpt = reports.find((r) => r.id === beforeId) || reports[0];
    const afterRpt = reports.find((r) => r.id === afterId) || reports[reports.length - 1];

    // Collect logged interventions between beforeRpt and afterRpt
    const windowReports = reports.filter((r) => r.date > beforeRpt.date && r.date <= afterRpt.date);
    const notesHtml = windowReports.length
      ? windowReports
          .map(
            (r) => `
        <div style="padding:10px 0;border-bottom:1px solid var(--border);font-size:0.86rem;">
          <div style="font-weight:600;margin-bottom:3px;">${esc(r.displayDate)} · ${esc(r.lab)}</div>
          <div style="color:var(--text-secondary);">${esc(r.interventionNote || 'No intervention note logged for this report.')}</div>
          ${(r.interventions || []).length ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;">${r.interventions.map((tag) => `<span class="badge badge-neutral">${esc(tag)}</span>`).join('')}</div>` : ''}
        </div>`
          )
          .join('')
      : '<div style="font-size:0.86rem;color:var(--text-muted);">Choose an earlier "Before" report and a later "After" report to view logged interventions between them.</div>';

    document.getElementById('iv-notes-list').innerHTML = notesHtml;

    let changedCount = 0;
    let resolvedCount = 0;
    let missingCount = 0;
    const rows = [];

    for (const bmId of Object.keys(DATA.BIOMARKERS)) {
      const bm = DATA.BIOMARKERS[bmId];
      if (bm.type !== 'quantitative') continue;
      const bRes = beforeRpt.results.find((r) => r.biomarkerId === bmId);
      const aRes = afterRpt.results.find((r) => r.biomarkerId === bmId);
      if (!bRes && !aRes) continue;

      if (bRes && !aRes) {
        missingCount++;
        rows.push(`
          <div class="iv-row">
            <div>
              <div class="biomarker-name">${esc(bm.name)}</div>
              <div class="biomarker-alias">Ref: ${esc(bm.refText)}</div>
            </div>
            <div style="font-size:0.84rem;color:var(--danger);">Before: <strong class="mono">${esc(bRes.value)} ${esc(bm.canonicalUnit)}</strong> → Not retested in ${esc(afterRpt.displayDate)}</div>
            <div style="text-align:right;"><span class="badge badge-danger">Not Retested</span></div>
          </div>
        `);
        continue;
      }

      const bVal = bRes ? Number(bRes.value) : null;
      const aVal = aRes ? Number(aRes.value) : null;
      const bSt = bRes ? evaluateResultStatus(bmId, bVal, bRes.refLow, bRes.refHigh) : null;
      const aSt = aRes ? evaluateResultStatus(bmId, aVal, aRes.refLow, aRes.refHigh) : null;

      if (bRes && aRes && bVal !== aVal) changedCount++;
      if (bSt && bSt.state !== 'normal' && aSt && aSt.state === 'normal') resolvedCount++;

      let diffStr = '—';
      if (bVal != null && aVal != null) {
        const diff = aVal - bVal;
        diffStr = `${diff > 0 ? '+' : ''}${Math.abs(diff) < 10 ? diff.toFixed(1) : Math.round(diff)} ${bm.canonicalUnit}`;
      }

      rows.push(`
        <div class="iv-row">
          <div>
            <div class="biomarker-name">${esc(bm.name)}</div>
            <div class="biomarker-alias mono">${bVal != null ? bVal : '—'} → ${aVal != null ? aVal : '—'} ${esc(bm.canonicalUnit)}</div>
          </div>
          <div>${CHARTS.renderDumbbellSvg(bVal, aVal, bm)}</div>
          <div style="text-align:right;">
            <div class="mono" style="font-weight:700;font-size:0.88rem;">${esc(diffStr)}</div>
            ${
              bSt && bSt.state !== 'normal' && aSt && aSt.state === 'normal'
                ? '<span class="badge badge-ok" style="margin-top:4px;">Returned In Range</span>'
                : `<span class="biomarker-alias">${aSt ? esc(aSt.label) : ''}</span>`
            }
          </div>
        </div>
      `);
    }

    document.getElementById('iv-summary-stats').innerHTML = `
      <div class="mini-stat">
        <div class="mini-stat-label">Parameters Changed</div>
        <div class="mini-stat-value mono">${changedCount}</div>
      </div>
      <div class="mini-stat">
        <div class="mini-stat-label">Resolved In Range</div>
        <div class="mini-stat-value mono" style="color:var(--ok);">${resolvedCount}</div>
      </div>
      <div class="mini-stat">
        <div class="mini-stat-label">Not Retested</div>
        <div class="mini-stat-value mono" style="color:var(--danger);">${missingCount}</div>
      </div>
    `;

    document.getElementById('iv-comparison-rows').innerHTML = rows.join('');
  }

  const PARSER = window.LABINSIGHT_PARSER;
  let lastPreviewUrl = null;

  // UPLOAD / ADD REPORT FORM
  function initUploadForm() {
    const dl = document.getElementById('biomarker-suggestions');
    dl.innerHTML = Object.values(DATA.BIOMARKERS)
      .map((bm) => `<option value="${esc(bm.name)}"></option>`)
      .join('');

    const dateInput = document.getElementById('rpt-date');
    dateInput.value = '2026-12-20';
    document.getElementById('rpt-lab').value = 'Metropolis Diagnostics';

    const dropzone = document.getElementById('file-dropzone');
    const fileInput = document.getElementById('report-file-input');

    dropzone.addEventListener('click', () => fileInput.click());
    dropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileInput.click();
      }
    });
    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('drag');
    });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('drag'));
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('drag');
      if (e.dataTransfer.files[0]) setAttachedFile(e.dataTransfer.files[0]);
    });
    fileInput.addEventListener('change', () => {
      if (fileInput.files[0]) setAttachedFile(fileInput.files[0]);
    });

    document.getElementById('btn-demo-scan').addEventListener('click', async () => {
      if (!PARSER) return;
      const blob = await PARSER.generateSampleReportBlob();
      const file = new File([blob], 'sample_metropolis_dec2026.png', { type: 'image/png' });
      setAttachedFile(file);
    });

    const pastePanel = document.getElementById('paste-panel');
    document.getElementById('btn-toggle-paste').addEventListener('click', () => {
      pastePanel.style.display = pastePanel.style.display === 'none' ? 'block' : 'none';
    });

    document.getElementById('btn-fill-sample-text').addEventListener('click', () => {
      document.getElementById('paste-raw-text').value = PARSER ? PARSER.SAMPLE_REPORT_TEXT : '';
    });

    document.getElementById('btn-parse-pasted').addEventListener('click', () => {
      const txt = document.getElementById('paste-raw-text').value.trim();
      if (!txt) {
        toast('Paste some lab report text first.');
        return;
      }
      const parsed = PARSER.parseReportText(txt);
      applyParsedReport({ ...parsed, method: 'pasted_text' }, null);
    });

    document.getElementById('add-row-btn').addEventListener('click', () => addEntryRow());
    document.getElementById('load-sample-ferritin-btn').addEventListener('click', () => prefillFollowUp('S. Ferritin'));
    document.getElementById('quick-add-ferritin-btn').addEventListener('click', () => {
      prefillFollowUp('S. Ferritin');
      switchView('upload');
    });

    document.getElementById('reset-demo-btn').addEventListener('click', () => {
      reports = sortReports(JSON.parse(JSON.stringify(DATA.INITIAL_REPORTS)));
      saveReports();
      renderAll();
      toast('Demo dataset reset to original 4 reports.');
    });

    document.getElementById('add-report-form').addEventListener('submit', handleSaveReport);

    // Start with one blank row
    addEntryRow();
  }

  function updateScanProgress(text, pct) {
    const box = document.getElementById('scan-status-box');
    box.style.display = 'block';
    document.getElementById('scan-status-text').textContent = text;
    document.getElementById('scan-status-pct').textContent = `${Math.min(100, Math.max(0, pct))}%`;
    document.getElementById('scan-progress-fill').style.width = `${Math.min(100, Math.max(0, pct))}%`;
  }

  function applyParsedReport(parsed, previewUrl) {
    if (parsed.date) document.getElementById('rpt-date').value = parsed.date;
    if (parsed.lab) document.getElementById('rpt-lab').value = parsed.lab;
    if (parsed.sampleType) {
      const sSel = document.getElementById('rpt-sample');
      if (Array.from(sSel.options).some((o) => o.value === parsed.sampleType)) {
        sSel.value = parsed.sampleType;
      }
    }

    const container = document.getElementById('entry-rows-container');
    if (parsed.readings && parsed.readings.length > 0) {
      container.innerHTML = '';
      parsed.readings.forEach((r) => {
        addEntryRow({
          name: r.rawName || r.name,
          value: r.value,
          unit: r.unit,
          ref: r.ref,
          sampleType: r.sampleType,
          sourceLine: r.sourceLine,
          confidence: r.confidence
        });
      });
    }

    const methodLabels = {
      pdf_text: 'PDF text extraction',
      pdf_ocr: 'Scanned PDF OCR',
      pdf_lite: 'Offline PDF decoder',
      image_ocr: 'Image OCR (Tesseract)',
      pasted_text: 'Pasted text parser'
    };
    const methodLabel = methodLabels[parsed.method] || 'Report parser';
    const count = parsed.readings ? parsed.readings.length : 0;

    updateScanProgress(
      count > 0
        ? `Extracted ${count} reading${count === 1 ? '' : 's'} via ${methodLabel}`
        : `Read text via ${methodLabel} — no known biomarkers matched`,
      100
    );

    const thumbHtml = previewUrl
      ? `<img src="${esc(previewUrl)}" alt="Uploaded lab report preview" class="scan-thumb" />`
      : '';

    const summaryMeta = [
      parsed.lab ? `<strong>Lab:</strong> ${esc(parsed.lab)}` : '',
      parsed.date ? `<strong>Date:</strong> ${esc(parsed.date)}` : '',
      parsed.sampleType ? `<strong>Sample:</strong> ${esc(parsed.sampleType)}` : ''
    ].filter(Boolean).join(' · ');

    const chipsHtml = count > 0
      ? `<div class="extracted-chips">${parsed.readings.map((r) =>
          `<span class="extracted-chip">${esc(r.name)}: <strong>${esc(r.value)}${r.unit ? ' ' + esc(r.unit) : ''}</strong></span>`
        ).join('')}</div>`
      : '';

    const rawOpenAttr = count === 0 ? 'open' : '';

    const resArea = document.getElementById('scan-result-area');
    resArea.innerHTML = `
      <div class="scan-preview-row">
        ${thumbHtml}
        <div style="flex:1;min-width:190px;font-size:0.8rem;color:var(--text-secondary);">
          ${summaryMeta ? `<div style="margin-bottom:4px;">${summaryMeta}</div>` : ''}
          ${chipsHtml}
          <div>
            ${count > 0
              ? 'Values have been auto-filled below. <strong>Please review against your original report</strong> before saving (especially OCR decimals).'
              : 'No biomarker rows matched automatically. Check the raw text extracted below — you can copy values from it or paste cleaner text from Google Lens / Apple Live Text.'}
          </div>
          <details class="raw-ocr-drawer" ${rawOpenAttr}>
            <summary>Inspect raw extracted text (${(parsed.rawText || '').trim().length} chars)</summary>
            <pre class="raw-ocr-pre">${esc(parsed.rawText || '(No readable text detected in this image. Try a clearer, brighter photo cropped closely to the test table.)')}</pre>
          </details>
        </div>
      </div>
    `;

    if (count > 0) {
      toast(`Auto-filled ${count} reading${count === 1 ? '' : 's'} — please review before saving.`);
      setTimeout(() => {
        const rowsBox = document.getElementById('entry-rows-container');
        if (rowsBox) rowsBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 150);
    } else {
      toast('Text read, but no biomarker rows matched — inspect raw text.');
    }
  }

  async function setAttachedFile(file) {
    if (lastPreviewUrl) {
      URL.revokeObjectURL(lastPreviewUrl);
      lastPreviewUrl = null;
    }

    attachedFileMeta = {
      name: file.name,
      size: `${Math.max(1, Math.round(file.size / 1024))} KB`
    };
    document.getElementById('selected-file-label').innerHTML =
      `Attached locally: <strong>${esc(file.name)}</strong> (${esc(attachedFileMeta.size)}) — scanning automatically…`;

    const isImg = file.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif|heic|heif)$/i.test(file.name);
    if (isImg) lastPreviewUrl = URL.createObjectURL(file);

    document.getElementById('scan-result-area').innerHTML = isImg
      ? `<div class="scan-preview-row"><img src="${esc(lastPreviewUrl)}" alt="Uploaded lab report preview" class="scan-thumb" /><div style="flex:1;font-size:0.8rem;color:var(--text-muted);">Scanning image locally in your browser. First run loads the OCR model (~10–20 seconds).</div></div>`
      : '';
    updateScanProgress('Starting automatic extraction…', 6);

    const fileInput = document.getElementById('report-file-input');
    if (fileInput) fileInput.value = '';

    if (!PARSER) return;

    try {
      const parsed = await PARSER.extractFromFile(file, (msg, pct) => updateScanProgress(msg, pct));
      document.getElementById('selected-file-label').innerHTML =
        `Attached locally: <strong>${esc(file.name)}</strong> (${esc(attachedFileMeta.size)})`;
      applyParsedReport(parsed, lastPreviewUrl);
    } catch (err) {
      console.error('Auto-extract failed:', err);
      document.getElementById('selected-file-label').innerHTML =
        `Attached locally: <strong>${esc(file.name)}</strong> (${esc(attachedFileMeta.size)})`;
      updateScanProgress('Automatic scan could not complete', 100);
      const thumbHtml = lastPreviewUrl
        ? `<img src="${esc(lastPreviewUrl)}" alt="Uploaded lab report preview" class="scan-thumb" />`
        : '';
      document.getElementById('scan-result-area').innerHTML = `
        <div class="scan-preview-row">
          ${thumbHtml}
          <div class="callout callout-warn" style="flex:1;min-width:190px;font-size:0.8rem;">
            ${esc(err.message || 'Could not extract readings from this file.')}
            <div style="margin-top:6px;">Tip: If you are offline or using an unsupported photo format (like HEIC), convert to JPG/PNG or click <strong>Paste Report Text Instead</strong>.</div>
          </div>
        </div>
      `;
      toast('Could not auto-read file — check message below the upload box.');
    }
  }

  function addEntryRow(prefill = {}) {
    const container = document.getElementById('entry-rows-container');
    const row = document.createElement('div');
    row.className = 'entry-row';
    row.innerHTML = `
      <div class="field">
        <label>Test Name (aliases accepted)</label>
        <input type="text" class="e-name" list="biomarker-suggestions" placeholder="e.g., Hgb, S. Ferritin" value="${esc(prefill.name || '')}" />
      </div>
      <div class="field">
        <label>Result</label>
        <input type="text" class="e-val" placeholder="e.g., 42 or Trace" value="${esc(prefill.value || '')}" />
      </div>
      <div class="field">
        <label>Unit</label>
        <input type="text" class="e-unit" placeholder="e.g., ng/mL" value="${esc(prefill.unit || '')}" />
      </div>
      <div class="field">
        <label>Ref. Range</label>
        <input type="text" class="e-ref" placeholder="Auto or custom" value="${esc(prefill.ref || '')}" />
      </div>
      <div class="field" style="justify-content:flex-end;">
        <label>&nbsp;</label>
        <button type="button" class="icon-btn e-del" title="Remove row" aria-label="Remove row">×</button>
      </div>
      <div class="entry-feedback"></div>
    `;
    container.appendChild(row);

    const nameEl = row.querySelector('.e-name');
    const valEl = row.querySelector('.e-val');
    const unitEl = row.querySelector('.e-unit');
    const refEl = row.querySelector('.e-ref');
    const fbEl = row.querySelector('.entry-feedback');

    function validateRow() {
      const rawName = nameEl.value.trim();
      const rawVal = valEl.value.trim();
      const rawUnit = unitEl.value.trim();
      const sourceNote = prefill.sourceLine
        ? `<div class="entry-source-line">Auto-read (${prefill.confidence === 'high' ? 'high match' : 'check value'}): "${esc(prefill.sourceLine)}"</div>`
        : '';

      if (!rawName) {
        fbEl.innerHTML = sourceNote;
        return { valid: false };
      }

      const match = DATA.resolveBiomarker(rawName);
      if (!match) {
        fbEl.innerHTML = `<span class="badge badge-neutral">Additional parameter (saved as custom)</span>${sourceNote}`;
        return {
          valid: rawVal !== '',
          custom: true,
          rawName,
          value: isNaN(Number(rawVal)) ? rawVal : Number(rawVal),
          unit: rawUnit,
          refText: refEl.value.trim(),
          sampleType: prefill.sampleType || 'Blood'
        };
      }

      const bm = match.biomarker;
      if (!refEl.value.trim()) refEl.placeholder = bm.refText;
      if (!unitEl.value.trim() && bm.canonicalUnit) unitEl.placeholder = bm.canonicalUnit;

      const aliasBadge = match.isExact
        ? `<span class="badge badge-ok">Recognized: ${esc(bm.name)}</span>`
        : `<span class="badge badge-ok">Alias matched: "${esc(rawName)}" → ${esc(bm.name)}</span>`;

      if (!rawVal) {
        fbEl.innerHTML = aliasBadge + sourceNote;
        return { valid: false };
      }

      const unitCheck = DATA.verifyUnit(bm.id, rawVal, rawUnit);
      if (unitCheck.status === 'ok') {
        fbEl.innerHTML = `${aliasBadge} <span class="badge badge-neutral">Unit verified (${esc(bm.canonicalUnit || 'Qualitative')})</span>${sourceNote}`;
        return { valid: true, bm, rawName, value: unitCheck.normalizedValue, unit: unitCheck.normalizedUnit };
      }
      if (unitCheck.status === 'convertible') {
        fbEl.innerHTML = `
          ${aliasBadge}
          <span class="badge badge-warn">${esc(unitCheck.message)}</span>
          <button type="button" class="btn btn-secondary btn-sm apply-conv" style="padding:3px 8px;font-size:0.74rem;">Convert to ${unitCheck.normalizedValue} ${esc(unitCheck.normalizedUnit)}</button>
          ${sourceNote}
        `;
        fbEl.querySelector('.apply-conv').addEventListener('click', () => {
          valEl.value = unitCheck.normalizedValue;
          unitEl.value = unitCheck.normalizedUnit;
          validateRow();
          toast(`Converted to ${unitCheck.normalizedValue} ${unitCheck.normalizedUnit}`);
        });
        return { valid: true, bm, rawName, value: unitCheck.normalizedValue, unit: unitCheck.normalizedUnit };
      }

      fbEl.innerHTML = `${aliasBadge} <span class="badge badge-danger">${esc(unitCheck.message)}</span>${sourceNote}`;
      return { valid: false, blocked: true };
    }

    row._validate = validateRow;
    [nameEl, valEl, unitEl].forEach((el) => el.addEventListener('input', validateRow));
    row.querySelector('.e-del').addEventListener('click', () => row.remove());
    validateRow();
  }

  function prefillFollowUp(name) {
    const container = document.getElementById('entry-rows-container');
    container.innerHTML = '';
    const bmMatch = DATA.resolveBiomarker(name);
    if (bmMatch && bmMatch.biomarker.id === 'ferritin') {
      addEntryRow({ name: 'S. Ferritin', value: '38.6', unit: 'ng/mL', ref: '15.0–150.0 ng/mL' });
      addEntryRow({ name: 'Hgb', value: '132', unit: 'g/L', ref: '12.0–15.5 g/dL' });
      document.getElementById('rpt-intervention').value = 'Doctor-prescribed iron supplementation for 8 weeks alongside daily vitamin C pairing.';
      toast('Prefilled follow-up Ferritin (resolves Jan alert!) + Hemoglobin in g/L to demo unit safeguard.');
    } else {
      addEntryRow({ name: name || 'Vitamin B12', value: '', unit: bmMatch ? bmMatch.biomarker.canonicalUnit : '' });
    }
  }

  function handleSaveReport(e) {
    e.preventDefault();
    const date = document.getElementById('rpt-date').value;
    const lab = document.getElementById('rpt-lab').value.trim();
    const sampleType = document.getElementById('rpt-sample').value;
    const interventionNote = document.getElementById('rpt-intervention').value.trim();

    if (!date || !lab) {
      toast('Please provide collection date and laboratory name.');
      return;
    }

    const rows = Array.from(document.querySelectorAll('#entry-rows-container .entry-row'));
    const results = [];
    for (const row of rows) {
      const check = row._validate();
      if (check.blocked) {
        toast('Please resolve incompatible unit warning before saving.');
        return;
      }
      if (check.valid && check.bm) {
        results.push({
          biomarkerId: check.bm.id,
          rawName: check.rawName,
          value: check.value,
          unit: check.unit,
          refLow: check.bm.refLow,
          refHigh: check.bm.refHigh,
          refText: check.bm.refText
        });
      } else if (check.valid && check.custom) {
        results.push({
          biomarkerId: `custom_${check.rawName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
          rawName: check.rawName,
          value: check.value,
          unit: check.unit,
          refText: check.refText || '—',
          sampleType: check.sampleType || sampleType,
          isCustom: true
        });
      }
    }

    if (!results.length) {
      toast('Add at least one biomarker measurement to save.');
      return;
    }

    const id = `RPT-${date.slice(0, 7)}-${Math.floor(10 + Math.random() * 89)}`;
    reports.push({
      id,
      date,
      displayDate: formatDateDisplay(date),
      lab,
      sampleType,
      fileName: attachedFileMeta ? attachedFileMeta.name : `${date}_manual_entry.pdf`,
      fileSize: attachedFileMeta ? attachedFileMeta.size : 'Manual',
      interventionNote: interventionNote || 'No intervention note entered.',
      interventions: interventionNote ? ['Patient-logged intervention'] : [],
      results
    });

    reports = sortReports(reports);
    saveReports();
    renderAll();

    attachedFileMeta = null;
    if (lastPreviewUrl) {
      URL.revokeObjectURL(lastPreviewUrl);
      lastPreviewUrl = null;
    }
    document.getElementById('report-file-input').value = '';
    document.getElementById('scan-status-box').style.display = 'none';
    document.getElementById('scan-result-area').innerHTML = '';
    document.getElementById('selected-file-label').textContent = 'Supports digital PDFs (pdf.js), scanned PDFs & JPG/PNG photos (Tesseract OCR) · Processed locally';
    document.getElementById('entry-rows-container').innerHTML = '';
    addEntryRow();
    toast(`Saved ${id} with ${results.length} measurement(s) — analysis updated!`);
    switchView('unresolved');
  }

  // RECOMMENDATIONS & SUMMARY
  function renderRecommendations(tracker) {
    const recKeys = ['ferritin_low', 'vitamin_b12_trend', 'urine_ketones_trace', 'haemoglobin_low', 'vitamin_d_resolved', 'ldl_resolved'];
    const unresolvedIds = new Set(tracker.unresolved.map((u) => u.bm.id));

    document.getElementById('recommendations-list').innerHTML = recKeys
      .map((key) => {
        const rec = DATA.RECOMMENDATIONS[key];
        const isResolvedFerritin = key === 'ferritin_low' && !unresolvedIds.has('ferritin');
        const badgeCls = isResolvedFerritin
          ? 'badge-ok'
          : rec.severity === 'attention'
          ? 'badge-danger'
          : rec.severity === 'watch'
          ? 'badge-warn'
          : 'badge-ok';
        const triggerText = isResolvedFerritin ? 'Resolved in Newer Report' : rec.trigger;

        return `
        <article class="rec-card">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:10px;">
            <div>
              <h3 style="margin:0 0 4px;font-size:1.12rem;">${esc(rec.title)}</h3>
              <p style="margin:0;font-size:0.89rem;color:var(--text-secondary);max-width:78ch;">${esc(rec.explanation)}</p>
            </div>
            <span class="badge ${badgeCls}">${esc(triggerText)}</span>
          </div>

          <div class="rec-grid">
            <div class="rec-col">
              <h4>Dietary &amp; Food Sources</h4>
              <ul>${rec.dietary.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>
            </div>
            <div class="rec-col">
              <h4>Precautions</h4>
              <ul>${rec.precautions.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>
            </div>
            <div class="rec-col">
              <h4>Questions for Your Doctor</h4>
              <ul>${rec.questions.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>
            </div>
          </div>

          <div class="ref-links">
            <strong style="color:var(--text-muted);">References:</strong>
            ${rec.references.map((ref) => `<a href="${esc(ref.url)}" target="_blank" rel="noopener noreferrer">${esc(ref.label)} ↗</a>`).join('')}
          </div>
        </article>`;
      })
      .join('');

    document.getElementById('archive-tbody').innerHTML = reports
      .map(
        (r) => `
      <tr>
        <td class="mono">${esc(r.id)}</td>
        <td>${esc(r.displayDate)}</td>
        <td>${esc(r.lab)}</td>
        <td>${esc(r.sampleType)}</td>
        <td class="mono">${r.results.length}</td>
        <td><code>${esc(r.fileName)}</code></td>
      </tr>`
      )
      .join('');
  }

  function exportCsv() {
    const lines = ['Report ID,Date,Laboratory,Sample Type,Biomarker,Raw Label,Value,Unit,Reference Range,Source File'];
    for (const r of reports) {
      for (const m of r.results) {
        const bm = DATA.BIOMARKERS[m.biomarkerId];
        const row = [
          r.id, r.date, r.lab, r.sampleType,
          bm ? bm.name : m.biomarkerId, m.rawName, m.value, m.unit, m.refText || (bm ? bm.refText : ''), r.fileName
        ].map((v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`);
        lines.push(row.join(','));
      }
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'labinsight_export.csv';
    a.click();
    URL.revokeObjectURL(url);
    toast('Exported labinsight_export.csv');
  }

  // Theme Toggle
  function initTheme() {
    const saved = localStorage.getItem('labinsight_theme');
    if (saved === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
    document.getElementById('theme-toggle').addEventListener('click', () => {
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      document.documentElement.setAttribute('data-theme', isDark ? 'light' : 'dark');
      localStorage.setItem('labinsight_theme', isDark ? 'light' : 'dark');
    });
  }

  // Boot
  document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    document.querySelectorAll('[data-view]').forEach((el) => {
      el.addEventListener('click', () => switchView(el.getAttribute('data-view')));
    });

    document.getElementById('compare-prev').addEventListener('change', renderCompareTable);
    document.getElementById('compare-curr').addEventListener('change', renderCompareTable);
    document.getElementById('compare-filter').addEventListener('change', renderCompareTable);

    document.getElementById('iv-before').addEventListener('change', renderInterventionView);
    document.getElementById('iv-after').addEventListener('change', renderInterventionView);

    document.getElementById('print-summary-btn').addEventListener('click', () => {
      switchView('recommendations');
      setTimeout(() => window.print(), 150);
    });
    document.getElementById('export-csv-btn').addEventListener('click', exportCsv);

    initUploadForm();
    renderAll();
  });
})();
