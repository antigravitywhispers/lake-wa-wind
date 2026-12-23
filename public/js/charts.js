import {
  formatSpeed,
  formatUnitLabel,
  degToCardinal,
  windFlowRotationDeg,
  classifyWindTier,
  findClosestHistoryPoint,
  windSpeedToColor,
  WIND_COLOR_STOPS,
  sampleWindField,
  classifyDaylightHours,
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

const horizonBarStates = new WeakMap();

function syncHorizonSelection(container, st) {
  const { total, windowHours, clampedStart, clampedSel, hours } = st;
  const selectedDayKey = hours[clampedSel]?.dateKey;
  const thumbLeftPct = (clampedStart / Math.max(1, total)) * 100;
  const thumbWidthPct = Math.min(100 - thumbLeftPct, (Math.min(windowHours, total) / Math.max(1, total)) * 100);
  const cursorPct = (clampedSel / Math.max(1, total - 1)) * 100;

  const track = container.querySelector('.horizon-bar-track');
  if (track) {
    track.setAttribute('aria-valuenow', String(clampedSel));
    track.classList.toggle('is-dragging', Boolean(st.dragging));
  }
  const thumb = container.querySelector('.horizon-thumb');
  if (thumb) {
    thumb.style.left = `${thumbLeftPct.toFixed(2)}%`;
    thumb.style.width = `${Math.max(8, thumbWidthPct).toFixed(2)}%`;
  }
  const ring = container.querySelector('.horizon-cursor-ring');
  if (ring) {
    ring.style.left = `${Math.max(1.5, Math.min(98.5, cursorPct)).toFixed(2)}%`;
  }

  container.querySelectorAll('[data-horizon-day]').forEach((btn) => {
    const d = st.days[Number(btn.dataset.horizonDay)];
    btn.classList.toggle('active', Boolean(d && d.dateKey === selectedDayKey));
  });

  const resetBtn = container.querySelector('[data-horizon-reset]');
  const hintEl = container.querySelector('.horizon-drag-hint');
  if (resetBtn) resetBtn.classList.toggle('hidden', clampedStart <= 0);
  if (hintEl) hintEl.classList.toggle('hidden', clampedStart > 0);
}

/**
 * Render the Windy-style 10-day "at a glance" consensus wind strength bar with clickable day headers
 * and a persistent-DOM sliding viewport thumb so touch & pointer dragging stay 60fps smooth.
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
    horizonBarStates.delete(container);
    return;
  }

  const total = hours.length;
  const maxStart = Math.max(0, total - windowHours);
  const clampedStart = Math.max(0, Math.min(windowStartIdx, maxStart));
  const clampedSel = Math.max(0, Math.min(selectedGlobalIdx, total - 1));
  const sig = `${total}|${hours[0]?.time}|${hours[total - 1]?.time}|${days.length}|${unit}|${hours.map((h) => h.colorHex).join(',')}`;

  let st = horizonBarStates.get(container);
  if (st && st.sig === sig && container.querySelector('.horizon-bar-track')) {
    // Update existing persistent DOM in-place so active touch/pointer captures are never interrupted
    st.hours = hours;
    st.days = days;
    st.total = total;
    st.windowHours = windowHours;
    st.maxStart = maxStart;
    st.clampedStart = clampedStart;
    st.clampedSel = clampedSel;
    st.onPan = onPan;
    if (!st.dragging) {
      st.lastEmittedStart = clampedStart;
      st.lastEmittedSel = clampedSel;
    }
    syncHorizonSelection(container, st);
    return;
  }

  st = {
    sig,
    hours,
    days,
    total,
    windowHours,
    maxStart,
    clampedStart,
    clampedSel,
    onPan,
    dragging: false,
    pointerId: null,
    pendingRaf: null,
    pendingTarget: null,
    lastEmittedStart: clampedStart,
    lastEmittedSel: clampedSel,
  };
  horizonBarStates.set(container, st);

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

  const unitLbl = formatUnitLabel(unit);

  const dayBtnsHtml = days
    .map((d, idx) => {
      const peakStr = `${formatSpeed(d.peakWindMph, unit, 0)} ${unitLbl}`;
      return `
        <button
          type="button"
          class="horizon-day-btn ${d.isFoilable ? 'foilable' : 'calm'}"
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
      <div class="horizon-thumb" title="Active ${Math.min(windowHours, total)}h detail window"></div>
      <div class="horizon-cursor-ring" aria-hidden="true"></div>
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
      <button type="button" class="horizon-now-btn hidden" data-horizon-reset="1">← Back to Now</button>
      <span class="horizon-drag-hint">Tap day or scrub bar</span>
    </div>
  `;

  syncHorizonSelection(container, st);

  const emitPan = (newStart, targetIdx, immediate = false) => {
    st.clampedStart = newStart;
    st.clampedSel = targetIdx;
    syncHorizonSelection(container, st);

    const flush = (force = false) => {
      st.pendingRaf = null;
      if (!st.pendingTarget) return;
      const { s, t } = st.pendingTarget;
      st.pendingTarget = null;
      if (!force && s === st.lastEmittedStart && t === st.lastEmittedSel) return;
      st.lastEmittedStart = s;
      st.lastEmittedSel = t;
      if (typeof st.onPan === 'function') st.onPan(s, t);
    };

    st.pendingTarget = { s: newStart, t: targetIdx };
    if (immediate) {
      if (st.pendingRaf) {
        cancelAnimationFrame(st.pendingRaf);
        st.pendingRaf = null;
      }
      flush(true);
    } else if (!st.pendingRaf) {
      st.pendingRaf = requestAnimationFrame(() => flush(false));
    }
  };

  container.querySelectorAll('[data-horizon-day]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const d = st.days[Number(btn.dataset.horizonDay)];
      if (!d) return;
      const targetFocus = d.peakIdx ?? d.startIdx;
      const newStart = Math.max(0, Math.min(st.maxStart, d.startIdx));
      emitPan(newStart, targetFocus, true);
    });
  });

  const resetBtn = container.querySelector('[data-horizon-reset]');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => emitPan(0, 0, true));
  }

  const track = container.querySelector('.horizon-bar-track');
  if (track) {
    const scrubToClientX = (clientX, immediate = false) => {
      const rect = track.getBoundingClientRect();
      if (!rect.width) return;
      const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const targetIdx = Math.round(frac * (st.total - 1));
      const newStart = Math.max(0, Math.min(st.maxStart, targetIdx - Math.floor(st.windowHours / 3)));
      emitPan(newStart, targetIdx, immediate);
    };

    let pointerHandlingTouch = false;

    track.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.pointerType === 'touch') pointerHandlingTouch = true;
      e.preventDefault();
      st.dragging = true;
      st.pointerId = e.pointerId;
      try {
        track.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore synthetic pointer events without active pointerId
      }
      scrubToClientX(e.clientX, true);
    });

    track.addEventListener('pointermove', (e) => {
      if (!st.dragging) return;
      if (st.pointerId != null && e.pointerId != null && e.pointerId !== st.pointerId) return;
      e.preventDefault();
      scrubToClientX(e.clientX, false);
    });

    const endPointer = (e) => {
      if (!st.dragging) return;
      if (st.pointerId != null && e?.pointerId != null && e.pointerId !== st.pointerId) return;
      st.dragging = false;
      st.pointerId = null;
      pointerHandlingTouch = false;
      syncHorizonSelection(container, st);
    };
    track.addEventListener('pointerup', endPointer);
    track.addEventListener('pointercancel', endPointer);

    // Explicit non-passive touch listeners ensure smooth iOS/Android drag without page-scroll hijack
    track.addEventListener(
      'touchstart',
      (e) => {
        if (!e.touches?.length) return;
        e.preventDefault();
        if (pointerHandlingTouch) return;
        st.dragging = true;
        scrubToClientX(e.touches[0].clientX, true);
      },
      { passive: false }
    );
    track.addEventListener(
      'touchmove',
      (e) => {
        if (!e.touches?.length) return;
        e.preventDefault();
        if (!st.dragging || pointerHandlingTouch) return;
        scrubToClientX(e.touches[0].clientX, false);
      },
      { passive: false }
    );
    const endTouch = () => {
      if (pointerHandlingTouch) return;
      st.dragging = false;
      syncHorizonSelection(container, st);
    };
    track.addEventListener('touchend', endTouch, { passive: true });
    track.addEventListener('touchcancel', endTouch, { passive: true });

    track.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        const nextIdx = Math.min(st.total - 1, st.clampedSel + 6);
        const newStart = Math.max(0, Math.min(st.maxStart, nextIdx - Math.floor(st.windowHours / 3)));
        emitPan(newStart, nextIdx, true);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const prevIdx = Math.max(0, st.clampedSel - 6);
        const newStart = Math.max(0, Math.min(st.maxStart, prevIdx - Math.floor(st.windowHours / 3)));
        emitPan(newStart, prevIdx, true);
      }
    });
  }
}

const forecastChartStates = new WeakMap();

function getForecastChartMetrics(container, st) {
  const scroller = container.querySelector('.fc-chart-scroll');
  if (!scroller) return null;
  const svgEl = scroller.querySelector('.fc-scroll-svg');
  const tierEl = container.querySelector('.fc-tier-col');
  const svgHeight = svgEl?.getBoundingClientRect().height || 0;
  const cssScale = svgHeight > 20 ? svgHeight / st.H : scroller.clientHeight > 20 ? scroller.clientHeight / st.H : 1;
  const hourWidthCss = Math.max(4, st.pxPerHour * cssScale);
  const tierW = tierEl?.getBoundingClientRect().width || Math.round(60 * cssScale);
  const usableViewW = Math.max(80, scroller.clientWidth - tierW);
  const visibleHours =
    scroller.clientWidth > 0
      ? Math.max(8, Math.min(st.hoursCount, Math.round(usableViewW / hourWidthCss)))
      : null;
  const maxScrollLeft = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
  return { scroller, cssScale, hourWidthCss, usableViewW, visibleHours, maxScrollLeft };
}

function computeForecastScrollLeft(metrics, st, windowStartIdx, clampedSel) {
  if (!metrics || metrics.maxScrollLeft <= 0) return 0;
  if (windowStartIdx <= 0 && clampedSel <= 0) return 0;
  let targetLeft = Math.max(0, Math.round(windowStartIdx * metrics.hourWidthCss) - (windowStartIdx > 0 ? 16 : 0));
  const selPx = (st.padLeftInner + clampedSel * st.pxPerHour) * metrics.cssScale;
  const leftBound = targetLeft + 14;
  const rightBound = targetLeft + metrics.usableViewW - 22;
  if (selPx < leftBound || selPx > rightBound) {
    targetLeft = Math.round(selPx - metrics.usableViewW * 0.38);
  }
  return Math.max(0, Math.min(metrics.maxScrollLeft, targetLeft));
}

function updateForecastChartCursorInPlace(container, st) {
  const { selectedIdx, times, activeModels, xOf, yOf, windows, hoursCount, dayBarY, axisY } = st;
  const clampedSel = Math.max(0, Math.min(selectedIdx, hoursCount - 1));
  const selX = xOf(clampedSel);
  const selTime = times[clampedSel];

  const cursorLine = container.querySelector('.chart-cursor-line');
  if (cursorLine) {
    cursorLine.setAttribute('x1', selX.toFixed(1));
    cursorLine.setAttribute('x2', selX.toFixed(1));
    cursorLine.setAttribute('y1', String(dayBarY));
    cursorLine.setAttribute('y2', String(axisY));
  }

  const dotsGroup = container.querySelector('.chart-selected-dots');
  if (dotsGroup) {
    dotsGroup.innerHTML = activeModels
      .map((model) => {
        const color = MODEL_COLORS[model.key] || '#0c7c92';
        const pt = st.modelPointMaps.get(model.key)?.get(selTime);
        if (!pt) return '';
        const pieces = [];
        if (pt.gustMph != null) {
          pieces.push(
            `<circle cx="${selX.toFixed(1)}" cy="${yOf(pt.gustMph).toFixed(1)}" r="3.8" fill="var(--surface)" stroke="${color}" stroke-width="1.8" />`
          );
        }
        if (pt.windMph != null) {
          pieces.push(
            `<circle cx="${selX.toFixed(1)}" cy="${yOf(pt.windMph).toFixed(1)}" r="4.6" fill="${color}" stroke="#ffffff" stroke-width="1.6" />`
          );
        }
        return pieces.join('');
      })
      .join('');
  }

  // Keep active window highlight & chip state synchronized in-place
  container.querySelectorAll('.chart-window-chip').forEach((chip) => {
    const idx = Number(chip.dataset.windowIdx);
    const meta = st.windowRanges[idx];
    const isAct = Boolean(meta && clampedSel >= meta.i0 && clampedSel <= meta.i1);
    chip.classList.toggle('active', isAct);
    const bg = chip.querySelector('.chart-window-chip-bg');
    if (bg) bg.setAttribute('opacity', isAct ? '1' : '0.9');
  });
  container.querySelectorAll('[data-window-hl]').forEach((el) => {
    const idx = Number(el.dataset.windowHl);
    const meta = st.windowRanges[idx];
    const isAct = Boolean(meta && clampedSel >= meta.i0 && clampedSel <= meta.i1);
    if (el.tagName.toLowerCase() === 'rect') {
      el.setAttribute('opacity', isAct ? '0.12' : '0.05');
    } else {
      el.setAttribute('stroke-width', isAct ? '3.5' : '2.5');
    }
  });
}

/**
 * Render a larger, directly scrollable & scrubbable multi-model SVG wind chart with a pinned Y-axis,
 * top sunrise/sunset Day/Night ribbon, subtle nighttime shading, unlabeled 1-hour minor ticks,
 * horizontal wind-rating bands, linkified W1/W2 chips, and dotted gust curves for all models.
 * Keeps its scrollable DOM persistent across selection & scroll updates for 60fps mobile/desktop fluidity.
 */
export function renderMultiModelChart(
  container,
  models,
  unit = 'mph',
  selectedIndex = 0,
  onSelectHour = null,
  windows = [],
  onSelectWindow = null,
  timesOverride = null,
  daily = [],
  options = null
) {
  if (!container) return;
  const activeModels = (models || []).filter((m) => m.points && m.points.length > 0);
  if (!activeModels.length) {
    container.innerHTML = '<div class="empty-state">Forecast data unavailable.</div>';
    forecastChartStates.delete(container);
    return;
  }

  let times;
  if (Array.isArray(timesOverride) && timesOverride.length > 0) {
    times = timesOverride;
  } else {
    const now = Date.now();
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
    forecastChartStates.delete(container);
    return;
  }

  const windowStartIdx = options?.windowStartIdx ?? 0;
  const onViewportScroll = options?.onViewportScroll || null;
  const syncScrollToWindow = Boolean(options?.syncScrollToWindow);

  // Structural signature: rebuild full SVG ONLY when models, times, unit, or windows actually change
  const sig = [
    unit,
    hoursCount,
    times[0],
    times[hoursCount - 1],
    activeModels.map((m) => `${m.key}:${m.points.length}:${m.points[0]?.windMph ?? ''}`).join(','),
    (windows || []).map((w) => `${w.start}-${w.end}`).join('|'),
    (daily || []).length,
  ].join('||');

  let st = forecastChartStates.get(container);
  if (st && st.sig === sig && container.querySelector('.fc-chart-scroll')) {
    st.selectedIdx = selectedIndex;
    st.onSelectHour = onSelectHour;
    st.onSelectWindow = onSelectWindow;
    st.onViewportScroll = onViewportScroll;
    updateForecastChartCursorInPlace(container, st);

    const metrics = getForecastChartMetrics(container, st);
    if (syncScrollToWindow && !st.dragging && metrics) {
      // Explicit external navigation (Back to Now, day pill, consensus bar, window card) cancels pending scroll settle
      if (st.scrollIdleTimer) {
        clearTimeout(st.scrollIdleTimer);
        st.scrollIdleTimer = null;
      }
      if (st.scrollRaf) {
        cancelAnimationFrame(st.scrollRaf);
        st.scrollRaf = null;
      }
      st.userScrolling = false;
      const clamped = Math.max(0, Math.min(selectedIndex, st.hoursCount - 1));
      const targetLeft = computeForecastScrollLeft(metrics, st, windowStartIdx, clamped);
      if (Math.abs(metrics.scroller.scrollLeft - targetLeft) > 3) {
        st.expectedProgrammaticLeft = targetLeft;
        st.programmaticScrollUntil = performance.now() + 140;
        metrics.scroller.scrollLeft = targetLeft;
      }
    }
    return metrics?.visibleHours ? { visibleHours: metrics.visibleHours } : null;
  }

  let maxMph = 18;
  const modelPointMaps = new Map();
  for (const model of activeModels) {
    const map = new Map();
    for (const pt of model.points) map.set(pt.time, pt);
    modelPointMaps.set(model.key, map);
    for (const t of times) {
      const pt = map.get(t);
      if (!pt) continue;
      if (pt.windMph != null) maxMph = Math.max(maxMph, pt.windMph);
      if (pt.gustMph != null) maxMph = Math.max(maxMph, pt.gustMph);
    }
  }
  maxMph = Math.ceil((maxMph + 3) / 5) * 5;

  const H = 282;
  const padT = 40;
  const padB = 42;
  const plotH = H - padT - padB;
  const dayBarY = padT - 14;
  const dayBarH = 11;
  const axisY = padT + plotH;

  // Generous per-hour horizontal spacing so full 10-day chart is comfortably scrollable & finger-friendly
  const pxPerHour = hoursCount > 48 ? 20 : Math.max(20, Math.round(640 / Math.max(1, hoursCount - 1)));
  const padLeftInner = 22; // Keeps initial day label ("Wed 23") cleanly clear of left axis border
  const padRightInner = 70; // Keeps trailing hours clear of pinned right tier gutter
  const plotW = Math.max(320, (hoursCount - 1) * pxPerHour);
  const totalW = padLeftInner + plotW + padRightInner;

  const xOf = (i) => padLeftInner + (hoursCount > 1 ? i * pxPerHour : plotW / 2);
  const yOf = (mph) => padT + plotH - (Math.min(mph, maxMph) / maxMph) * plotH;

  // Day / Night indicator ribbon along the top of the plot + subtle nighttime plot shading
  const daylight = classifyDaylightHours(times, daily);
  const nightShadeSvg = daylight.spans
    .filter((sp) => !sp.isDay)
    .map((sp) => {
      const x0 = padLeftInner + sp.startFrac * plotW;
      const w = Math.max(0, (sp.endFrac - sp.startFrac) * plotW);
      if (w < 1) return '';
      return `<rect x="${x0.toFixed(1)}" y="${padT}" width="${w.toFixed(1)}" height="${plotH}" class="chart-night-shade" />`;
    })
    .join('');

  const dayNightRibbonSvg = daylight.spans
    .map((sp) => {
      const x0 = padLeftInner + sp.startFrac * plotW;
      const w = Math.max(0, (sp.endFrac - sp.startFrac) * plotW);
      if (w < 0.8) return '';
      const midX = x0 + w / 2;
      const showGlyph = w >= 26;
      const cls = sp.isDay ? 'chart-day-seg' : 'chart-night-seg';
      const glyph = sp.isDay ? '☀' : '☾';
      const glyphCls = sp.isDay ? 'chart-day-glyph' : 'chart-night-glyph';
      return `
        <rect x="${x0.toFixed(1)}" y="${dayBarY}" width="${w.toFixed(1)}" height="${dayBarH}" class="${cls}" />
        ${
          showGlyph
            ? `<text x="${midX.toFixed(1)}" y="${(dayBarY + dayBarH - 1.8).toFixed(1)}" text-anchor="middle" class="${glyphCls}">${glyph}</text>`
            : ''
        }
      `;
    })
    .join('');

  // Horizontal wind-rating zone bands across the full scrollable width
  const ratingBandsSvg = TIER_BANDS.map((band) => {
    if (band.min >= maxMph) return '';
    const topMph = Math.min(band.max, maxMph);
    const yTop = yOf(topMph);
    const yBot = yOf(band.min);
    const h = Math.max(0, yBot - yTop);
    if (h < 2) return '';
    return `<rect x="${padLeftInner}" y="${yTop.toFixed(1)}" width="${plotW}" height="${h.toFixed(1)}" fill="${band.fill}" opacity="${band.opacity}" />`;
  }).join('');

  // Pinned right-edge tier labels SVG (stays visible while scrolling horizontally across all 10 days)
  const tierLabelsSvg = TIER_BANDS.map((band) => {
    if (band.min >= maxMph) return '';
    const topMph = Math.min(band.max, maxMph);
    const yTop = yOf(topMph);
    const yBot = yOf(band.min);
    const h = Math.max(0, yBot - yTop);
    if (h < 13) return '';
    const midY = (yTop + yBot) / 2 + 3.5;
    return `<text x="6" y="${midY.toFixed(1)}" text-anchor="start" fill="${band.fill}" class="chart-tier-label">${band.label}</text>`;
  }).join('');

  const clampedSel = Math.max(0, Math.min(selectedIndex, hoursCount - 1));
  const chartStartTs = Date.parse(times[0]);
  const chartEndTs = Date.parse(times[hoursCount - 1]);

  // Vertical highlight brackets + clickable W1/W2..W8 chips across full scrollable horizon
  const windowHighlightsList = [];
  const windowChipsList = [];
  const windowRanges = [];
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
    windowRanges[idx] = { i0, i1 };
    const x0 = xOf(i0);
    const x1 = Math.max(x0 + 18, xOf(i1));
    const winTier = classifyWindTier(win.peakWindMph, win.peakGustMph);
    const col = TIER_HEX[winTier.tier] || '#0f9d8a';
    const midX = Math.max(padLeftInner + 20, Math.min(padLeftInner + plotW - 20, (x0 + x1) / 2));
    const isActive = clampedSel >= i0 && clampedSel <= i1;

    windowHighlightsList.push(`
      <rect data-window-hl="${idx}" x="${x0.toFixed(1)}" y="${padT}" width="${(x1 - x0).toFixed(1)}" height="${plotH}" fill="${col}" opacity="${isActive ? '0.12' : '0.05'}" />
      <line data-window-hl="${idx}" x1="${x0.toFixed(1)}" y1="${padT}" x2="${x1.toFixed(1)}" y2="${padT}" stroke="${col}" stroke-width="${isActive ? '3.5' : '2.5'}" stroke-linecap="round" />
    `);

    windowChipsList.push(`
      <a href="#window-card-${idx}" class="chart-window-chip ${isActive ? 'active' : ''}" data-window-idx="${idx}" tabindex="0" aria-label="Jump to foiling window W${idx + 1} details below">
        <title>Jump to W${idx + 1} details below</title>
        <rect x="${(midX - 19).toFixed(1)}" y="4" width="38" height="17" rx="8.5" fill="${col}" opacity="${isActive ? '1' : '0.9'}" class="chart-window-chip-bg" />
        <text x="${midX.toFixed(1)}" y="15.5" text-anchor="middle" fill="#ffffff" font-size="10" font-weight="700" font-family="var(--font-mono)">W${idx + 1}↓</text>
      </a>
    `);
  });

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
    const byTime = modelPointMaps.get(model.key);
    const coords = [];
    for (let i = 0; i < times.length; i++) {
      const pt = byTime?.get(times[i]);
      if (pt && pt.windMph != null) {
        coords.push(`${xOf(i).toFixed(1)},${yOf(pt.windMph).toFixed(1)}`);
      }
    }
    if (coords.length < 2) return '';
    return `<polyline fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="${coords.join(' ')}" />`;
  });

  // Dotted gust lines for every active forecast model
  const gustPaths = activeModels.map((model) => {
    const color = MODEL_COLORS[model.key] || '#0c7c92';
    const byTime = modelPointMaps.get(model.key);
    const coords = [];
    for (let i = 0; i < times.length; i++) {
      const pt = byTime?.get(times[i]);
      if (pt && pt.gustMph != null) {
        coords.push(`${xOf(i).toFixed(1)},${yOf(pt.gustMph).toFixed(1)}`);
      }
    }
    if (coords.length < 2) return '';
    return `<polyline fill="none" stroke="${color}" stroke-width="1.45" stroke-dasharray="2 3.5" stroke-linecap="round" opacity="0.62" points="${coords.join(' ')}" />`;
  });

  // Clock-aligned 4-hour labeled ticks (12a/4a/8a/12p/4p/8p) + minor 1-hour ticks + midnight dividers
  const xTickMarks = [];
  const xTicks = [];
  const dayDividers = [];
  let lastDayTagged = '';
  for (let i = 0; i < hoursCount; i++) {
    const x = xOf(i).toFixed(1);
    const t = times[i];
    const dateKey = String(t).slice(0, 10);
    const hrMatch = String(t).match(/T(\d{2}):/);
    const hr = hrMatch ? Number(hrMatch[1]) : i % 24;
    const isMidnight = i > 0 && hr === 0;
    const nextMajorDelta = hr % 4 === 0 ? 0 : 4 - (hr % 4);
    const isStartMajor = i === 0 && nextMajorDelta >= 2;
    const isMajor = hr % 4 === 0 || isStartMajor;
    if (isMidnight) {
      dayDividers.push(
        `<line x1="${x}" y1="${padT}" x2="${x}" y2="${axisY}" class="chart-day-divider" />`
      );
    }
    if (isMajor) {
      xTickMarks.push(
        `<line x1="${x}" y1="${axisY}" x2="${x}" y2="${axisY + 6.5}" class="chart-tick-major" />`
      );
      const lbl = formatHourShort(t);
      const showDay = dateKey !== lastDayTagged && (isMidnight || lastDayTagged === '');
      if (showDay) lastDayTagged = dateKey;
      xTicks.push(
        `<text x="${x}" y="${H - 18}" text-anchor="middle" class="chart-axis-text">${lbl}</text>`
      );
      if (showDay) {
        xTicks.push(
          `<text x="${x}" y="${H - 4}" text-anchor="middle" class="chart-axis-day">${formatDayShortFromIso(t)}</text>`
        );
      }
    } else {
      xTickMarks.push(
        `<line x1="${x}" y1="${axisY}" x2="${x}" y2="${axisY + 3.5}" class="chart-tick-minor" />`
      );
    }
  }

  const colW = pxPerHour;
  const hitRects = times.map((t, i) => {
    const x = xOf(i) - colW / 2;
    return `<rect x="${Math.max(padLeftInner, x).toFixed(1)}" y="${dayBarY}" width="${colW.toFixed(1)}" height="${plotH + (padT - dayBarY)}" fill="transparent" class="chart-hit" data-hour-idx="${i}" />`;
  });

  const yAxisW = 46;
  const tierGutterW = 60;
  const yAxisSvg = `
    <svg width="${yAxisW}" height="${H}" viewBox="0 0 ${yAxisW} ${H}" class="fc-yaxis-svg" style="aspect-ratio:${yAxisW} / ${H};" aria-hidden="true">
      <text x="${yAxisW - 7}" y="15" text-anchor="end" class="chart-unit-text">${formatUnitLabel(unit)}</text>
      ${yTicks
        .map((v) => {
          const y = yOf(v).toFixed(1);
          return `<text x="${yAxisW - 7}" y="${Number(y) + 3.5}" text-anchor="end" class="chart-axis-text">${formatSpeed(v, unit)}</text>`;
        })
        .join('')}
    </svg>
  `;

  const tierGutterSvg = `
    <svg width="${tierGutterW}" height="${H}" viewBox="0 0 ${tierGutterW} ${H}" class="fc-tier-svg" style="aspect-ratio:${tierGutterW} / ${H};" aria-hidden="true">
      <text x="6" y="${(dayBarY + dayBarH - 1.8).toFixed(1)}" text-anchor="start" class="chart-daynight-lbl">☀/☾</text>
      ${tierLabelsSvg}
    </svg>
  `;

  container.innerHTML = `
    <div class="fc-chart-shell">
      <div class="fc-yaxis-col">${yAxisSvg}</div>
      <div class="fc-chart-scroll" role="region" aria-label="Scrollable multi-day wind forecast chart">
        <svg width="${totalW}" height="${H}" viewBox="0 0 ${totalW} ${H}" class="wind-svg fc-scroll-svg" style="aspect-ratio:${totalW} / ${H};" role="img" aria-label="Multi-model wind and gust forecast chart with daylight indicator and wind rating zones">
          <defs>
            <clipPath id="fcDayRibbonClip">
              <rect x="${padLeftInner}" y="${dayBarY}" width="${plotW}" height="${dayBarH}" rx="4" />
            </clipPath>
          </defs>
          <!-- Subtle nighttime shading behind plot -->
          ${nightShadeSvg}
          <!-- Rating tier horizontal bands -->
          ${ratingBandsSvg}
          <!-- Day boundary vertical dividers -->
          ${dayDividers.join('')}
          <!-- Window vertical highlights matching Foiling Windows table -->
          ${windowHighlightsList.join('')}
          <!-- Top Day / Night visual ribbon -->
          <g clip-path="url(#fcDayRibbonClip)" class="chart-daynight-ribbon" aria-label="Daylight and nighttime periods">
            ${dayNightRibbonSvg}
          </g>
          <!-- Horizontal gridlines -->
          ${yTicks
            .map((v) => {
              const y = yOf(v).toFixed(1);
              return `<line x1="${padLeftInner}" y1="${y}" x2="${padLeftInner + plotW}" y2="${y}" class="chart-grid-line" />`;
            })
            .join('')}
          <!-- X axis baseline & hourly ticks (major 4h + minor 1h) -->
          <line x1="${padLeftInner}" y1="${axisY}" x2="${padLeftInner + plotW}" y2="${axisY}" class="chart-axis-line" />
          ${xTickMarks.join('')}
          <!-- 8 mph wingfoiling baseline -->
          <line x1="${padLeftInner}" y1="${baselineY.toFixed(1)}" x2="${padLeftInner + plotW}" y2="${baselineY.toFixed(1)}" class="chart-baseline-line" />
          <text x="${padLeftInner + 8}" y="${(baselineY + 13).toFixed(1)}" text-anchor="start" class="chart-baseline-label">${baselineLabel}</text>
          <!-- Selected hour indicator -->
          <line x1="0" y1="${dayBarY}" x2="0" y2="${axisY}" class="chart-cursor-line" />
          <!-- Dotted gust curves for all models -->
          ${gustPaths.join('')}
          <!-- Solid sustained wind curves -->
          ${modelPaths.join('')}
          <!-- Selected hour markers for each active model -->
          <g class="chart-selected-dots"></g>
          <!-- X axis labels -->
          ${xTicks.join('')}
          <!-- Interactive hit columns -->
          ${hitRects.join('')}
          <!-- Linkified W1/W2 window chips on top so clicks always hit them -->
          ${windowChipsList.join('')}
        </svg>
      </div>
      <div class="fc-tier-col" aria-hidden="true">${tierGutterSvg}</div>
    </div>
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
      <span class="legend-item">
        <span class="legend-day-swatch"></span>
        <span>☀ Day</span>
      </span>
      <span class="legend-item">
        <span class="legend-night-swatch"></span>
        <span>☾ Night</span>
      </span>
      <span class="legend-item legend-scroll-hint">↔ Swipe or drag graph to scroll</span>
    </div>
  `;

  st = {
    sig,
    H,
    dayBarY,
    axisY,
    pxPerHour,
    padLeftInner,
    hoursCount,
    times,
    activeModels,
    modelPointMaps,
    windows,
    windowRanges,
    selectedIdx: clampedSel,
    xOf,
    yOf,
    onSelectHour,
    onSelectWindow,
    onViewportScroll,
    dragging: false,
    userScrolling: false,
    expectedProgrammaticLeft: null,
    programmaticScrollUntil: 0,
    lastScrolledStart: -1,
    lastScrolledFocus: -1,
    scrollRaf: null,
    scrollIdleTimer: null,
    suppressClickUntil: 0,
  };
  forecastChartStates.set(container, st);
  updateForecastChartCursorInPlace(container, st);

  const initMetrics = getForecastChartMetrics(container, st);
  const scroller = initMetrics?.scroller || container.querySelector('.fc-chart-scroll');
  if (scroller) {
    // Position initial viewport at requested windowStartIdx / selectedIdx
    if ((windowStartIdx > 0 || clampedSel > 0) && initMetrics && initMetrics.maxScrollLeft > 0) {
      const targetLeft = computeForecastScrollLeft(initMetrics, st, windowStartIdx, clampedSel);
      if (targetLeft > 0) {
        st.expectedProgrammaticLeft = targetLeft;
        st.programmaticScrollUntil = performance.now() + 140;
        scroller.scrollLeft = targetLeft;
      }
    }

    const isProgrammaticEcho = () => {
      if (st.expectedProgrammaticLeft == null) return false;
      if (performance.now() >= st.programmaticScrollUntil) {
        st.expectedProgrammaticLeft = null;
        return false;
      }
      if (Math.abs(scroller.scrollLeft - st.expectedProgrammaticLeft) <= 4) {
        return true;
      }
      // User already scrolled away from programmatic target — clear guard immediately!
      st.expectedProgrammaticLeft = null;
      return false;
    };

    // Sync direct horizontal scroll (touch swipe, trackpad, scrollbar, mouse drag) back to consensus bar & readout
    const emitScrollSync = (settled = false) => {
      if (isProgrammaticEcho()) return;
      const metrics = getForecastChartMetrics(container, st);
      if (!metrics || metrics.scroller.clientWidth <= 0) return;
      const visibleHours = metrics.visibleHours || 24;
      const newStart = Math.max(
        0,
        Math.min(st.hoursCount - 1, Math.round(scroller.scrollLeft / metrics.hourWidthCss))
      );
      const scrollFrac =
        metrics.maxScrollLeft > 0
          ? Math.max(0, Math.min(1, scroller.scrollLeft / metrics.maxScrollLeft))
          : 0;
      const focusIdx =
        metrics.maxScrollLeft > 0
          ? Math.round(scrollFrac * (st.hoursCount - 1))
          : st.selectedIdx;
      if (!settled && newStart === st.lastScrolledStart && focusIdx === st.lastScrolledFocus) return;
      st.lastScrolledStart = newStart;
      st.lastScrolledFocus = focusIdx;
      st.selectedIdx = focusIdx;
      updateForecastChartCursorInPlace(container, st);
      if (typeof st.onViewportScroll === 'function') {
        st.onViewportScroll(newStart, focusIdx, visibleHours, settled);
      }
    };

    scroller.addEventListener(
      'scroll',
      () => {
        if (isProgrammaticEcho()) return;
        st.userScrolling = true;
        if (!st.scrollRaf) {
          st.scrollRaf = requestAnimationFrame(() => {
            st.scrollRaf = null;
            emitScrollSync(false);
          });
        }
        if (st.scrollIdleTimer) clearTimeout(st.scrollIdleTimer);
        st.scrollIdleTimer = setTimeout(() => {
          st.userScrolling = false;
          emitScrollSync(true);
        }, 120);
      },
      { passive: true }
    );

    // Desktop mouse drag-to-scroll directly on the chart (touch uses native momentum scroll!)
    let dragStartX = 0;
    let dragStartLeft = 0;
    let movedPx = 0;
    scroller.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      if (e.target.closest('.chart-window-chip')) return;
      st.dragging = true;
      dragStartX = e.clientX;
      dragStartLeft = scroller.scrollLeft;
      movedPx = 0;
      scroller.classList.add('is-grabbing');
      try {
        scroller.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore synthetic events without active pointerId
      }
    });
    scroller.addEventListener('pointermove', (e) => {
      if (!st.dragging) return;
      const dx = e.clientX - dragStartX;
      movedPx = Math.max(movedPx, Math.abs(dx));
      if (movedPx > 4) {
        scroller.scrollLeft = Math.max(0, dragStartLeft - dx);
      }
    });
    const endMouseDrag = (e) => {
      if (!st.dragging) return;
      st.dragging = false;
      scroller.classList.remove('is-grabbing');
      if (movedPx > 5) {
        st.suppressClickUntil = performance.now() + 180;
        emitScrollSync(true);
      }
      try {
        if (e?.pointerId != null) scroller.releasePointerCapture?.(e.pointerId);
      } catch {
        // Ignore
      }
    };
    scroller.addEventListener('pointerup', endMouseDrag);
    scroller.addEventListener('pointercancel', endMouseDrag);

    // Tap / click any hour column to inspect exact model values
    scroller.addEventListener('click', (e) => {
      if (performance.now() < st.suppressClickUntil) return;
      const chip = e.target.closest('.chart-window-chip');
      if (chip) {
        e.preventDefault();
        e.stopPropagation();
        if (typeof st.onSelectWindow === 'function') {
          st.onSelectWindow(Number(chip.dataset.windowIdx));
        }
        return;
      }
      const hit = e.target.closest('.chart-hit');
      if (hit && typeof st.onSelectHour === 'function') {
        const idx = Number(hit.dataset.hourIdx);
        st.selectedIdx = idx;
        updateForecastChartCursorInPlace(container, st);
        st.onSelectHour(idx);
      }
    });
  }

  container.querySelectorAll('.chart-window-chip').forEach((chip) => {
    chip.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        if (typeof st.onSelectWindow === 'function') {
          st.onSelectWindow(Number(chip.dataset.windowIdx));
        }
      }
    });
  });

  return initMetrics?.visibleHours ? { visibleHours: initMetrics.visibleHours } : null;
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

