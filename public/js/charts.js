import { formatSpeed, formatUnitLabel, MPH_TO_KT } from './wind-engine.js';

const MODEL_COLORS = {
  hrrr: '#0c7c92',
  ecmwf: '#d97706',
  gfs: '#2563eb',
  hrdps: '#0f9d8a',
};

function formatHourShort(isoStr) {
  const m = String(isoStr).match(/T(\d{2}):/);
  if (!m) return '';
  const h = Number(m[1]);
  if (h === 0) return '12a';
  if (h === 12) return '12p';
  return h > 12 ? `${h - 12}p` : `${h}a`;
}

/**
 * Render an interactive multi-model SVG wind line chart with an 8 mph foiling baseline.
 */
export function renderMultiModelChart(container, models, unit = 'mph', selectedIndex = 0, onSelectHour = null) {
  if (!container) return;
  const activeModels = (models || []).filter((m) => m.points && m.points.length > 0);
  if (!activeModels.length) {
    container.innerHTML = '<div class="empty-state">Forecast data unavailable.</div>';
    return;
  }

  // Align up to 36 hours starting from current local hour
  const now = Date.now();
  const basePoints = activeModels[0].points;
  let startIdx = basePoints.findIndex((p) => Date.parse(p.time) >= now - 1800_000);
  if (startIdx < 0) startIdx = 0;

  const hoursCount = Math.min(36, basePoints.length - startIdx);
  const times = basePoints.slice(startIdx, startIdx + hoursCount).map((p) => p.time);

  // Determine Y max in mph
  let maxMph = 18;
  for (const model of activeModels) {
    for (const t of times) {
      const pt = model.points.find((p) => p.time === t);
      if (!pt) continue;
      if (pt.windMph != null) maxMph = Math.max(maxMph, pt.windMph);
      if (pt.gustMph != null) maxMph = Math.max(maxMph, pt.gustMph * 0.92);
    }
  }
  maxMph = Math.ceil((maxMph + 3) / 5) * 5;

  const W = 720;
  const H = 224;
  const padL = 38;
  const padR = 14;
  const padT = 16;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xOf = (i) => padL + (hoursCount > 1 ? (i / (hoursCount - 1)) * plotW : plotW / 2);
  const yOf = (mph) => padT + plotH - (Math.min(mph, maxMph) / maxMph) * plotH;

  // Gridlines
  const yTicks = [];
  const step = maxMph <= 25 ? 5 : 10;
  for (let v = 0; v <= maxMph; v += step) yTicks.push(v);

  const baselineY = yOf(8);
  const baselineLabel = unit === 'kt' ? `8 mph (${(8 * MPH_TO_KT).toFixed(1)} kt) foil baseline` : '8 mph foil baseline';

  // Build polylines per model
  const modelPaths = activeModels.map((model) => {
    const color = MODEL_COLORS[model.key] || '#0c7c92';
    const byTime = new Map(model.points.map((p) => [p.time, p]));
    const coords = [];
    for (let i = 0; i < times.length; i++) {
      const pt = byTime.get(times[i]);
      if (pt && pt.windMph != null) {
        coords.push(`${xOf(i).toFixed(1)},${yOf(pt.windMph).toFixed(1)}`);
      }
    }
    if (coords.length < 2) return '';
    return `<polyline fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" points="${coords.join(' ')}" />`;
  });

  // Gust band from primary model (HRRR or first available)
  const primary = activeModels[0];
  const primaryMap = new Map(primary.points.map((p) => [p.time, p]));
  const gustCoords = [];
  for (let i = 0; i < times.length; i++) {
    const pt = primaryMap.get(times[i]);
    if (pt && pt.gustMph != null) {
      gustCoords.push(`${xOf(i).toFixed(1)},${yOf(pt.gustMph).toFixed(1)}`);
    }
  }
  const gustPath =
    gustCoords.length >= 2
      ? `<polyline fill="none" stroke="${MODEL_COLORS[primary.key] || '#0c7c92'}" stroke-width="1.3" stroke-dasharray="4 4" opacity="0.55" points="${gustCoords.join(' ')}" />`
      : '';

  // Selected hour vertical marker
  const clampedSel = Math.max(0, Math.min(selectedIndex, hoursCount - 1));
  const selX = xOf(clampedSel);

  // X-axis tick labels every 4 hours
  const xTicks = [];
  for (let i = 0; i < hoursCount; i += 4) {
    const lbl = formatHourShort(times[i]);
    xTicks.push(
      `<text x="${xOf(i).toFixed(1)}" y="${H - 10}" text-anchor="middle" class="chart-axis-text">${lbl}</text>`
    );
  }

  // Clickable hit columns
  const colW = plotW / Math.max(1, hoursCount);
  const hitRects = times.map((t, i) => {
    const x = xOf(i) - colW / 2;
    return `<rect x="${Math.max(padL, x).toFixed(1)}" y="${padT}" width="${colW.toFixed(1)}" height="${plotH}" fill="transparent" class="chart-hit" data-hour-idx="${i}" />`;
  });

  container.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" class="wind-svg" role="img" aria-label="Multi-model wind forecast chart">
      <!-- Foilable zone shading above 8 mph -->
      <rect x="${padL}" y="${padT}" width="${plotW}" height="${Math.max(0, baselineY - padT).toFixed(1)}" class="chart-foil-zone" />
      <!-- Horizontal gridlines -->
      ${yTicks
        .map((v) => {
          const y = yOf(v).toFixed(1);
          const lbl = formatSpeed(v, unit);
          return `
            <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" class="chart-grid-line" />
            <text x="${padL - 8}" y="${Number(y) + 3.5}" text-anchor="end" class="chart-axis-text">${lbl}</text>
          `;
        })
        .join('')}
      <!-- 8 mph foiling baseline -->
      <line x1="${padL}" y1="${baselineY.toFixed(1)}" x2="${W - padR}" y2="${baselineY.toFixed(1)}" class="chart-baseline-line" />
      <text x="${W - padR - 4}" y="${(baselineY - 5).toFixed(1)}" text-anchor="end" class="chart-baseline-label">${baselineLabel}</text>
      <!-- Selected hour indicator -->
      <line x1="${selX.toFixed(1)}" y1="${padT}" x2="${selX.toFixed(1)}" y2="${H - padB}" class="chart-cursor-line" />
      <!-- Model lines -->
      ${gustPath}
      ${modelPaths.join('')}
      <!-- X axis -->
      ${xTicks.join('')}
      <!-- Unit corner label -->
      <text x="${padL - 8}" y="${padT - 4}" text-anchor="end" class="chart-unit-text">${formatUnitLabel(unit)}</text>
      <!-- Interactive hit columns -->
      ${hitRects.join('')}
    </svg>
    <div class="chart-legend">
      ${activeModels
        .map(
          (m) => `
          <span class="legend-item">
            <span class="legend-swatch" style="background:${MODEL_COLORS[m.key] || '#0c7c92'}"></span>
            <span>${m.name}</span>
          </span>`
        )
        .join('')}
      <span class="legend-item">
        <span class="legend-swatch legend-dashed" style="border-color:${MODEL_COLORS[primary.key] || '#0c7c92'}"></span>
        <span>${primary.shortName} Gusts</span>
      </span>
    </div>
  `;

  if (typeof onSelectHour === 'function') {
    container.querySelectorAll('.chart-hit').forEach((rect) => {
      rect.addEventListener('click', () => {
        onSelectHour(Number(rect.dataset.hourIdx));
      });
    });
  }
}

/**
 * Render the King County Lake Washington Buoy 24-hour sustained + gust wind chart.
 */
export function renderBuoyHistoryChart(container, history = [], unit = 'mph') {
  if (!container) return;
  const pts = (history || []).filter((p) => p.windMph != null);
  if (pts.length < 2) {
    container.innerHTML = '<div class="empty-state">24-hour buoy wind history is currently unavailable.</div>';
    return;
  }

  let maxMph = 18;
  for (const p of pts) {
    maxMph = Math.max(maxMph, p.windMph || 0, p.gustMph || 0);
  }
  maxMph = Math.ceil((maxMph + 3) / 5) * 5;

  const W = 680;
  const H = 190;
  const padL = 36;
  const padR = 12;
  const padT = 14;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xOf = (i) => padL + (i / (pts.length - 1)) * plotW;
  const yOf = (mph) => padT + plotH - (Math.min(mph, maxMph) / maxMph) * plotH;

  const windPts = pts.map((p, i) => `${xOf(i).toFixed(1)},${yOf(p.windMph).toFixed(1)}`);
  const areaPts = [
    `${xOf(0).toFixed(1)},${(padT + plotH).toFixed(1)}`,
    ...windPts,
    `${xOf(pts.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)}`,
  ].join(' ');

  const gustPts = pts
    .map((p, i) => (p.gustMph != null ? `${xOf(i).toFixed(1)},${yOf(p.gustMph).toFixed(1)}` : null))
    .filter(Boolean);

  const baselineY = yOf(8);
  const yTicks = [];
  const step = maxMph <= 25 ? 5 : 10;
  for (let v = 0; v <= maxMph; v += step) yTicks.push(v);

  const labelStep = Math.max(1, Math.floor(pts.length / 5));
  const xLabels = [];
  for (let i = 0; i < pts.length; i += labelStep) {
    const raw = String(pts[i].time || '');
    const short = raw.length > 10 ? raw.slice(-8).replace(/^T/, '') : raw;
    xLabels.push(
      `<text x="${xOf(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" class="chart-axis-text">${short}</text>`
    );
  }

  container.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" class="wind-svg" role="img" aria-label="24 hour Lake Washington buoy wind history">
      <defs>
        <linearGradient id="buoyArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#0c7c92" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="#0c7c92" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      ${yTicks
        .map((v) => {
          const y = yOf(v).toFixed(1);
          return `
            <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" class="chart-grid-line" />
            <text x="${padL - 8}" y="${Number(y) + 3.5}" text-anchor="end" class="chart-axis-text">${formatSpeed(v, unit)}</text>
          `;
        })
        .join('')}
      <line x1="${padL}" y1="${baselineY.toFixed(1)}" x2="${W - padR}" y2="${baselineY.toFixed(1)}" class="chart-baseline-line" />
      <polygon points="${areaPts}" fill="url(#buoyArea)" />
      ${
        gustPts.length >= 2
          ? `<polyline fill="none" stroke="#d97706" stroke-width="1.6" stroke-dasharray="4 3" points="${gustPts.join(' ')}" />`
          : ''
      }
      <polyline fill="none" stroke="#0c7c92" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="${windPts.join(' ')}" />
      ${xLabels.join('')}
      <text x="${padL - 8}" y="${padT - 3}" text-anchor="end" class="chart-unit-text">${formatUnitLabel(unit)}</text>
    </svg>
    <div class="chart-legend">
      <span class="legend-item"><span class="legend-swatch" style="background:#0c7c92"></span><span>Sustained Wind</span></span>
      <span class="legend-item"><span class="legend-swatch legend-dashed" style="border-color:#d97706"></span><span>Gusts</span></span>
      <span class="legend-item"><span class="legend-swatch legend-dashed" style="border-color:#0f9d8a"></span><span>8 mph Foil Baseline</span></span>
    </div>
  `;
}
