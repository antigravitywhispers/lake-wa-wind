import {
  formatSpeed,
  formatUnitLabel,
  degToCardinal,
  windFlowRotationDeg,
  classifyWindTier,
  findClosestHistoryPoint,
  MPH_TO_KT,
  MPH_TO_KPH,
} from './wind-engine.js';

export const MODEL_COLORS = {
  hrrr: '#0c7c92',
  ecmwf: '#d97706',
  gfs: '#2563eb',
  hrdps: '#0f9d8a',
};

const TIER_BANDS = [
  { key: 'baseline', min: 8, max: 11.5, label: 'Foilable', fill: 'var(--wind-baseline)', opacity: 0.09 },
  { key: 'prime', min: 11.5, max: 16, label: 'Prime', fill: 'var(--wind-prime)', opacity: 0.10 },
  { key: 'lit', min: 16, max: 22, label: 'Lit', fill: 'var(--wind-lit)', opacity: 0.11 },
  { key: 'storm', min: 22, max: 60, label: 'Nuking', fill: 'var(--wind-storm)', opacity: 0.11 },
];

const TIER_HEX = {
  calm: '#64748b',
  marginal: '#0f9d8a',
  baseline: '#0f9d8a',
  prime: '#0284c7',
  lit: '#d97706',
  storm: '#dc2626',
  unknown: '#64748b',
};

function formatHourShort(isoStr) {
  const m = String(isoStr).match(/T(\d{2}):/);
  if (!m) return '';
  const h = Number(m[1]);
  if (h === 0) return '12a';
  if (h === 12) return '12p';
  return h > 12 ? `${h - 12}p` : `${h}a`;
}

function formatDayShortFromIso(isoStr) {
  const m = String(isoStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const wd = d.toLocaleDateString('en-US', { weekday: 'short' });
  return `${wd} ${d.getDate()}`;
}

/**
 * Render the Windy-style 10-day "at a glance" consensus wind strength bar with clickable day headers
 * and an interactive sliding viewport thumb that pans the 36-hour detail chart below.
 */
export function renderConsensusHorizonBar(
  container,
  horizon,
  windowStartIdx = 0,
  windowHours = 36,
  selectedGlobalIdx = 0,
  unit = 'mph',
  onPan = null
) {
  if (!container) return;
  const hours = horizon?.hours || [];
  const days = horizon?.days || [];
  if (!hours.length || !days.length) {
    container.innerHTML = '';
    return;
  }

  const total = hours.length;
  const maxStart = Math.max(0, total - windowHours);
  const clampedStart = Math.max(0, Math.min(windowStartIdx, maxStart));
  const clampedSel = Math.max(0, Math.min(selectedGlobalIdx, total - 1));
  const selectedDayKey = hours[clampedSel]?.dateKey;

  // Build crisp continuous CSS linear-gradient from hourly consensus colors
  const denom = Math.max(1, total - 1);
  const gradientStops = hours
    .map((h, i) => `${h.colorHex} ${((i / denom) * 100).toFixed(2)}%`)
    .join(', ');

  // Proportional day divider ticks
  const dayDividers = days
    .slice(1)
    .map((d) => {
      const pct = ((d.startIdx / Math.max(1, total)) * 100).toFixed(2);
      return `<span class="horizon-day-tick" style="left:${pct}%"></span>`;
    })
    .join('');

  const thumbLeftPct = (clampedStart / Math.max(1, total)) * 100;
  const thumbWidthPct = Math.min(100 - thumbLeftPct, (Math.min(windowHours, total) / Math.max(1, total)) * 100);
  const cursorPct = (clampedSel / Math.max(1, total - 1)) * 100;
  const unitLbl = formatUnitLabel(unit);

  const dayBtnsHtml = days
    .map((d, idx) => {
      const isSelected = d.dateKey === selectedDayKey;
      const peakStr = `${formatSpeed(d.peakWindMph, unit, 0)} ${unitLbl}`;
      return `
        <button
          type="button"
          class="horizon-day-btn ${d.isFoilable ? 'foilable' : 'calm'} ${isSelected ? 'active' : ''}"
          data-horizon-day="${idx}"
          title="${d.weekdayShort} ${d.monthShort} ${d.dayNum} · Peak consensus ${peakStr}"
        >
          <span class="horizon-day-wd">${d.weekdayShort}</span>
          <span class="horizon-day-num mono">${d.dayNum}</span>
        </button>
      `;
    })
    .join('');

  const scaleMarks = [
    { mph: 0, label: formatSpeed(0, unit, 0), hex: '#46698a' },
    { mph: 8, label: `${formatSpeed(8, unit, 0)} Foil`, hex: '#2cb9cc' },
    { mph: 12, label: `${formatSpeed(12, unit, 0)} Prime`, hex: '#22cc6c' },
    { mph: 18, label: `${formatSpeed(18, unit, 0)} Lit`, hex: '#c8dd20' },
    { mph: 25, label: `${formatSpeed(25, unit, 0)}+`, hex: '#f7941d' },
  ];

  container.innerHTML = `
    <div class="horizon-top-row">
      <div class="horizon-days" style="grid-template-columns: repeat(${days.length}, minmax(0, 1fr));">
        ${dayBtnsHtml}
      </div>
    </div>
    <div
      class="horizon-bar-track"
      role="slider"
      tabindex="0"
      aria-label="Scrub across ${days.length}-day consensus wind forecast"
      aria-valuemin="0"
      aria-valuemax="${total - 1}"
      aria-valuenow="${clampedSel}"
    >
      <div class="horizon-bar-fill" style="background: linear-gradient(90deg, ${gradientStops});">
        ${dayDividers}
      </div>
      <div
        class="horizon-thumb"
        style="left:${thumbLeftPct.toFixed(2)}%; width:${Math.max(8, thumbWidthPct).toFixed(2)}%;"
        title="Active ${Math.min(windowHours, total)}h detail window"
      ></div>
      <div
        class="horizon-cursor-ring"
        style="left:${Math.max(1.5, Math.min(98.5, cursorPct)).toFixed(2)}%;"
        aria-hidden="true"
      ></div>
    </div>
    <div class="horizon-scale-row">
      <div class="horizon-scale-pills">
        ${scaleMarks
          .map(
            (m) =>
              `<span class="horizon-scale-item"><span class="horizon-scale-dot" style="background:${m.hex}"></span>${m.label}</span>`
          )
          .join('')}
        <span class="horizon-scale-unit mono">(${unitLbl})</span>
      </div>
      ${
        clampedStart > 0
          ? '<button type="button" class="horizon-now-btn" data-horizon-reset="1">← Back to Now</button>'
          : '<span class="horizon-drag-hint">Tap day or scrub bar</span>'
      }
    </div>
  `;

  if (typeof onPan !== 'function') return;

  container.querySelectorAll('[data-horizon-day]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const d = days[Number(btn.dataset.horizonDay)];
      if (!d) return;
      // Show the selected day cleanly inside the 36h chart, focusing on its peak or midday hour
      const targetFocus = d.peakIdx ?? d.startIdx;
      const newStart = Math.max(0, Math.min(maxStart, d.startIdx));
      onPan(newStart, targetFocus);
    });
  });

  const resetBtn = container.querySelector('[data-horizon-reset]');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => onPan(0, 0));
  }

  const track = container.querySelector('.horizon-bar-track');
  if (track) {
    const scrubToClientX = (clientX) => {
      const rect = track.getBoundingClientRect();
      if (!rect.width) return;
      const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const targetIdx = Math.round(frac * (total - 1));
      const newStart = Math.max(0, Math.min(maxStart, targetIdx - Math.floor(windowHours / 3)));
      onPan(newStart, targetIdx);
    };

    let dragging = false;
    track.addEventListener('pointerdown', (e) => {
      dragging = true;
      track.setPointerCapture?.(e.pointerId);
      scrubToClientX(e.clientX);
    });
    track.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      scrubToClientX(e.clientX);
    });
    const endDrag = () => {
      dragging = false;
    };
    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);
    track.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        const nextIdx = Math.min(total - 1, clampedSel + 6);
        const newStart = Math.max(0, Math.min(maxStart, nextIdx - Math.floor(windowHours / 3)));
        onPan(newStart, nextIdx);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const prevIdx = Math.max(0, clampedSel - 6);
        const newStart = Math.max(0, Math.min(maxStart, prevIdx - Math.floor(windowHours / 3)));
        onPan(newStart, prevIdx);
      }
    });
  }
}