/* ==========================================================================
   Animated Lake Washington Wind Vector Simulation Map (Past + Live + Forecast)
   Layered SVG Geography + Canvas Heatmap + 60fps Streamline Particles + Timeline
   ========================================================================== */

const SIM_MAP_BOUNDS = {
  minLat: 47.438,
  maxLat: 47.782,
  minLon: -122.385,
  maxLon: -122.155,
  W: 520,
  H: 430,
  padX: 16,
  padY: 18,
};

function simProj(lat, lon) {
  const { minLat, maxLat, minLon, maxLon, W, H, padX, padY } = SIM_MAP_BOUNDS;
  const mapW = W - padX * 2;
  const mapH = H - padY * 2;
  return [
    padX + ((lon - minLon) / (maxLon - minLon)) * mapW,
    padY + ((maxLat - lat) / (maxLat - minLat)) * mapH,
  ];
}

function simUnproj(x, y) {
  const { minLat, maxLat, minLon, maxLon, W, H, padX, padY } = SIM_MAP_BOUNDS;
  const mapW = W - padX * 2;
  const mapH = H - padY * 2;
  const lon = minLon + ((x - padX) / mapW) * (maxLon - minLon);
  const lat = maxLat - ((y - padY) / mapH) * (maxLat - minLat);
  return [lat, lon];
}