/**
 * Render an interactive multi-model SVG wind line chart with horizontal wind-rating bands
 * (Foilable / Prime / Lit / Nuking), vertical W1/W2 window highlights, and dotted gust curves for all models.
 */
export function renderMultiModelChart(
  container,
  models,
  unit = 'mph',
  selectedIndex = 0,
  onSelectHour = null,
  windows = [],
  onSelectWindow = null,
  timesOverride = null
) {
  if (!container) return;
  const activeModels = (models || []).filter((m) => m.points && m.points.length > 0);
  if (!activeModels.length) {
    container.innerHTML = '<div class="empty-state">Forecast data unavailable.</div>';
    return;
  }

  let times;
  if (Array.isArray(timesOverride) && timesOverride.length > 0) {
    times = timesOverride;
  } else {
    const now = Date.now();
    // Pick longest available model for base axis so mixed 48h/240h horizons never truncate early
    const baseModel = [...activeModels].sort((a, b) => b.points.length - a.points.length)[0];
    const basePoints = baseModel.points;
    let startIdx = basePoints.findIndex((p) => Date.parse(p.time) >= now - 1800_000);
    if (startIdx < 0) startIdx = 0;
    const count = Math.min(36, basePoints.length - startIdx);
    times = basePoints.slice(startIdx, startIdx + count).map((p) => p.time);
  }
  const hoursCount = times.length;
  if (!hoursCount) {
    container.innerHTML = '<div class="empty-state">No forecast points in selected window.</div>';
    return;
  }

  let maxMph = 18;
  for (const model of activeModels) {
    for (const t of times) {
      const pt = model.points.find((p) => p.time === t);
      if (!pt) continue;
      if (pt.windMph != null) maxMph = Math.max(maxMph, pt.windMph);
      if (pt.gustMph != null) maxMph = Math.max(maxMph, pt.gustMph);
    }
  }
  maxMph = Math.ceil((maxMph + 3) / 5) * 5;

  const W = 720;
  const H = 248;
  const padL = 38;
  const padR = 56;
  const padT = 28;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xOf = (i) => padL + (hoursCount > 1 ? (i / (hoursCount - 1)) * plotW : plotW / 2);
  const yOf = (mph) => padT + plotH - (Math.min(mph, maxMph) / maxMph) * plotH;

  // Horizontal wind-rating zone bands matching the table/window tiers, with labels in the right gutter
  const ratingBandsSvg = TIER_BANDS.map((band) => {
    if (band.min >= maxMph) return '';
    const topMph = Math.min(band.max, maxMph);
    const yTop = yOf(topMph);
    const yBot = yOf(band.min);
    const h = Math.max(0, yBot - yTop);
    if (h < 2) return '';
    const showLabel = h >= 13;
    const midY = (yTop + yBot) / 2 + 3;
    return `
      <rect x="${padL}" y="${yTop.toFixed(1)}" width="${plotW}" height="${h.toFixed(1)}" fill="${band.fill}" opacity="${band.opacity}" />
      ${
        showLabel
          ? `<text x="${(W - padR + 6).toFixed(1)}" y="${midY.toFixed(1)}" text-anchor="start" fill="${band.fill}" class="chart-tier-label">${band.label}</text>`
          : ''
      }
    `;
  }).join('');

  const clampedSel = Math.max(0, Math.min(selectedIndex, hoursCount - 1));
  const chartStartTs = Date.parse(times[0]);
  const chartEndTs = Date.parse(times[hoursCount - 1]);

  // Vertical highlight brackets + clickable W1/W2 chips linked to the windows section below
  const windowHighlightsList = [];
  const windowChipsList = [];
  (windows || []).forEach((win, idx) => {
    const wStartTs = Date.parse(win.start);
    const wEndTs = Date.parse(win.end);
    if (Number.isNaN(wStartTs) || Number.isNaN(wEndTs)) return;
    if (wEndTs < chartStartTs || wStartTs > chartEndTs) return;
    const sIdx = times.indexOf(win.start);
    const eIdx = times.indexOf(win.end);
    const i0 = sIdx !== -1 ? sIdx : 0;
    const i1 = eIdx !== -1 ? eIdx : hoursCount - 1;
    if (i1 < i0) return;
    const x0 = xOf(i0);
    const x1 = Math.max(x0 + 14, xOf(i1));
    const winTier = classifyWindTier(win.peakWindMph, win.peakGustMph);
    const col = TIER_HEX[winTier.tier] || '#0f9d8a';
    const midX = Math.max(padL + 18, Math.min(W - padR - 18, (x0 + x1) / 2));
    const isActive = clampedSel >= i0 && clampedSel <= i1;

    windowHighlightsList.push(`
      <rect x="${x0.toFixed(1)}" y="${padT}" width="${(x1 - x0).toFixed(1)}" height="${plotH}" fill="${col}" opacity="${isActive ? '0.11' : '0.05'}" />
      <line x1="${x0.toFixed(1)}" y1="${padT}" x2="${x1.toFixed(1)}" y2="${padT}" stroke="${col}" stroke-width="${isActive ? '3.5' : '2.5'}" stroke-linecap="round" />
    `);

    windowChipsList.push(`
      <a href="#window-card-${idx}" class="chart-window-chip ${isActive ? 'active' : ''}" data-window-idx="${idx}" tabindex="0" aria-label="Jump to foiling window W${idx + 1} details below">
        <title>Jump to W${idx + 1} details below</title>
        <rect x="${(midX - 18).toFixed(1)}" y="${(padT - 20).toFixed(1)}" width="36" height="16" rx="8" fill="${col}" opacity="${isActive ? '1' : '0.9'}" class="chart-window-chip-bg" />
        <text x="${midX.toFixed(1)}" y="${(padT - 9).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="700" font-family="var(--font-mono)">W${idx + 1}↓</text>
      </a>
    `);
  });
  const windowHighlightsSvg = windowHighlightsList.join('');
  const windowChipsSvg = windowChipsList.join('');

  const yTicks = [];
  const step = maxMph <= 25 ? 5 : 10;
  for (let v = 0; v <= maxMph; v += step) yTicks.push(v);

  const baselineY = yOf(8);
  const baselineLabel =
    unit === 'kt'
      ? `8 mph (${(8 * MPH_TO_KT).toFixed(1)} kt) baseline`
      : unit === 'kph'
        ? `8 mph (${(8 * MPH_TO_KPH).toFixed(1)} kph) baseline`
        : '8 mph baseline';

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
    return `<polyline fill="none" stroke="${color}" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round" points="${coords.join(' ')}" />`;
  });

  // Dotted gust lines for every active forecast model
  const gustPaths = activeModels.map((model) => {
    const color = MODEL_COLORS[model.key] || '#0c7c92';
    const byTime = new Map(model.points.map((p) => [p.time, p]));
    const coords = [];
    for (let i = 0; i < times.length; i++) {
      const pt = byTime.get(times[i]);
      if (pt && pt.gustMph != null) {
        coords.push(`${xOf(i).toFixed(1)},${yOf(pt.gustMph).toFixed(1)}`);
      }
    }
    if (coords.length < 2) return '';
    return `<polyline fill="none" stroke="${color}" stroke-width="1.35" stroke-dasharray="2 3.5" stroke-linecap="round" opacity="0.62" points="${coords.join(' ')}" />`;
  });

  const selX = xOf(clampedSel);
  const selTime = times[clampedSel];

  // Selected-hour point markers for each visible model (solid = avg, hollow = gust)
  const selectedDots = activeModels.map((model) => {
    const color = MODEL_COLORS[model.key] || '#0c7c92';
    const pt = model.points.find((p) => p.time === selTime);
    if (!pt) return '';
    const pieces = [];
    if (pt.gustMph != null) {
      pieces.push(
        `<circle cx="${selX.toFixed(1)}" cy="${yOf(pt.gustMph).toFixed(1)}" r="3.2" fill="var(--surface)" stroke="${color}" stroke-width="1.6" />`
      );
    }
    if (pt.windMph != null) {
      pieces.push(
        `<circle cx="${selX.toFixed(1)}" cy="${yOf(pt.windMph).toFixed(1)}" r="4" fill="${color}" stroke="#ffffff" stroke-width="1.4" />`
      );
    }
    return pieces.join('');
  });

  const xTicks = [];
  let lastDayTagged = '';
  for (let i = 0; i < hoursCount; i += 4) {
    const t = times[i];
    const lbl = formatHourShort(t);
    const dateKey = String(t).slice(0, 10);
    const showDay = i === 0 || dateKey !== lastDayTagged;
    lastDayTagged = dateKey;
    const x = xOf(i).toFixed(1);
    xTicks.push(
      `<text x="${x}" y="${H - 14}" text-anchor="middle" class="chart-axis-text">${lbl}</text>`
    );
    if (showDay) {
      xTicks.push(
        `<text x="${x}" y="${H - 2}" text-anchor="middle" class="chart-axis-day">${formatDayShortFromIso(t)}</text>`
      );
    }
  }

  const colW = plotW / Math.max(1, hoursCount);
  const hitRects = times.map((t, i) => {
    const x = xOf(i) - colW / 2;
    return `<rect x="${Math.max(padL, x).toFixed(1)}" y="${padT}" width="${colW.toFixed(1)}" height="${plotH}" fill="transparent" class="chart-hit" data-hour-idx="${i}" />`;
  });

  container.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" class="wind-svg" role="img" aria-label="Multi-model wind and gust forecast chart with wind rating zones">
      <!-- Rating tier horizontal bands -->
      ${ratingBandsSvg}
      <!-- Window vertical highlights matching Foiling Windows table -->
      ${windowHighlightsSvg}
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
      <!-- 8 mph wingfoiling baseline -->
      <line x1="${padL}" y1="${baselineY.toFixed(1)}" x2="${W - padR}" y2="${baselineY.toFixed(1)}" class="chart-baseline-line" />
      <text x="${padL + 6}" y="${(baselineY + 12).toFixed(1)}" text-anchor="start" class="chart-baseline-label">${baselineLabel}</text>
      <!-- Selected hour indicator -->
      <line x1="${selX.toFixed(1)}" y1="${padT}" x2="${selX.toFixed(1)}" y2="${H - padB}" class="chart-cursor-line" />
      <!-- Dotted gust curves for all models -->
      ${gustPaths.join('')}
      <!-- Solid sustained wind curves -->
      ${modelPaths.join('')}
      <!-- Selected hour markers for each active model -->
      ${selectedDots.join('')}
      <!-- X axis -->
      ${xTicks.join('')}
      <!-- Unit corner label -->
      <text x="${padL - 8}" y="13" text-anchor="end" class="chart-unit-text">${formatUnitLabel(unit)}</text>
      <!-- Interactive hit columns -->
      ${hitRects.join('')}
      <!-- Linkified W1/W2 window chips on top so clicks always hit them -->
      ${windowChipsSvg}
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
        <span class="legend-swatch legend-dotted"></span>
        <span>Gusts (all models)</span>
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

  if (typeof onSelectWindow === 'function') {
    container.querySelectorAll('.chart-window-chip').forEach((chip) => {
      const trigger = (e) => {
        e.preventDefault();
        e.stopPropagation();
        onSelectWindow(Number(chip.dataset.windowIdx));
      };
      chip.addEventListener('click', trigger);
      chip.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') trigger(e);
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
  const H = 200;
  const padL = 36;
  const padR = 12;
  const padT = 24;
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
      <text x="${padL - 8}" y="11" text-anchor="end" class="chart-unit-text">${formatUnitLabel(unit)}</text>
    </svg>
    <div class="chart-legend">
      <span class="legend-item"><span class="legend-swatch" style="background:#0c7c92"></span><span>Sustained Wind</span></span>
      <span class="legend-item"><span class="legend-swatch legend-dashed" style="border-color:#d97706"></span><span>Gusts</span></span>
      <span class="legend-item"><span class="legend-swatch legend-dashed" style="border-color:#0f9d8a"></span><span>8 mph Foil Baseline</span></span>
    </div>
  `;
}

/**
 * Render the 24-hour buoy air temperature timeseries with surface water temperature reference line.
 */
export function renderTempHistoryChart(container, history = [], waterTempF = null) {
  if (!container) return;
  const pts = (history || []).filter((p) => p.airTempF != null);
  if (pts.length < 2) {
    container.innerHTML = '<div class="empty-state">24-hour buoy temperature history is currently unavailable.</div>';
    return;
  }

  let minF = Infinity;
  let maxF = -Infinity;
  for (const p of pts) {
    minF = Math.min(minF, p.airTempF);
    maxF = Math.max(maxF, p.airTempF);
  }
  if (waterTempF != null && Number.isFinite(Number(waterTempF))) {
    minF = Math.min(minF, Number(waterTempF));
    maxF = Math.max(maxF, Number(waterTempF));
  }
  minF = Math.floor((minF - 2) / 5) * 5;
  maxF = Math.ceil((maxF + 2) / 5) * 5;
  if (maxF - minF < 10) maxF = minF + 10;

  const W = 680;
  const H = 186;
  const padL = 38;
  const padR = 14;
  const padT = 22;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xOf = (i) => padL + (i / (pts.length - 1)) * plotW;
  const yOf = (temp) => padT + plotH - ((temp - minF) / (maxF - minF)) * plotH;

  const tempPts = pts.map((p, i) => `${xOf(i).toFixed(1)},${yOf(p.airTempF).toFixed(1)}`);
  const areaPts = [
    `${xOf(0).toFixed(1)},${(padT + plotH).toFixed(1)}`,
    ...tempPts,
    `${xOf(pts.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)}`,
  ].join(' ');

  const yTicks = [];
  const step = maxF - minF <= 25 ? 5 : 10;
  for (let v = minF; v <= maxF; v += step) yTicks.push(v);

  const labelStep = Math.max(1, Math.floor(pts.length / 5));
  const xLabels = [];
  for (let i = 0; i < pts.length; i += labelStep) {
    const raw = String(pts[i].time || '');
    const short = raw.length > 10 ? raw.slice(-8).replace(/^T/, '') : raw;
    xLabels.push(
      `<text x="${xOf(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" class="chart-axis-text">${short}</text>`
    );
  }

  const waterY = waterTempF != null ? yOf(Number(waterTempF)) : null;

  container.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" class="wind-svg" role="img" aria-label="24 hour Lake Washington air and water temperature history">
      <defs>
        <linearGradient id="tempArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ea580c" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="#ea580c" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      ${yTicks
        .map((v) => {
          const y = yOf(v).toFixed(1);
          return `
            <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" class="chart-grid-line" />
            <text x="${padL - 8}" y="${Number(y) + 3.5}" text-anchor="end" class="chart-axis-text">${v}°</text>
          `;
        })
        .join('')}
      ${
        waterY != null
          ? `<line x1="${padL}" y1="${waterY.toFixed(1)}" x2="${W - padR}" y2="${waterY.toFixed(1)}" stroke="#0284c7" stroke-width="1.5" stroke-dasharray="5 4" />
             <rect x="${(W - padR - 126).toFixed(1)}" y="${(waterY - 17).toFixed(1)}" width="122" height="15" rx="4" fill="var(--surface)" opacity="0.88" />
             <text x="${(W - padR - 8).toFixed(1)}" y="${(waterY - 6).toFixed(1)}" text-anchor="end" fill="#0284c7" font-size="10" font-weight="700" font-family="var(--font-sans)">Lake surface ${Number(waterTempF).toFixed(1)}°F</text>`
          : ''
      }
      <polygon points="${areaPts}" fill="url(#tempArea)" />
      <polyline fill="none" stroke="#ea580c" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round" points="${tempPts.join(' ')}" />
      ${xLabels.join('')}
      <text x="${padL - 8}" y="11" text-anchor="end" class="chart-unit-text">°F</text>
    </svg>
    <div class="chart-legend">
      <span class="legend-item"><span class="legend-swatch" style="background:#ea580c"></span><span>Air Temp (°F)</span></span>
      ${
        waterTempF != null
          ? `<span class="legend-item"><span class="legend-swatch legend-dashed" style="border-color:#0284c7"></span><span>Surface Water (${Number(waterTempF).toFixed(1)}°F)</span></span>`
          : ''
      }
    </div>
  `;
}

function formatAxisClock(ts) {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

/**
 * Render an interactive multi-station historical wind & gust SVG chart aligned on a shared real-time axis.
 */
export function renderMultiStationHistoryChart(
  container,
  seriesList = [],
  minTs,
  maxTs,
  unit = 'mph',
  selectedTs = null,
  onSelectTs = null
) {
  if (!container) return;
  const active = (seriesList || []).filter(
    (s) => s.points && s.points.filter((p) => p.windMph != null).length >= 2
  );
  if (!active.length) {
    container.innerHTML =
      '<div class="empty-state">Select one or more stations above to compare historical wind speeds.</div>';
    return;
  }

  const spanMs = Math.max(60_000, (maxTs || Date.now()) - (minTs || Date.now() - 12 * 3600_000));
  let maxMph = 18;
  for (const s of active) {
    for (const p of s.points) {
      if (p.windMph != null) maxMph = Math.max(maxMph, p.windMph);
      if (p.gustMph != null) maxMph = Math.max(maxMph, p.gustMph);
    }
  }
  maxMph = Math.ceil((maxMph + 3) / 5) * 5;

  const W = 720;
  const H = 228;
  const padL = 38;
  const padR = 14;
  const padT = 22;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xOfTs = (ts) => padL + Math.max(0, Math.min(1, (ts - minTs) / spanMs)) * plotW;
  const yOf = (mph) => padT + plotH - (Math.min(mph, maxMph) / maxMph) * plotH;

  const yTicks = [];
  const step = maxMph <= 25 ? 5 : 10;
  for (let v = 0; v <= maxMph; v += step) yTicks.push(v);

  const baselineY = yOf(8);
  const baselineLabel =
    unit === 'kt'
      ? `8 mph (${(8 * MPH_TO_KT).toFixed(1)} kt) baseline`
      : unit === 'kph'
        ? `8 mph (${(8 * MPH_TO_KPH).toFixed(1)} kph) baseline`
        : '8 mph baseline';

  const tickCount = 5;
  const xTicks = [];
  for (let i = 0; i <= tickCount; i++) {
    const ts = minTs + (i / tickCount) * spanMs;
    const anchor = i === 0 ? 'start' : i === tickCount ? 'end' : 'middle';
    xTicks.push(
      `<text x="${xOfTs(ts).toFixed(1)}" y="${H - 8}" text-anchor="${anchor}" class="chart-axis-text">${formatAxisClock(ts)}</text>`
    );
  }

  const windPaths = active.map((s) => {
    const pts = s.points
      .filter((p) => p.windMph != null)
      .map((p) => `${xOfTs(p.ts).toFixed(1)},${yOf(p.windMph).toFixed(1)}`);
    if (pts.length < 2) return '';
    return `<polyline fill="none" stroke="${s.color}" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round" points="${pts.join(' ')}" />`;
  });

  const gustPaths = active.map((s) => {
    const pts = s.points
      .filter((p) => p.gustMph != null)
      .map((p) => `${xOfTs(p.ts).toFixed(1)},${yOf(p.gustMph).toFixed(1)}`);
    if (pts.length < 2) return '';
    return `<polyline fill="none" stroke="${s.color}" stroke-width="1.35" stroke-dasharray="2 3.5" stroke-linecap="round" opacity="0.6" points="${pts.join(' ')}" />`;
  });

  const clampedTs = selectedTs != null ? Math.max(minTs, Math.min(maxTs, selectedTs)) : null;
  const cursorSvg =
    clampedTs != null
      ? `<line x1="${xOfTs(clampedTs).toFixed(1)}" y1="${padT}" x2="${xOfTs(clampedTs).toFixed(1)}" y2="${H - padB}" class="chart-cursor-line" />`
      : '';

  const selectedDots =
    clampedTs != null
      ? active.map((s) => {
          const pt = findClosestHistoryPoint(s.points, clampedTs);
          if (!pt) return '';
          const x = xOfTs(pt.ts).toFixed(1);
          const out = [];
          if (pt.gustMph != null) {
            out.push(
              `<circle cx="${x}" cy="${yOf(pt.gustMph).toFixed(1)}" r="3.1" fill="var(--surface)" stroke="${s.color}" stroke-width="1.5" />`
            );
          }
          if (pt.windMph != null) {
            out.push(
              `<circle cx="${x}" cy="${yOf(pt.windMph).toFixed(1)}" r="4" fill="${s.color}" stroke="#ffffff" stroke-width="1.4" />`
            );
          }
          return out.join('');
        })
      : [];

  const slices = 24;
  const colW = plotW / slices;
  const hitRects = Array.from({ length: slices }, (_, i) => {
    const x = padL + i * colW;
    const sliceTs = Math.round(minTs + ((i + 0.5) / slices) * spanMs);
    return `<rect x="${x.toFixed(1)}" y="${padT}" width="${colW.toFixed(1)}" height="${plotH}" fill="transparent" class="chart-hit" data-hist-ts="${sliceTs}" />`;
  });

  container.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" class="wind-svg" role="img" aria-label="Multi-station historical wind and gust chart">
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
      <text x="${padL + 6}" y="${(baselineY + 12).toFixed(1)}" text-anchor="start" class="chart-baseline-label">${baselineLabel}</text>
      ${cursorSvg}
      ${gustPaths.join('')}
      ${windPaths.join('')}
      ${selectedDots.join('')}
      ${xTicks.join('')}
      <text x="${padL - 8}" y="11" text-anchor="end" class="chart-unit-text">${formatUnitLabel(unit)}</text>
      ${hitRects.join('')}
    </svg>
    <div class="chart-legend">
      ${active
        .map(
          (s) => `
          <span class="legend-item">
            <span class="legend-swatch" style="background:${s.color}"></span>
            <span>${s.shortName}</span>
          </span>`
        )
        .join('')}
      <span class="legend-item">
        <span class="legend-swatch legend-dotted"></span>
        <span>Gusts</span>
      </span>
    </div>
  `;

  if (typeof onSelectTs === 'function') {
    container.querySelectorAll('[data-hist-ts]').forEach((rect) => {
      rect.addEventListener('click', () => {
        onSelectTs(Number(rect.dataset.histTs));
      });
    });
  }
}

/**
 * Render an interactive multi-station historical air temperature SVG chart with lake surface water temp line.
 */
export function renderMultiStationTempChart(
  container,
  seriesList = [],
  minTs,
  maxTs,
  waterTempF = null,
  selectedTs = null,
  onSelectTs = null
) {
  if (!container) return;
  const active = (seriesList || []).filter(
    (s) => s.points && s.points.filter((p) => p.airTempF != null).length >= 2
  );
  if (!active.length) {
    container.innerHTML =
      '<div class="empty-state">Temperature history is unavailable for the selected stations.</div>';
    return;
  }

  const spanMs = Math.max(60_000, (maxTs || Date.now()) - (minTs || Date.now() - 12 * 3600_000));
  let minF = Infinity;
  let maxF = -Infinity;
  for (const s of active) {
    for (const p of s.points) {
      if (p.airTempF != null) {
        minF = Math.min(minF, p.airTempF);
        maxF = Math.max(maxF, p.airTempF);
      }
    }
  }
  if (waterTempF != null && Number.isFinite(Number(waterTempF))) {
    minF = Math.min(minF, Number(waterTempF));
    maxF = Math.max(maxF, Number(waterTempF));
  }
  minF = Math.floor((minF - 2) / 5) * 5;
  maxF = Math.ceil((maxF + 2) / 5) * 5;
  if (maxF - minF < 10) maxF = minF + 10;

  const W = 720;
  const H = 192;
  const padL = 38;
  const padR = 14;
  const padT = 22;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xOfTs = (ts) => padL + Math.max(0, Math.min(1, (ts - minTs) / spanMs)) * plotW;
  const yOf = (temp) => padT + plotH - ((temp - minF) / (maxF - minF)) * plotH;

  const yTicks = [];
  const step = maxF - minF <= 25 ? 5 : 10;
  for (let v = minF; v <= maxF; v += step) yTicks.push(v);

  const tickCount = 5;
  const xTicks = [];
  for (let i = 0; i <= tickCount; i++) {
    const ts = minTs + (i / tickCount) * spanMs;
    const anchor = i === 0 ? 'start' : i === tickCount ? 'end' : 'middle';
    xTicks.push(
      `<text x="${xOfTs(ts).toFixed(1)}" y="${H - 8}" text-anchor="${anchor}" class="chart-axis-text">${formatAxisClock(ts)}</text>`
    );
  }

  const tempPaths = active.map((s) => {
    const pts = s.points
      .filter((p) => p.airTempF != null)
      .map((p) => `${xOfTs(p.ts).toFixed(1)},${yOf(p.airTempF).toFixed(1)}`);
    if (pts.length < 2) return '';
    return `<polyline fill="none" stroke="${s.color}" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round" points="${pts.join(' ')}" />`;
  });

  const waterY = waterTempF != null ? yOf(Number(waterTempF)) : null;
  const clampedTs = selectedTs != null ? Math.max(minTs, Math.min(maxTs, selectedTs)) : null;
  const cursorSvg =
    clampedTs != null
      ? `<line x1="${xOfTs(clampedTs).toFixed(1)}" y1="${padT}" x2="${xOfTs(clampedTs).toFixed(1)}" y2="${H - padB}" class="chart-cursor-line" />`
      : '';

  const selectedDots =
    clampedTs != null
      ? active.map((s) => {
          const pt = findClosestHistoryPoint(
            s.points.filter((p) => p.airTempF != null),
            clampedTs
          );
          if (!pt) return '';
          return `<circle cx="${xOfTs(pt.ts).toFixed(1)}" cy="${yOf(pt.airTempF).toFixed(1)}" r="3.6" fill="${s.color}" stroke="#ffffff" stroke-width="1.3" />`;
        })
      : [];

  const slices = 24;
  const colW = plotW / slices;
  const hitRects = Array.from({ length: slices }, (_, i) => {
    const x = padL + i * colW;
    const sliceTs = Math.round(minTs + ((i + 0.5) / slices) * spanMs);
    return `<rect x="${x.toFixed(1)}" y="${padT}" width="${colW.toFixed(1)}" height="${plotH}" fill="transparent" class="chart-hit" data-hist-ts="${sliceTs}" />`;
  });

  container.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" class="wind-svg" role="img" aria-label="Multi-station historical air and surface water temperature chart">
      ${yTicks
        .map((v) => {
          const y = yOf(v).toFixed(1);
          return `
            <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" class="chart-grid-line" />
            <text x="${padL - 8}" y="${Number(y) + 3.5}" text-anchor="end" class="chart-axis-text">${v}°</text>
          `;
        })
        .join('')}
      ${
        waterY != null
          ? `<line x1="${padL}" y1="${waterY.toFixed(1)}" x2="${W - padR}" y2="${waterY.toFixed(1)}" stroke="#0284c7" stroke-width="1.5" stroke-dasharray="5 4" />
             <rect x="${(W - padR - 126).toFixed(1)}" y="${(waterY - 17).toFixed(1)}" width="122" height="15" rx="4" fill="var(--surface)" opacity="0.88" />
             <text x="${(W - padR - 8).toFixed(1)}" y="${(waterY - 6).toFixed(1)}" text-anchor="end" fill="#0284c7" font-size="10" font-weight="700" font-family="var(--font-sans)">Lake surface ${Number(waterTempF).toFixed(1)}°F</text>`
          : ''
      }
      ${cursorSvg}
      ${tempPaths.join('')}
      ${selectedDots.join('')}
      ${xTicks.join('')}
      <text x="${padL - 8}" y="11" text-anchor="end" class="chart-unit-text">°F</text>
      ${hitRects.join('')}
    </svg>
    <div class="chart-legend">
      ${active
        .map(
          (s) => `
          <span class="legend-item">
            <span class="legend-swatch" style="background:${s.color}"></span>
            <span>${s.shortName}</span>
          </span>`
        )
        .join('')}
      ${
        waterTempF != null
          ? `<span class="legend-item"><span class="legend-swatch legend-dashed" style="border-color:#0284c7"></span><span>Lake Water (${Number(waterTempF).toFixed(1)}°F)</span></span>`
          : ''
      }
    </div>
  `;

  if (typeof onSelectTs === 'function') {
    container.querySelectorAll('[data-hist-ts]').forEach((rect) => {
      rect.addEventListener('click', () => {
        onSelectTs(Number(rect.dataset.histTs));
      });
    });
  }
}

/* ==========================================================================
   Lake Washington Geographic Live Wind Map (Pure SVG, zero external tiles)
   ========================================================================== */

const LAKE_WA_POLY = [
  [47.756, -122.255], [47.748, -122.274], [47.724, -122.280], [47.697, -122.274],
  [47.685, -122.248], [47.674, -122.247], [47.658, -122.272], [47.647, -122.292],
  [47.638, -122.276], [47.620, -122.281], [47.598, -122.285], [47.574, -122.284],
  [47.560, -122.264], [47.554, -122.249], [47.547, -122.256], [47.526, -122.260],
  [47.510, -122.248], [47.500, -122.226], [47.502, -122.203], [47.528, -122.204],
  [47.543, -122.201], [47.566, -122.197], [47.585, -122.200], [47.606, -122.212],
  [47.624, -122.228], [47.638, -122.235], [47.646, -122.228], [47.649, -122.216],
  [47.661, -122.207], [47.676, -122.209], [47.690, -122.215], [47.705, -122.215],
  [47.716, -122.236], [47.734, -122.249], [47.756, -122.255],
];

const MERCER_ISLAND_POLY = [
  [47.594, -122.235], [47.588, -122.217], [47.568, -122.214],
  [47.544, -122.218], [47.533, -122.226], [47.545, -122.243],
  [47.568, -122.248], [47.587, -122.245], [47.594, -122.235],
];

const LAKE_UNION_POLY = [
  [47.648, -122.342], [47.646, -122.323], [47.630, -122.328],
  [47.626, -122.339], [47.638, -122.345], [47.648, -122.342],
];

const PUGET_SOUND_POLY = [
  [47.785, -122.390], [47.785, -122.374], [47.700, -122.378], [47.665, -122.400],
  [47.630, -122.368], [47.602, -122.339], [47.582, -122.356], [47.570, -122.388],
  [47.515, -122.392], [47.435, -122.375], [47.435, -122.395], [47.785, -122.390],
];

function shortStationLabel(st) {
  if (/sand point/i.test(st.name)) return 'Sand Pt';
  if (/520/i.test(st.name)) return 'SR-520';
  if (/buoy/i.test(st.name)) return 'Buoy';
  if (/i-90|hadley|mercer/i.test(st.name)) return 'I-90';
  if (/paine/i.test(st.name)) return 'KPAE (N)';
  if (/renton/i.test(st.name)) return 'KRNT';
  if (/boeing/i.test(st.name)) return 'KBFI';
  if (/sea-tac/i.test(st.name)) return 'KSEA';
  if (/waterfront|elliott/i.test(st.name)) return 'Elliott';
  return st.name.split(' ')[0].slice(0, 9);
}

/**
 * Render an interactive pure-SVG map of Lake Washington showing live station wind speed,
 * color-coded tier, and rotated downwind direction arrow.
 */
export function renderStationMap(container, stations = [], unit = 'mph', selectedKey = null, onSelect = null) {
  if (!container) return;
  const withCoords = (stations || []).filter((s) => s.lat != null && s.lon != null);
  const withWind = withCoords.filter((s) => s.windMph != null);
  let valid = withWind.length ? withWind : withCoords;
  // If live WSDOT returns many roadside sensors, prioritize on-lake & NOAA/SSP stations so the map stays uncluttered
  if (valid.length > 11) {
    const primary = valid.filter((s) => s.onLake || !/wsdot roadway/i.test(s.sub || ''));
    const extras = valid.filter((s) => !primary.includes(s));
    valid = [...primary, ...extras].slice(0, 11);
  }
  if (!valid.length) {
    container.innerHTML = '<div class="empty-state">Waiting for live station coordinates…</div>';
    return;
  }

  // Geographic viewport focused tightly on Lake Washington + Seattle/Eastside perimeter
  const minLat = 47.438;
  const maxLat = 47.782;
  const minLon = -122.385;
  const maxLon = -122.155;

  const W = 520;
  const H = 430;
  const padX = 16;
  const padY = 18;
  const mapW = W - padX * 2;
  const mapH = H - padY * 2;

  const proj = (lat, lon) => {
    const x = padX + ((lon - minLon) / (maxLon - minLon)) * mapW;
    const y = padY + ((maxLat - lat) / (maxLat - minLat)) * mapH;
    return [x, y];
  };

  const toPoints = (coords) =>
    coords.map(([lat, lon]) => {
      const [x, y] = proj(lat, lon);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');

  // Bridge coordinates
  const [b520x1, b520y1] = proj(47.640, -122.278);
  const [b520x2, b520y2] = proj(47.639, -122.233);
  const [b90x1, b90y1] = proj(47.590, -122.286);
  const [b90x2, b90y2] = proj(47.590, -122.240);
  const [b90ex1, b90ey1] = proj(47.584, -122.214);
  const [b90ex2, b90ey2] = proj(47.581, -122.199);

  // Subtle city / launch geography annotations
  const landmarks = [
    { text: 'SEATTLE', lat: 47.662, lon: -122.340, cls: 'map-city' },
    { text: 'KIRKLAND', lat: 47.680, lon: -122.186, cls: 'map-city' },
    { text: 'BELLEVUE', lat: 47.614, lon: -122.185, cls: 'map-city' },
    { text: 'MERCER IS.', lat: 47.562, lon: -122.230, cls: 'map-island-lbl' },
    { text: 'Newcastle', lat: 47.542, lon: -122.186, cls: 'map-spot-lbl' },
  ];

  // Separate north-edge regional stations (e.g. KPAE at 47.91) vs in-bounds stations
  const placed = valid.map((st, idx) => {
    const isNorthOffMap = st.lat > maxLat - 0.008;
    const rawLat = Math.max(minLat + 0.006, Math.min(maxLat - 0.012, st.lat));
    const rawLon = Math.max(minLon + 0.015, Math.min(maxLon - 0.015, st.lon));
    const [ax, ay] = proj(rawLat, rawLon);
    return {
      st,
      key: st.key || st.name,
      idx,
      isNorthOffMap,
      ax,
      ay,
      bx: ax,
      by: isNorthOffMap ? padY + 18 : ay,
    };
  });

  // Deterministic gentle de-overlapping so nearby markers (like SR-520 & Mid-Lake Buoy) stay crystal clear
  for (const p of placed) {
    if (/buoy/i.test(p.st.name)) {
      p.bx += 48;
      p.by += 10;
    } else if (/520/i.test(p.st.name)) {
      p.bx -= 34;
      p.by -= 12;
    } else if (/i-90|hadley/i.test(p.st.name)) {
      p.bx -= 34;
      p.by += 10;
    }
  }
  // Iterative collision push for any remaining overlapping pills (pills are 92x32)
  for (let pass = 0; pass < 8; pass++) {
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i];
        const b = placed[j];
        const dx = b.bx - a.bx;
        const dy = b.by - a.by;
        const minDx = 98;
        const minDy = 38;
        if (Math.abs(dx) < minDx && Math.abs(dy) < minDy) {
          const pushY = (minDy - Math.abs(dy)) / 2 + 2;
          if (dy >= 0) {
            a.by -= pushY;
            b.by += pushY;
          } else {
            a.by += pushY;
            b.by -= pushY;
          }
        }
      }
    }
  }

  // Keep badges inside SVG frame
  for (const p of placed) {
    p.bx = Math.max(54, Math.min(W - 54, p.bx));
    p.by = Math.max(28, Math.min(H - 26, p.by));
  }

  const unitLbl = formatUnitLabel(unit);

  const markersSvg = placed
    .map((p) => {
      const { st, key, ax, ay, bx, by, isNorthOffMap } = p;
      const tier = classifyWindTier(st.windMph, st.gustMph);
      const col = TIER_HEX[tier.tier] || '#64748b';
      const spd = formatSpeed(st.windMph, unit, 0);
      const gst = st.gustMph != null ? `G${formatSpeed(st.gustMph, unit, 0)}` : '';
      const rot = windFlowRotationDeg(st.dirDeg);
      const lbl = shortStationLabel(st);
      const isSelected = selectedKey === key;
      const moved = Math.hypot(bx - ax, by - ay) > 12;

      return `
        <g class="map-station ${isSelected ? 'selected' : ''}" data-map-station="${p.idx}">
          ${
            moved && !isNorthOffMap
              ? `<line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="${col}" stroke-width="1.3" stroke-dasharray="2 2" opacity="0.75" />`
              : ''
          }
          ${
            !isNorthOffMap
              ? `<circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="4" fill="${col}" stroke="#ffffff" stroke-width="1.6" />`
              : ''
          }
          <g transform="translate(${bx.toFixed(1)}, ${by.toFixed(1)})">
            <rect x="-46" y="-16" width="92" height="32" rx="10" class="map-pill-bg" stroke="${col}" stroke-width="${isSelected ? '2.6' : '1.6'}" />
            <!-- Wind direction arrow badge -->
            <circle cx="-30" cy="0" r="10.5" fill="${col}" />
            ${
              st.dirDeg != null
                ? `<g transform="translate(-30, 0) rotate(${rot})">
                     <path d="M0 -6.5 L4.6 5.5 L0 2.8 L-4.6 5.5 Z" fill="#ffffff" />
                   </g>`
                : `<circle cx="-30" cy="0" r="2.5" fill="#ffffff" />`
            }
            <!-- Speed & label -->
            <text x="-14" y="-2" class="map-pill-spd" fill="${col}">${spd}${gst ? ` ${gst}` : ` ${unitLbl}`}</text>
            <text x="-14" y="10.5" class="map-pill-name">${lbl}</text>
          </g>
        </g>
      `;
    })
    .join('');

  container.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" class="lake-map-svg" role="img" aria-label="Lake Washington live wind stations map">
      <!-- Land backdrop -->
      <rect x="0" y="0" width="${W}" height="${H}" rx="12" class="map-land" />
      <!-- Water bodies -->
      <polygon points="${toPoints(PUGET_SOUND_POLY)}" class="map-water-sound" />
      <polygon points="${toPoints(LAKE_UNION_POLY)}" class="map-water" />
      <polygon points="${toPoints(LAKE_WA_POLY)}" class="map-water" />
      <!-- Mercer Island -->
      <polygon points="${toPoints(MERCER_ISLAND_POLY)}" class="map-island" />
      <!-- Floating Bridges -->
      <line x1="${b520x1.toFixed(1)}" y1="${b520y1.toFixed(1)}" x2="${b520x2.toFixed(1)}" y2="${b520y2.toFixed(1)}" class="map-bridge" />
      <line x1="${b90x1.toFixed(1)}" y1="${b90y1.toFixed(1)}" x2="${b90x2.toFixed(1)}" y2="${b90y2.toFixed(1)}" class="map-bridge" />
      <line x1="${b90ex1.toFixed(1)}" y1="${b90ey1.toFixed(1)}" x2="${b90ex2.toFixed(1)}" y2="${b90ey2.toFixed(1)}" class="map-bridge" />
      <!-- Geographic labels -->
      ${landmarks
        .map((lm) => {
          const [x, y] = proj(lm.lat, lm.lon);
          return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" class="${lm.cls}">${lm.text}</text>`;
        })
        .join('')}
      <!-- Compass North Indicator -->
      <g transform="translate(${W - 26}, 26)">
        <circle r="13" class="map-compass-bg" />
        <path d="M0 -8 L3.5 3 L0 1 L-3.5 3 Z" fill="var(--accent)" />
        <text y="10" text-anchor="middle" class="map-compass-n">N</text>
      </g>
      <!-- Live Station Markers -->
      ${markersSvg}
    </svg>
    <div class="map-legend">
      <span class="map-leg-item"><span class="map-dot" style="background:#64748b"></span>&lt;${formatSpeed(8, unit)}</span>
      <span class="map-leg-item"><span class="map-dot" style="background:#0f9d8a"></span>${formatSpeed(8, unit)}–${formatSpeed(11.5, unit)} Foil</span>
      <span class="map-leg-item"><span class="map-dot" style="background:#0284c7"></span>${formatSpeed(11.5, unit)}–${formatSpeed(16, unit)} Prime</span>
      <span class="map-leg-item"><span class="map-dot" style="background:#d97706"></span>${formatSpeed(16, unit)}–${formatSpeed(22, unit)} Lit</span>
      <span class="map-leg-item"><span class="map-dot" style="background:#dc2626"></span>${formatSpeed(22, unit)}+ Nuking</span>
      <span class="map-leg-hint">Arrow = wind flow · tap marker</span>
    </div>
  `;

  if (typeof onSelect === 'function') {
    container.querySelectorAll('[data-map-station]').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = Number(el.dataset.mapStation);
        if (placed[idx]) onSelect(placed[idx].st);
      });
    });
  }
}