function simPointsAttr(coords) {
  return coords
    .map(([lat, lon]) => {
      const [x, y] = simProj(lat, lon);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

function formatScrubberHour(frame) {
  if (!frame) return '';
  if (frame.kind === 'live') return 'LIVE';
  const d = new Date(frame.ts);
  if (Number.isNaN(d.getTime())) return '';
  const h = d.getHours();
  if (h === 0) return '12a';
  if (h === 12) return '12p';
  return h > 12 ? `${h - 12}p` : `${h}a`;
}

function formatScrubberDateTime(frame) {
  if (!frame) return '';
  const d = new Date(frame.ts);
  if (Number.isNaN(d.getTime())) return '';
  const wd = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const tm = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: frame.kind === 'live' ? '2-digit' : undefined });
  return `${wd} · ${tm}`;
}

function buildStationMarkersSvg(stations = [], unit = 'mph', selectedKey = null, simEnabled = true) {
  const { minLat, maxLat, minLon, maxLon, W, H, padY } = SIM_MAP_BOUNDS;
  const withCoords = (stations || []).filter((s) => s.lat != null && s.lon != null);
  const withWind = withCoords.filter((s) => s.windMph != null);
  let valid = withWind.length ? withWind : withCoords;
  if (valid.length > 10) {
    const primary = valid.filter((s) => s.onLake || !/wsdot roadway/i.test(s.sub || ''));
    const extras = valid.filter((s) => !primary.includes(s));
    valid = [...primary, ...extras].slice(0, 10);
  }
  const placed = valid.map((st, idx) => {
    const isNorthOffMap = st.lat > maxLat - 0.008;
    const rawLat = Math.max(minLat + 0.006, Math.min(maxLat - 0.012, st.lat));
    const rawLon = Math.max(minLon + 0.015, Math.min(maxLon - 0.015, st.lon));
    const [ax, ay] = simProj(rawLat, rawLon);
    return {
      st,
      key: st.key || st.name,
      idx,
      isNorthOffMap,
      ax,
      ay,
      bx: isNorthOffMap ? Math.max(ax, 275) : ax,
      by: isNorthOffMap ? padY + 32 : ay,
    };
  });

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

  for (let pass = 0; pass < 8; pass++) {
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i];
        const b = placed[j];
        const dx = b.bx - a.bx;
        const dy = b.by - a.by;
        const minDx = 96;
        const minDy = 36;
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

  for (const p of placed) {
    p.bx = Math.max(54, Math.min(W - 54, p.bx));
    // Keep clear of top-left status badge and bottom-left Play button
    const topSafe = p.bx < 260 ? 58 : 34;
    p.by = Math.max(topSafe, Math.min(H - 36, p.by));
  }

  const unitLbl = formatUnitLabel(unit);
  const svg = placed
    .map((p) => {
      const { st, key, ax, ay, bx, by, isNorthOffMap } = p;
      const col = simEnabled
        ? windSpeedToColor(st.windMph).hex
        : TIER_HEX[classifyWindTier(st.windMph, st.gustMph).tier] || '#64748b';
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
              ? `<line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="${col}" stroke-width="1.3" stroke-dasharray="2 2" opacity="0.82" />`
              : ''
          }
          ${
            !isNorthOffMap
              ? `<circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="4" fill="${col}" stroke="#ffffff" stroke-width="1.6" />`
              : ''
          }
          <g transform="translate(${bx.toFixed(1)}, ${by.toFixed(1)})">
            <rect x="-46" y="-15" width="92" height="30" rx="10" class="map-pill-bg ${simEnabled ? 'sim-pill' : ''}" stroke="${col}" stroke-width="${isSelected ? '2.6' : '1.6'}" />
            <circle cx="-30" cy="0" r="10" fill="${col}" />
            ${
              st.dirDeg != null
                ? `<g transform="translate(-30, 0) rotate(${rot})">
                     <path d="M0 -6 L4.3 5 L0 2.5 L-4.3 5 Z" fill="#ffffff" />
                   </g>`
                : `<circle cx="-30" cy="0" r="2.5" fill="#ffffff" />`
            }
            <text x="-15" y="-1.5" class="map-pill-spd ${simEnabled ? 'sim-pill-spd' : ''}" fill="${simEnabled ? '#ffffff' : col}">${spd}${gst ? ` ${gst}` : ` ${unitLbl}`}</text>
            <text x="-15" y="10" class="map-pill-name ${simEnabled ? 'sim-pill-name' : ''}">${lbl}</text>
          </g>
        </g>
      `;
    })
    .join('');

  return { svg, placed };
}

/**
 * Create a reusable animated Wind Vector Simulation Map controller (Past + Live + Forecast).
 * Reuses its DOM & canvases across timeline scrubs so 60fps streamlines and playback stay butter-smooth.
 */
export function createWindVectorMap(container) {
  const { W, H } = SIM_MAP_BOUNDS;
  const GRID_W = 36;
  const GRID_H = 30;
  const HEAT_W = 52;
  const HEAT_H = 43;
  const PARTICLE_COUNT = 210;

  let mounted = false;
  let simEnabled = true;
  let isVisible = true;
  let isPlaying = false;
  let rafId = null;
  let playTimer = null;
  let lastTickMs = 0;

  let currentTimeline = { frames: [], liveIndex: 0 };
  let currentIdx = 0;
  let currentUnit = 'mph';
  let currentModelKey = 'consensus';
  let currentSelectedKey = null;
  let currentPlaced = [];
  let callbacks = {};

  // Precomputed bilinear vector grid for O(1) particle lookup per animation frame
  let gridU = new Float32Array(GRID_W * GRID_H);
  let gridV = new Float32Array(GRID_W * GRID_H);
  let gridSpd = new Float32Array(GRID_W * GRID_H);

  // Offscreen heatmap canvas (rebuilt ONLY on frame change, never per animation frame)
  const heatOff = document.createElement('canvas');
  heatOff.width = HEAT_W;
  heatOff.height = HEAT_H;
  const heatOffCtx = heatOff.getContext('2d');

  // Particle pool
  const particles = Array.from({ length: PARTICLE_COUNT }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    age: Math.floor(Math.random() * 68),
    maxAge: 46 + Math.floor(Math.random() * 44),
  }));

  let scaleBarEl = null;
  let stageEl = null;
  let heatCanvas = null;
  let heatCtx = null;
  let partCanvas = null;
  let partCtx = null;
  let markersSvgEl = null;
  let statusBadgeEl = null;
  let playBtnEl = null;
  let timelineEl = null;

  const prefersReducedMotion = () =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function buildBaseGeographySvg() {
    const [b520x1, b520y1] = simProj(47.640, -122.278);
    const [b520x2, b520y2] = simProj(47.639, -122.233);
    const [b90x1, b90y1] = simProj(47.590, -122.286);
    const [b90x2, b90y2] = simProj(47.590, -122.240);
    const [b90ex1, b90ey1] = simProj(47.584, -122.214);
    const [b90ex2, b90ey2] = simProj(47.581, -122.199);

    const landmarks = [
      { text: 'SHORELINE', lat: 47.748, lon: -122.338, cls: 'map-city' },
      { text: 'SEATTLE', lat: 47.658, lon: -122.342, cls: 'map-city' },
      { text: 'KIRKLAND', lat: 47.680, lon: -122.186, cls: 'map-city' },
      { text: 'BELLEVUE', lat: 47.614, lon: -122.185, cls: 'map-city' },
      { text: 'MERCER IS.', lat: 47.562, lon: -122.230, cls: 'map-island-lbl' },
      { text: 'RENTON', lat: 47.482, lon: -122.188, cls: 'map-city' },
      { text: 'SEATAC', lat: 47.456, lon: -122.332, cls: 'map-spot-lbl' },
      { text: 'Newcastle', lat: 47.542, lon: -122.186, cls: 'map-spot-lbl' },
    ];

    return `
      <svg viewBox="0 0 ${W} ${H}" class="wind-sim-base-svg" aria-hidden="true">
        <rect x="0" y="0" width="${W}" height="${H}" class="map-land" />
        <polygon points="${simPointsAttr(PUGET_SOUND_POLY)}" class="map-water-sound" />
        <polygon points="${simPointsAttr(LAKE_UNION_POLY)}" class="map-water" />
        <polygon points="${simPointsAttr(LAKE_WA_POLY)}" class="map-water" />
        <polygon points="${simPointsAttr(MERCER_ISLAND_POLY)}" class="map-island" />
        <line x1="${b520x1.toFixed(1)}" y1="${b520y1.toFixed(1)}" x2="${b520x2.toFixed(1)}" y2="${b520y2.toFixed(1)}" class="map-bridge" />
        <line x1="${b90x1.toFixed(1)}" y1="${b90y1.toFixed(1)}" x2="${b90x2.toFixed(1)}" y2="${b90y2.toFixed(1)}" class="map-bridge" />
        <line x1="${b90ex1.toFixed(1)}" y1="${b90ey1.toFixed(1)}" x2="${b90ex2.toFixed(1)}" y2="${b90ey2.toFixed(1)}" class="map-bridge" />
        ${landmarks
          .map((lm) => {
            const [x, y] = simProj(lm.lat, lm.lon);
            return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" class="${lm.cls}">${lm.text}</text>`;
          })
          .join('')}
        <g transform="translate(${W - 24}, 24)">
          <circle r="12" class="map-compass-bg" />
          <path d="M0 -7.5 L3.2 2.8 L0 0.8 L-3.2 2.8 Z" fill="var(--accent)" />
          <text y="9.5" text-anchor="middle" class="map-compass-n">N</text>
        </g>
      </svg>
    `;
  }

  function renderScaleBar() {
    if (!scaleBarEl) return;
    const maxMph = 40;
    const stopsCss = WIND_COLOR_STOPS.map(
      (s) => `rgb(${s.r},${s.g},${s.b}) ${Math.min(100, (s.mph / maxMph) * 100).toFixed(1)}%`
    ).join(', ');
    const ticks = [0, 5, 10, 15, 20, 25, 30, 40];
    const unitLbl = formatUnitLabel(currentUnit);
    scaleBarEl.style.background = `linear-gradient(90deg, ${stopsCss})`;
    scaleBarEl.innerHTML = `
      <span class="wind-scale-unit mono">${unitLbl}</span>
      ${ticks.map((v) => `<span class="wind-scale-tick mono">${formatSpeed(v, currentUnit, 0)}</span>`).join('')}
    `;
  }

  function mountIfNeeded() {
    if (mounted || !container) return;
    container.innerHTML = `
      <div class="wind-sim-shell">
        <div class="wind-scale-bar" aria-label="Wind speed color scale"></div>
        <div class="wind-sim-stage" role="region" aria-label="Lake Washington animated wind vector map">
          ${buildBaseGeographySvg()}
          <canvas class="wind-sim-heatmap" width="${W}" height="${H}"></canvas>
          <canvas class="wind-sim-particles" width="${W}" height="${H}"></canvas>
          <svg viewBox="0 0 ${W} ${H}" class="wind-sim-markers-svg"></svg>
          <div class="wind-sim-badge mono"></div>
          <button type="button" class="wind-sim-play-btn" aria-label="Play wind timeline animation" title="Play / Pause wind simulation">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
          </button>
        </div>
        <div class="wind-sim-timeline"></div>
      </div>
    `;

    scaleBarEl = container.querySelector('.wind-scale-bar');
    stageEl = container.querySelector('.wind-sim-stage');
    heatCanvas = container.querySelector('.wind-sim-heatmap');
    partCanvas = container.querySelector('.wind-sim-particles');
    markersSvgEl = container.querySelector('.wind-sim-markers-svg');
    statusBadgeEl = container.querySelector('.wind-sim-badge');
    playBtnEl = container.querySelector('.wind-sim-play-btn');
    timelineEl = container.querySelector('.wind-sim-timeline');

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    heatCanvas.width = W;
    heatCanvas.height = H;
    heatCtx = heatCanvas.getContext('2d');

    partCanvas.width = Math.round(W * dpr);
    partCanvas.height = Math.round(H * dpr);
    partCtx = partCanvas.getContext('2d');
    partCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    playBtnEl.addEventListener('click', () => {
      setPlaying(!isPlaying);
    });

    markersSvgEl.addEventListener('click', (e) => {
      const target = e.target.closest('[data-map-station]');
      if (!target) return;
      const idx = Number(target.dataset.mapStation);
      const item = currentPlaced[idx];
      if (item && typeof callbacks.onSelectStation === 'function') {
        callbacks.onSelectStation(item.st);
      }
    });

    document.addEventListener('visibilitychange', syncAnimationLoop);
    mounted = true;
  }

  function rebuildFieldGrid(fieldPoints) {
    // 1. Precompute velocity lookup grid (36x30)
    for (let gy = 0; gy < GRID_H; gy++) {
      const y = (gy / (GRID_H - 1)) * H;
      for (let gx = 0; gx < GRID_W; gx++) {
        const x = (gx / (GRID_W - 1)) * W;
        const [lat, lon] = simUnproj(x, y);
        const s = sampleWindField(fieldPoints, lat, lon);
        const idx = gy * GRID_W + gx;
        gridU[idx] = s.u;
        gridV[idx] = s.v;
        gridSpd[idx] = s.windMph;
      }
    }

    // 2. Render smooth wind-speed color field onto offscreen 52x43 canvas & upscale once
    if (heatCtx && heatOffCtx) {
      if (!simEnabled || !fieldPoints || !fieldPoints.length) {
        heatCtx.clearRect(0, 0, W, H);
      } else {
        const img = heatOffCtx.createImageData(HEAT_W, HEAT_H);
        const buf = img.data;
        for (let hy = 0; hy < HEAT_H; hy++) {
          const y = ((hy + 0.5) / HEAT_H) * H;
          for (let hx = 0; hx < HEAT_W; hx++) {
            const x = ((hx + 0.5) / HEAT_W) * W;
            const [lat, lon] = simUnproj(x, y);
            const s = sampleWindField(fieldPoints, lat, lon);
            const col = windSpeedToColor(s.windMph);
            const pIdx = (hy * HEAT_W + hx) * 4;
            buf[pIdx] = col.r;
            buf[pIdx + 1] = col.g;
            buf[pIdx + 2] = col.b;
            // Balanced Windy-style translucent wash so shorelines & city labels stay crisp underneath
            const alpha = Math.round((0.40 + Math.min(0.24, s.windMph * 0.008)) * 255);
            buf[pIdx + 3] = alpha;
          }
        }
        heatOffCtx.putImageData(img, 0, 0);
        heatCtx.clearRect(0, 0, W, H);
        heatCtx.imageSmoothingEnabled = true;
        heatCtx.drawImage(heatOff, 0, 0, W, H);
      }
    }

    // For reduced motion, draw a crisp single static streamline frame instead of looping
    if (simEnabled && prefersReducedMotion() && partCtx) {
      partCtx.clearRect(0, 0, W, H);
      for (let step = 0; step < 16; step++) {
        stepParticles(1 / 60);
      }
    }
  }

  function sampleGrid(x, y) {
    const fx = Math.max(0, Math.min(GRID_W - 1.001, (x / W) * (GRID_W - 1)));
    const fy = Math.max(0, Math.min(GRID_H - 1.001, (y / H) * (GRID_H - 1)));
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const i00 = y0 * GRID_W + x0;
    const i10 = i00 + 1;
    const i01 = i00 + GRID_W;
    const i11 = i01 + 1;

    const u =
      (gridU[i00] * (1 - tx) + gridU[i10] * tx) * (1 - ty) +
      (gridU[i01] * (1 - tx) + gridU[i11] * tx) * ty;
    const v =
      (gridV[i00] * (1 - tx) + gridV[i10] * tx) * (1 - ty) +
      (gridV[i01] * (1 - tx) + gridV[i11] * tx) * ty;
    const spd =
      (gridSpd[i00] * (1 - tx) + gridSpd[i10] * tx) * (1 - ty) +
      (gridSpd[i01] * (1 - tx) + gridSpd[i11] * tx) * ty;
    return { u, v, spd };
  }

  function resetParticle(p) {
    p.x = Math.random() * W;
    p.y = Math.random() * H;
    p.age = 0;
    p.maxAge = 46 + Math.floor(Math.random() * 44);
  }

  function stepParticles(dtSec) {
    if (!partCtx || !simEnabled) return;
    // Gently fade existing white streaks to transparent without darkening underlying map
    partCtx.save();
    partCtx.globalCompositeOperation = 'destination-in';
    partCtx.fillStyle = 'rgba(0, 0, 0, 0.85)';
    partCtx.fillRect(0, 0, W, H);
    partCtx.restore();

    partCtx.lineCap = 'round';
    const dtScale = Math.min(2.2, Math.max(0.5, dtSec * 60));

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.age >= p.maxAge || p.x < -8 || p.x > W + 8 || p.y < -8 || p.y > H + 8) {
        resetParticle(p);
      }
      const { u, v, spd } = sampleGrid(p.x, p.y);
      // Calibrated calm Windy-style glide (~3.5x slower than raw mph) so wind flow is easy to read
      const velScale = (0.032 + Math.min(0.18, spd * 0.0068)) * dtScale;
      const dx = u * velScale;
      const dy = -v * velScale; // Canvas y points down; geographic v points North (up)
      const nx = p.x + dx;
      const ny = p.y + dy;

      const lifeFrac = p.age / p.maxAge;
      const envelope = Math.sin(lifeFrac * Math.PI);
      const alpha = Math.min(0.88, (0.34 + Math.min(0.46, spd * 0.022)) * envelope);

      if (Math.hypot(dx, dy) > 0.03) {
        partCtx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
        partCtx.lineWidth = spd >= 16 ? 1.55 : 1.25;
        partCtx.beginPath();
        partCtx.moveTo(p.x, p.y);
        partCtx.lineTo(nx, ny);
        partCtx.stroke();
      }
      p.x = nx;
      p.y = ny;
      p.age += 1;
    }
  }

  function tick(ts) {
    if (!simEnabled || !isVisible || document.hidden || prefersReducedMotion()) {
      rafId = null;
      return;
    }
    const dtSec = lastTickMs ? Math.min(0.08, (ts - lastTickMs) / 1000) : 1 / 60;
    lastTickMs = ts;
    stepParticles(dtSec);
    rafId = requestAnimationFrame(tick);
  }

  function syncAnimationLoop() {
    const shouldRun = mounted && simEnabled && isVisible && !document.hidden && !prefersReducedMotion();
    if (shouldRun && !rafId) {
      lastTickMs = 0;
      rafId = requestAnimationFrame(tick);
    } else if (!shouldRun && rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if ((!simEnabled || !currentTimeline.frames.length) && partCtx) {
      partCtx.clearRect(0, 0, W, H);
    }
  }

  function syncPlayButton() {
    if (!playBtnEl) return;
    playBtnEl.classList.toggle('playing', isPlaying);
    playBtnEl.setAttribute('aria-label', isPlaying ? 'Pause wind timeline animation' : 'Play wind timeline animation');
    playBtnEl.innerHTML = isPlaying
      ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
      : '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
  }

  function setPlaying(nextPlay) {
    const frames = currentTimeline.frames || [];
    isPlaying = Boolean(nextPlay) && frames.length > 1;
    if (playTimer) {
      clearInterval(playTimer);
      playTimer = null;
    }
    if (isPlaying) {
      playTimer = setInterval(() => {
        if (!isVisible || document.hidden) return;
        const total = currentTimeline.frames.length;
        if (!total) return;
        const nextIdx = (currentIdx + 1) % total;
        selectFrame(nextIdx, true);
      }, 1300);
    }
    syncPlayButton();
  }

  let timelineSignature = '';

  function syncTimelineSelection() {
    if (!timelineEl) return;
    const frames = currentTimeline.frames || [];
    const activeFrame = frames[currentIdx] || frames[0];
    if (!activeFrame) return;
    const liveIdx = currentTimeline.liveIndex ?? 0;

    const dateEl = timelineEl.querySelector('.wind-sim-date');
    if (dateEl) dateEl.textContent = formatScrubberDateTime(activeFrame);

    const kindEl = timelineEl.querySelector('.wind-sim-kind-tag');
    if (kindEl) {
      kindEl.className = `wind-sim-kind-tag ${activeFrame.kind}`;
      kindEl.textContent =
        activeFrame.kind === 'past' ? 'Observed' : activeFrame.kind === 'live' ? 'Live' : 'Forecast';
    }

    const rangeEl = timelineEl.querySelector('.wind-sim-range');
    if (rangeEl && Number(rangeEl.value) !== currentIdx) {
      rangeEl.value = String(currentIdx);
    }

    timelineEl.querySelectorAll('[data-sim-idx]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.simIdx) === currentIdx);
    });

    timelineEl.querySelectorAll('[data-sim-jump]').forEach((btn) => {
      const kind = btn.dataset.simJumpKind;
      const isAct =
        (kind === 'past' && currentIdx < liveIdx) ||
        (kind === 'live' && currentIdx === liveIdx) ||
        (kind === 'f12' && currentIdx === Number(btn.dataset.simJump)) ||
        (kind === 'f24' && currentIdx === Number(btn.dataset.simJump));
      btn.classList.toggle('active', isAct);
    });

    timelineEl.querySelectorAll('[data-sim-model]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.simModel === currentModelKey);
    });

    // Keep the active hour pill visible inside the horizontal strip without scrolling the whole page
    const strip = timelineEl.querySelector('.wind-sim-hours');
    const activeChip = strip?.querySelector('.wind-sim-hour-chip.active');
    if (strip && activeChip) {
      const targetLeft = activeChip.offsetLeft - strip.clientWidth / 2 + activeChip.clientWidth / 2;
      strip.scrollLeft = Math.max(0, targetLeft);
    }
  }

  function renderTimelineControls() {
    if (!timelineEl) return;
    const frames = currentTimeline.frames || [];
    if (!frames.length) {
      timelineEl.innerHTML = '';
      timelineSignature = '';
      return;
    }
    const sig = `${frames.length}|${frames[0]?.ts}|${frames[frames.length - 1]?.ts}|${currentUnit}|${currentModelKey}|${frames.map((f) => Math.round(f.summaryWindMph || 0)).join(',')}`;
    if (sig === timelineSignature) {
      syncTimelineSelection();
      return;
    }
    timelineSignature = sig;

    const activeFrame = frames[currentIdx] || frames[0];
    const liveIdx = currentTimeline.liveIndex ?? 0;

    const modelOptions = [
      { key: 'consensus', label: 'Consensus' },
      { key: 'hrrr', label: 'HRRR' },
      { key: 'ecmwf', label: 'ECMWF' },
      { key: 'gfs', label: 'GFS' },
      { key: 'hrdps', label: 'HRDPS' },
    ];

    let lastDayNum = null;
    const hourChipsHtml = frames
      .map((f, idx) => {
        const d = new Date(f.ts);
        const dayNum = d.getDate();
        const showDay = idx === 0 || dayNum !== lastDayNum;
        lastDayNum = dayNum;
        const dayStr = showDay ? d.toLocaleDateString('en-US', { weekday: 'short' }) : '';
        const col = windSpeedToColor(f.summaryWindMph).hex;
        const isActive = idx === currentIdx;
        return `
          <button
            type="button"
            class="wind-sim-hour-chip ${f.kind} ${isActive ? 'active' : ''}"
            data-sim-idx="${idx}"
            title="${formatScrubberDateTime(f)} · ${formatSpeed(f.summaryWindMph, currentUnit, 0)} ${formatUnitLabel(currentUnit)}"
          >
            <span class="wind-sim-hour-day">${dayStr || '&nbsp;'}</span>
            <span class="wind-sim-hour-lbl mono">${formatScrubberHour(f)}</span>
            <span class="wind-sim-hour-bar" style="background:${col}"></span>
          </button>
        `;
      })
      .join('');

    const jumpButtons = [
      { kind: 'past', label: 'Past -6h', idx: 0, active: currentIdx < liveIdx },
      { kind: 'live', label: 'Live Now', idx: liveIdx, active: currentIdx === liveIdx },
      { kind: 'f12', label: '+12h', idx: Math.min(frames.length - 1, liveIdx + 12), active: false },
      { kind: 'f24', label: '+24h', idx: Math.min(frames.length - 1, liveIdx + 24), active: false },
    ];

    timelineEl.innerHTML = `
      <div class="wind-sim-time-head">
        <div class="wind-sim-time-now">
          <strong class="wind-sim-date">${formatScrubberDateTime(activeFrame)}</strong>
          <span class="wind-sim-kind-tag ${activeFrame.kind}">${activeFrame.kind === 'past' ? 'Observed' : activeFrame.kind === 'live' ? 'Live' : 'Forecast'}</span>
        </div>
        <div class="wind-sim-model-row" role="group" aria-label="Forecast wind map model">
          ${modelOptions
            .map(
              (m) =>
                `<button type="button" class="wind-sim-model-btn ${currentModelKey === m.key ? 'active' : ''}" data-sim-model="${m.key}">${m.label}</button>`
            )
            .join('')}
        </div>
      </div>
      <div class="wind-sim-slider-wrap">
        <input
          type="range"
          class="wind-sim-range"
          min="0"
          max="${Math.max(0, frames.length - 1)}"
          step="1"
          value="${currentIdx}"
          aria-label="Scrub wind simulation timeline from past 6 hours through 36 hour forecast"
        />
        <div class="wind-sim-quick-jumps">
          ${jumpButtons
            .map(
              (j) =>
                `<button type="button" class="wind-sim-jump-btn ${j.active ? 'active' : ''}" data-sim-jump="${j.idx}" data-sim-jump-kind="${j.kind}">${j.label}</button>`
            )
            .join('')}
        </div>
      </div>
      <div class="wind-sim-hours" role="listbox" aria-label="Hourly wind map timeline">
        ${hourChipsHtml}
      </div>
    `;

    const rangeEl = timelineEl.querySelector('.wind-sim-range');
    if (rangeEl) {
      rangeEl.addEventListener('input', () => {
        setPlaying(false);
        selectFrame(Number(rangeEl.value), true);
      });
    }

    timelineEl.querySelectorAll('[data-sim-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setPlaying(false);
        selectFrame(Number(btn.dataset.simIdx), true);
      });
    });

    timelineEl.querySelectorAll('[data-sim-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setPlaying(false);
        selectFrame(Number(btn.dataset.simJump), true);
      });
    });

    timelineEl.querySelectorAll('[data-sim-model]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextModel = btn.dataset.simModel;
        if (nextModel && nextModel !== currentModelKey && typeof callbacks.onChangeModel === 'function') {
          callbacks.onChangeModel(nextModel);
        }
      });
    });

    syncTimelineSelection();
  }

  function renderActiveFrame() {
    const frames = currentTimeline.frames || [];
    if (!frames.length || !mounted) return;
    currentIdx = Math.max(0, Math.min(currentIdx, frames.length - 1));
    const frame = frames[currentIdx];
    const unitLbl = formatUnitLabel(currentUnit);

    stageEl?.classList.toggle('sim-off', !simEnabled);
    renderScaleBar();
    rebuildFieldGrid(frame.fieldPoints);

    // Update SVG station pills
    const { svg, placed } = buildStationMarkersSvg(frame.stations, currentUnit, currentSelectedKey, simEnabled);
    currentPlaced = placed;
    if (markersSvgEl) markersSvgEl.innerHTML = svg;

    // Update top-left status badge
    if (statusBadgeEl) {
      const spdStr = formatSpeed(frame.summaryWindMph, currentUnit, 0);
      const dirStr = degToCardinal(frame.summaryDirDeg);
      statusBadgeEl.className = `wind-sim-badge mono ${frame.kind}`;
      statusBadgeEl.innerHTML = `
        <span class="wind-sim-badge-dot"></span>
        <span>${frame.badge}</span>
        <span class="wind-sim-badge-spd">· ${spdStr} ${unitLbl} ${dirStr}</span>
      `;
    }

    renderTimelineControls();
    syncAnimationLoop();
  }

  function selectFrame(idx, notify = false) {
    const frames = currentTimeline.frames || [];
    if (!frames.length) return;
    currentIdx = Math.max(0, Math.min(idx, frames.length - 1));
    renderActiveFrame();
    if (notify && typeof callbacks.onChangeFrame === 'function') {
      callbacks.onChangeFrame(currentIdx, frames[currentIdx]);
    }
  }

  return {
    update({
      timeline,
      frameIdx,
      unit = 'mph',
      modelKey = 'consensus',
      selectedKey = null,
      enabled = true,
      visible = true,
      onSelectStation = null,
      onChangeFrame = null,
      onChangeModel = null,
    }) {
      currentTimeline = timeline || { frames: [], liveIndex: 0 };
      currentUnit = unit;
      currentModelKey = modelKey;
      currentSelectedKey = selectedKey;
      simEnabled = Boolean(enabled);
      isVisible = Boolean(visible);
      callbacks = { onSelectStation, onChangeFrame, onChangeModel };

      if (!currentTimeline.frames.length) {
        if (container) {
          container.innerHTML = '<div class="empty-state">Waiting for live station coordinates…</div>';
        }
        mounted = false;
        setPlaying(false);
        syncAnimationLoop();
        return;
      }

      mountIfNeeded();
      if (frameIdx != null) {
        currentIdx = Math.max(0, Math.min(frameIdx, currentTimeline.frames.length - 1));
      } else {
        currentIdx = currentTimeline.liveIndex ?? 0;
      }
      renderActiveFrame();
    },
    setVisible(nextVis) {
      isVisible = Boolean(nextVis);
      if (!isVisible && isPlaying) setPlaying(false);
      syncAnimationLoop();
    },
    setSimEnabled(nextEnabled) {
      simEnabled = Boolean(nextEnabled);
      if (mounted) renderActiveFrame();
    },
    getActiveFrame() {
      return currentTimeline.frames?.[currentIdx] || null;
    },
  };
}
