import {
  formatSpeed,
  formatUnitLabel,
  degToCardinal,
  windFlowRotationDeg,
  classifyWindTier,
  recommendGear,
  recommendLaunch,
  recommendWetsuit,
  selectPrimaryReading,
  findFoilingWindows,
  buildConsensusHorizon,
  assessReadingFreshness,
  summarizeNext3Hours,
  classifyCamFreshness,
  findMatchingGear,
  buildHistoricalStationSeries,
  findClosestHistoryPoint,
  buildWindMapTimeline,
  buildFeedCachePayload,
  readFreshFeedCache,
  QUIVER_WINGS,
  QUIVER_SAILS,
  QUIVER_MASTS,
  QUIVER_BOOMS,
  QUIVER_BOARDS,
} from './wind-engine.js';
import {
  renderConsensusHorizonBar,
  renderMultiModelChart,
  renderBuoyHistoryChart,
  renderTempHistoryChart,
  renderMultiStationHistoryChart,
  renderMultiStationTempChart,
  createWindVectorMap,
  MODEL_COLORS,
} from './charts.js';

let demoDataModPromise = null;
let cachedDemoBuilder = null;
async function loadDemoBuilder() {
  if (cachedDemoBuilder) return cachedDemoBuilder;
  if (!demoDataModPromise) demoDataModPromise = import('./demo-data.js');
  const mod = await demoDataModPromise;
  cachedDemoBuilder = mod.buildDemoBundle;
  return cachedDemoBuilder;
}

const KIRKLAND_CAM = {
  id: 'kirkland-marina',
  title: 'Kirkland Marina Park Dock',
  imageUrl: '/api/cam-proxy?id=kirkland',
  fallbackImageUrl: 'https://marinacam.kirklandwa.gov/jpg/image.jpg',
  compassDirection: 'W',
  source: 'City of Kirkland',
  mapUrl:
    'https://www.kirklandwa.gov/Government/Departments/Parks-and-Community-Services/Parks-Trails-and-Beaches/Boat-Launch-and-Moorage/Kirkland-Marina-Park-Dock-Camera',
};

const ORIGINAL_LINKS = [
  { label: 'King County Lake Washington Buoy', sub: 'Meteorology & Profiles', url: 'https://green2.kingcounty.gov/lake-buoy/default.aspx' },
  { label: 'Sail Sand Point Conditions & Cam', sub: 'Magnuson Park', url: 'https://www.sailsandpoint.org/current-conditions/' },
  { label: 'Kirkland Marina Park Dock Cam', sub: 'City of Kirkland', url: KIRKLAND_CAM.mapUrl },
  { label: 'Epinomo UW-WRF 4km Seattle Wind', sub: 'Mesoscale Forecast', url: 'https://epinomo.ai/atmos/wind/pnw/seattle?hour=18&model=uw-wrf-4km&view=pictures' },
  { label: 'WSDOT Camera #1192', sub: 'SR 520 West Bridge', url: 'https://wsdot.com/Travel/Real-time/Map/?featuretype=camera&featureid=1192' },
  { label: 'WSDOT Camera #1489', sub: 'Lake WA Bridge View', url: 'https://wsdot.com/Travel/Real-time/Map/?featuretype=camera&featureid=1489' },
  { label: 'WSDOT Camera #1090', sub: 'Lake WA Bridge View', url: 'https://wsdot.com/Travel/Real-time/Map/?featuretype=camera&featureid=1090' },
  { label: 'WSDOT Camera #9584', sub: 'Lake WA View', url: 'https://wsdot.com/Travel/Real-time/Map/?featuretype=camera&featureid=9584' },
  { label: 'WSDOT Camera #9990', sub: 'Lake WA View', url: 'https://wsdot.com/Travel/Real-time/Map/?featuretype=camera&featureid=9990' },
  { label: 'NOAA / NWS Renton (KRNT)', sub: 'South Lake WA METAR', url: 'https://www.weather.gov/wrh/timeseries?site=KRNT' },
];

const VALID_UNITS = new Set(['mph', 'kph', 'kt']);
const LIVE_CACHE_KEY = 'lww_live_cache_v1';
const savedUnit = localStorage.getItem('lww_unit');

const state = {
  tab: 'now',
  unit: VALID_UNITS.has(savedUnit) ? savedUnit : 'mph',
  theme: localStorage.getItem('lww_theme') || 'light',
  spot: 'central',
  hiddenModels: new Set(),
  forecastWindowStartIdx: 0,
  forecastVisibleHours: 24,
  selectedHourIdx: 0,
  selectedMapStationKey: null,
  windSimEnabled: true,
  windSimFrameIdx: null,
  windSimModel: 'consensus',
  historyHours: 12,
  historyEnabledStations: new Set(),
  historyTouchedStations: new Set(),
  historySelectedTs: null,
  gearCategory: 'sail',
  selectedGearId: '6.3-goya',
  epinomoHour: 18,
  epinomoEmbedOpen: false,
  autoRefreshCams: true,
  camCacheBust: Date.now(),
  lightboxIdx: -1,
  isDemo: false,
  demoScenario: 'southerly',
  data: {
    buoy: null,
    ssp: null,
    wsdot: null,
    stations: null,
    forecast: null,
    windField: null,
  },
};

let camTimer = null;
let camBadgeTimer = null;
let windMapCtrl = null;

// Per-camera client-side cache: preserves previous loaded image until new frame finishes loading
const camImageCache = new Map();

/* ---------- Helpers ---------- */

function $(id) {
  return document.getElementById(id);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatLocalTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function formatHourLabel(iso) {
  const m = String(iso || '').match(/(\d{4})-(\d{2})-(\d{2})T(\d{2}):/);
  if (!m) return iso || '—';
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]));
  const wd = d.toLocaleDateString('en-US', { weekday: 'short' });
  const hr = d.toLocaleTimeString('en-US', { hour: 'numeric' });
  return `${wd} ${d.getDate()} · ${hr}`;
}

function miniArrowSvg(dirDeg) {
  if (dirDeg === null || dirDeg === undefined || Number.isNaN(Number(dirDeg))) return '';
  const rot = windFlowRotationDeg(dirDeg);
  return `<svg class="mini-arrow" viewBox="0 0 24 24" fill="currentColor" style="transform:rotate(${rot}deg)"><path d="M12 2L19 20L12 16L5 20L12 2Z"/></svg>`;
}

function cacheBustUrl(url, stamp) {
  if (!url) return '';
  if (url.startsWith('data:')) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}t=${stamp}`;
}

async function fetchJsonSafe(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function loadLiveCache(spotKey) {
  try {
    const raw = localStorage.getItem(LIVE_CACHE_KEY);
    if (!raw) return null;
    const hit = readFreshFeedCache(raw, spotKey);
    if (!hit) {
      // Purge expired (>30m) or invalid cache so very stale data is never shown
      localStorage.removeItem(LIVE_CACHE_KEY);
      return null;
    }
    return hit;
  } catch {
    return null;
  }
}

function saveLiveCache(data, spotKey) {
  try {
    const payload = buildFeedCachePayload({ data, spot: spotKey, savedAtMs: Date.now() });
    localStorage.setItem(LIVE_CACHE_KEY, payload);
  } catch {
    // Ignore storage quota / private-browsing errors
  }
}

async function fetchJsonWithRetry(url, timeoutMs = 10000, retries = 0) {
  for (let i = 0; i <= retries; i++) {
    const res = await fetchJsonSafe(url, timeoutMs);
    if (res?.ok) return res;
  }
  return null;
}

/* ---------- Data Loading ---------- */

let activeLoadSeq = 0;

async function loadAllData({ forceDemo = false } = {}) {
  const seq = ++activeLoadSeq;
  const refreshBtn = $('refreshBtn');
  refreshBtn.classList.add('spinning');

  if (forceDemo) {
    await applyDemoData(state.demoScenario, 'Preview mode (sample Lake Washington scenario)');
    state.camCacheBust = Date.now();
    renderAll();
    refreshBtn.classList.remove('spinning');
    return;
  }

  // 1. Instant paint from short-TTL (<= 30m) cache if fresh; never show >30m stale data
  const loadStamp = Date.now();
  state.camCacheBust = loadStamp;

  const cached = loadLiveCache(state.spot);
  if (cached) {
    state.isDemo = false;
    state.data = { ...cached.data };
    $('demoBanner').classList.add('hidden');
    $('statusDot').className = 'status-dot';
    const ageLbl = cached.ageMinutes < 1 ? 'just now' : `${cached.ageMinutes}m ago`;
    $('statusText').textContent = `Cached (${ageLbl}) · Updating…`;
    renderLiveSections();
  } else {
    $('statusText').textContent = 'Loading live feeds…';
  }

  // 2. Fetch all live feeds in parallel and paint only affected sections progressively
  //    Keep a single loadStamp for the whole load cycle so cameras are fetched ONCE (never 6x!)
  const endpoints = [
    { key: 'ssp', url: '/api/ssp', timeout: 14000, retries: 1 },
    { key: 'buoy', url: '/api/buoy', timeout: 11000, retries: 0 },
    { key: 'wsdot', url: '/api/wsdot', timeout: 9000, retries: 0 },
    { key: 'stations', url: '/api/stations', timeout: 9000, retries: 0 },
    { key: 'forecast', url: `/api/forecast?spot=${encodeURIComponent(state.spot)}`, timeout: 9000, retries: 0 },
    { key: 'windField', url: '/api/wind-field', timeout: 9000, retries: 0 },
  ];

  let anyLive = false;
  const liveResults = {};

  await Promise.all(
    endpoints.map(async (ep) => {
      const res = await fetchJsonWithRetry(ep.url, ep.timeout, ep.retries);
      if (seq !== activeLoadSeq) return;
      if (res?.ok) {
        anyLive = true;
        liveResults[ep.key] = res;
        state.isDemo = false;
        state.data[ep.key] = res;
        $('demoBanner').classList.add('hidden');
        $('statusDot').className = 'status-dot';
        $('statusText').textContent = `Updating live feeds…`;
        renderForEndpoint(ep.key);
      }
    })
  );

  if (seq !== activeLoadSeq) return;

  if (anyLive) {
    state.isDemo = false;
    // Keep any fresh (<30m) cached feed only when a single upstream transiently failed
    for (const ep of endpoints) {
      if (!liveResults[ep.key] && !(cached && cached.data[ep.key]?.ok)) {
        state.data[ep.key] = null;
      }
    }
    saveLiveCache(state.data, state.spot);
    $('demoBanner').classList.add('hidden');
    $('statusDot').className = 'status-dot';
    $('statusText').textContent = `Live · ${formatLocalTime(new Date().toISOString())}`;
  } else if (cached) {
    const ageLbl = cached.ageMinutes < 1 ? 'just now' : `${cached.ageMinutes}m ago`;
    $('statusDot').className = 'status-dot demo';
    $('statusText').textContent = `Cached (${ageLbl}) · Refresh failed`;
  } else {
    await applyDemoData(
      state.demoScenario,
      'Live feeds unreachable from this network — showing sample Lake WA scenario'
    );
    renderLiveSections();
  }

  refreshBtn.classList.remove('spinning');
}

async function loadForecastSpot(spotKey) {
  state.spot = spotKey;
  document.querySelectorAll('[data-spot]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.spot === spotKey);
  });

  if (state.isDemo) {
    const buildDemoBundle = await loadDemoBuilder();
    const demo = buildDemoBundle(state.demoScenario);
    state.data.forecast = demo.forecast;
    state.forecastWindowStartIdx = 0;
    state.selectedHourIdx = 0;
    renderForecast();
    return;
  }

  const forecast = await fetchJsonSafe(`/api/forecast?spot=${encodeURIComponent(spotKey)}`, 9000);
  if (forecast?.ok) {
    state.data.forecast = forecast;
    state.forecastWindowStartIdx = 0;
    state.selectedHourIdx = 0;
    saveLiveCache(state.data, state.spot);
    renderForecast();
  }
}

function applyDemoDataSync(scenario, reasonText) {
  state.isDemo = true;
  state.demoScenario = scenario;
  const demo = cachedDemoBuilder(scenario);
  state.data = {
    buoy: demo.buoy,
    ssp: demo.ssp,
    wsdot: demo.wsdot,
    stations: demo.stations,
    forecast: demo.forecast,
    windField: demo.windField || null,
    kirklandCam: demo.kirklandCam || null,
  };
  state.windSimFrameIdx = null;
  state.forecastWindowStartIdx = 0;
  $('demoReason').textContent = reasonText;
  $('demoBanner').classList.remove('hidden');
  document.querySelectorAll('[data-scenario]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.scenario === scenario);
  });
  $('statusDot').className = 'status-dot demo';
  $('statusText').textContent = 'Preview Mode';
  state.camCacheBust = Date.now();
}

async function applyDemoData(scenario, reasonText) {
  await loadDemoBuilder();
  applyDemoDataSync(scenario, reasonText);
}

/* ---------- Camera List Builder ---------- */

function buildCameraList() {
  const wsdotCams = (state.data.wsdot?.cameras || []).map((c) => ({
    id: `wsdot-${c.id}`,
    title: c.title || `WSDOT Camera #${c.id}`,
    imageUrl: c.imageUrl,
    initialAgeMinutes: c.initialAgeMinutes ?? null,
    compassDirection: c.compassDirection,
    source: `WSDOT #${c.id}`,
    mapUrl: c.mapUrl || `https://wsdot.com/Travel/Real-time/Map/?featuretype=camera&featureid=${c.id}`,
    type: 'image',
  }));

  const sspCamInfo = state.data.ssp?.webcam || {
    type: 'link',
    url: 'https://www.sailsandpoint.org/current-conditions/',
  };

  const sspCam = {
    id: 'sail-sand-point',
    title: 'Sail Sand Point Live Cam',
    imageUrl: sspCamInfo.type === 'image' ? (sspCamInfo.proxyUrl || sspCamInfo.url) : null,
    fallbackImageUrl: sspCamInfo.type === 'image' ? sspCamInfo.url : null,
    initialAgeMinutes: sspCamInfo.initialAgeMinutes ?? null,
    iframeUrl: sspCamInfo.type === 'iframe' ? sspCamInfo.url : null,
    videoUrl: sspCamInfo.type === 'video' ? sspCamInfo.url : null,
    compassDirection: 'E',
    source: 'Sail Sand Point',
    mapUrl: sspCamInfo.pageUrl || sspCamInfo.url || 'https://www.sailsandpoint.org/current-conditions/',
    type: sspCamInfo.type,
  };

  const kirklandDemo = state.data.kirklandCam;
  const kirklandCam = kirklandDemo
    ? {
        ...KIRKLAND_CAM,
        imageUrl: kirklandDemo.imageUrl || KIRKLAND_CAM.imageUrl,
        fallbackImageUrl: kirklandDemo.fallbackImageUrl ?? KIRKLAND_CAM.fallbackImageUrl,
        initialAgeMinutes: kirklandDemo.initialAgeMinutes ?? null,
      }
    : KIRKLAND_CAM;

  return [kirklandCam, sspCam, ...wsdotCams];
}

/* ---------- Renderers ---------- */

function renderLiveSections() {
  renderHeroAndStations();
  renderCams();
  renderForecast();
  renderHistoricalTab();
}

function renderForEndpoint(key) {
  if (key === 'forecast') {
    renderHeroAndStations();
    renderForecast();
  } else if (key === 'windField') {
    renderHeroAndStations();
  } else if (key === 'ssp' || key === 'wsdot') {
    renderHeroAndStations();
    renderCams();
    renderHistoricalTab();
  } else {
    // buoy or stations
    renderHeroAndStations();
    renderHistoricalTab();
  }
}

function renderAll() {
  renderLiveSections();
  renderGearMatcher();
  renderCalculator();
  renderQuiverTable();
  renderOriginalLinks();
}

function renderHeroAndStations() {
  const { buoy, ssp, wsdot, stations } = state.data;
  const wsdotStations = wsdot?.weatherStations || [];
  const areaStations = stations?.stations || [];

  const primary = selectPrimaryReading({ buoy, ssp, wsdotStations, areaStations });

  if (!primary) {
    $('heroVerdict').className = 'verdict-badge calm';
    $('heroVerdict').textContent = 'No Live Data';
    $('heroSpeed').textContent = '—';
    $('heroGust').innerHTML = 'Gusts <strong>—</strong>';
    return;
  }

  const tier = classifyWindTier(primary.windMph, primary.gustMph);
  const gear = recommendGear(primary.windMph, primary.gustMph);
  const launch = recommendLaunch(primary.dirDeg);
  const wetsuit = recommendWetsuit(primary.waterTempF);
  const unitLbl = formatUnitLabel(state.unit);

  $('heroVerdict').className = `verdict-badge ${tier.tier}`;
  $('heroVerdict').textContent = tier.label;
  $('heroSource').textContent = `${primary.name} · ${formatLocalTime(primary.timestamp)}`;
  $('heroSpeed').textContent = formatSpeed(primary.windMph, state.unit, 1);
  $('heroUnit').textContent = unitLbl;

  // Reading staleness & validity bar
  const freshness = assessReadingFreshness(primary.timestamp, primary.sourceType);
  const freshnessEl = $('heroFreshnessBar');
  if (freshnessEl) {
    freshnessEl.className = `freshness-bar ${freshness.status}`;
    freshnessEl.innerHTML = `
      <span class="freshness-dot"></span>
      <span class="freshness-age"><strong>${escapeHtml(freshness.ageText)}</strong></span>
      <span class="freshness-sep">·</span>
      <span class="freshness-valid">${escapeHtml(freshness.validityText)}</span>
    `;
  }

  if (primary.gustMph != null) {
    const srcTag = primary.gustSource
      ? ` <span class="gust-src">(${escapeHtml(primary.gustSource)})</span>`
      : '';
    $('heroGust').innerHTML = `Gusts <strong>${formatSpeed(primary.gustMph, state.unit, 1)} ${unitLbl}</strong>${srcTag}`;
  } else {
    $('heroGust').innerHTML = 'Gusts <strong>Steady</strong>';
  }

  $('heroCardinal').textContent = primary.dirCardinal || degToCardinal(primary.dirDeg);
  $('heroDeg').textContent = primary.dirDeg != null ? `${Math.round(primary.dirDeg)}°` : '—°';
  $('heroArrow').style.transform = `rotate(${windFlowRotationDeg(primary.dirDeg)}deg)`;

  $('heroAirTemp').textContent = primary.airTempF != null ? `${Math.round(primary.airTempF)}°F` : '—';
  $('heroWaterTemp').textContent = primary.waterTempF != null ? `${Math.round(primary.waterTempF)}°F` : '—';
  $('heroWetsuit').innerHTML = wetsuit
    ? `Wetsuit: <strong>${escapeHtml(wetsuit)}</strong>`
    : 'Baseline: <strong>8 mph wing</strong>';

  $('gearWing').textContent = gear.wingSize;
  $('gearWingSpec').textContent = gear.wingSpec || '5m / 6m / 8m quiver';
  if ($('gearWingBoardPick')) {
    $('gearWingBoardPick').textContent = gear.wingBoardPick ? `Board: ${gear.wingBoardPick}` : '';
  }
  $('gearWindsurf').textContent = gear.windsurfSail;
  $('gearWindsurfSpec').textContent = gear.windsurfSpec || '185 lb · powered';
  $('gearBoardPick').textContent = `Board: ${gear.boardPick}`;
  $('gearNote').textContent = gear.riggingNote;

  $('launchBar').innerHTML = `
    <strong>${escapeHtml(launch.fetchLabel)}:</strong>
    ${escapeHtml(launch.primaryLaunches.join(' · '))} — ${escapeHtml(launch.note)}
  `;

  // Brief 3-hour multi-model forecast summary on Now tab
  const next3hEl = $('heroNext3h');
  const brief3h = summarizeNext3Hours(state.data.forecast?.models || []);
  if (next3hEl) {
    if (brief3h && brief3h.hours.length) {
      const rangeStr =
        brief3h.minWindMph != null && brief3h.maxWindMph != null
          ? `${formatSpeed(brief3h.minWindMph, state.unit, 0)}–${formatSpeed(brief3h.maxWindMph, state.unit, 0)} ${unitLbl}`
          : '';
      next3hEl.classList.remove('hidden');
      next3hEl.innerHTML = `
        <div class="brief-3h-head">
          <div class="brief-3h-title">
            <strong>Next 3h Forecast</strong>
            <span class="brief-3h-trend">${escapeHtml(brief3h.trend)}${rangeStr ? ` · ${escapeHtml(rangeStr)} ${escapeHtml(brief3h.dominantCardinal)}` : ''}</span>
          </div>
          <button type="button" id="brief3hMoreBtn" class="brief-3h-link">10-Day Forecast →</button>
        </div>
        <div class="brief-3h-grid">
          ${brief3h.hours
            .map((h) => {
              const hrLabel = formatHourLabel(h.time).replace(/^.*·\s*/, '');
              return `
                <div class="brief-3h-item ${h.tier.tier}">
                  <div class="brief-3h-hr">${escapeHtml(hrLabel)}</div>
                  <div class="brief-3h-spd mono">${formatSpeed(h.avgWindMph, state.unit, 0)} <small>G${formatSpeed(h.avgGustMph, state.unit, 0)}</small> ${unitLbl}</div>
                  <div class="brief-3h-dir mono">${miniArrowSvg(h.dirDeg)} ${escapeHtml(h.dirCardinal)}</div>
                </div>
              `;
            })
            .join('')}
        </div>
      `;
      const moreBtn = $('brief3hMoreBtn');
      if (moreBtn) moreBtn.addEventListener('click', () => setTab('forecast'));
    } else {
      next3hEl.classList.add('hidden');
      next3hEl.innerHTML = '';
    }
  }

  // Combine all live stations into a North -> South gradient list
  const combined = [];

  if (ssp?.ok && ssp.windMph != null) {
    combined.push({
      key: 'ssp',
      name: 'Sail Sand Point (Magnuson)',
      sub: 'West Shore · North-Central Lake WA',
      lat: 47.6852,
      lon: -122.2533,
      onLake: true,
      windMph: ssp.windMph,
      gustMph: ssp.gustMph,
      dirDeg: ssp.dirDeg,
      dirCardinal: ssp.dirCardinal,
      tempF: ssp.airTempF,
      url: ssp.sourceUrl,
    });
  }

  for (const s of wsdotStations) {
    combined.push({
      key: s.id || `wsdot-${s.name}`,
      name: s.name,
      sub: s.isBridge ? 'WSDOT Floating Bridge Sensor' : 'WSDOT Roadway Sensor',
      lat: s.lat ?? 47.62,
      lon: s.lon ?? null,
      onLake: Boolean(s.isBridge),
      windMph: s.windMph,
      gustMph: s.gustMph,
      dirDeg: s.dirDeg,
      dirCardinal: s.dirCardinal,
      tempF: s.airTempF,
      url: 'https://wsdot.com/travel/real-time/map/',
    });
  }

  if (buoy?.ok && buoy.latest?.windMph != null) {
    combined.push({
      key: 'kc-buoy',
      name: 'Lake Washington Buoy',
      sub: 'King County Mid-Lake Profiling Buoy',
      lat: 47.6295,
      lon: -122.2564,
      onLake: true,
      windMph: buoy.latest.windMph,
      gustMph: buoy.latest.gustMph,
      dirDeg: buoy.latest.dirDeg,
      dirCardinal: buoy.latest.dirCardinal,
      tempF: buoy.latest.airTempF,
      url: buoy.sourceUrl,
    });
  }

  for (const s of areaStations) {
    combined.push({
      key: s.id || s.name,
      name: s.name,
      sub: `${s.source} · ${s.area}`,
      lat: s.lat ?? 47.5,
      lon: s.lon ?? null,
      onLake: s.id === 'KRNT',
      windMph: s.windMph,
      gustMph: s.gustMph,
      dirDeg: s.dirDeg,
      dirCardinal: s.dirCardinal,
      tempF: s.airTempF,
      url: s.sourceUrl,
    });
  }

  combined.sort((a, b) => (b.lat || 0) - (a.lat || 0));

  // Interactive Animated Lake Washington Wind Vector Map (Past + Live + Forecast)
  const mapSelectedBar = $('mapSelectedBar');
  if (!windMapCtrl && $('stationMapWrap')) {
    windMapCtrl = createWindVectorMap($('stationMapWrap'));
  }

  const timeline = buildWindMapTimeline({
    combinedStations: combined,
    buoy,
    ssp,
    wsdot,
    stations,
    forecast: state.data.forecast,
    windField: state.data.windField,
    modelKey: state.windSimModel,
    pastHours: 6,
    forecastHours: 36,
  });

  if (state.windSimFrameIdx == null || state.windSimFrameIdx >= timeline.frames.length) {
    state.windSimFrameIdx = timeline.liveIndex;
  }

  const renderMapSelectedBar = (activeFrame) => {
    const frameStations = activeFrame?.stations || combined;
    const selSt = frameStations.find((s) => s.key === state.selectedMapStationKey);
    if (selSt && mapSelectedBar) {
      const selGear = recommendGear(selSt.windMph, selSt.gustMph);
      const selSpd = formatSpeed(selSt.windMph, state.unit, 1);
      const selGust = selSt.gustMph != null ? ` G ${formatSpeed(selSt.gustMph, state.unit, 1)}` : '';
      const selDir = selSt.dirCardinal || degToCardinal(selSt.dirDeg);
      const selTemp = selSt.tempF != null ? ` · ${Math.round(selSt.tempF)}°F` : '';
      const frameTag = activeFrame && activeFrame.kind !== 'live' ? ` (${activeFrame.badge})` : '';
      mapSelectedBar.classList.remove('hidden');
      mapSelectedBar.innerHTML = `
        <div>
          <strong>${escapeHtml(selSt.name)}</strong>
          <span class="mono" style="margin-left:8px;">
            ${selSpd}${selGust} ${unitLbl} ${escapeHtml(selDir)}${escapeHtml(selTemp)}${escapeHtml(frameTag)}
          </span>
        </div>
        <div class="mono" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <span>Wing <strong>${escapeHtml(selGear.wingSize)}</strong> · Sail <strong>${escapeHtml(selGear.windsurfSail)}</strong></span>
          ${selSt.url && selSt.url !== '#' ? `<a href="${escapeHtml(selSt.url)}" target="_blank" rel="noopener noreferrer">Source ↗</a>` : ''}
        </div>
      `;
    } else if (mapSelectedBar) {
      mapSelectedBar.classList.add('hidden');
      mapSelectedBar.innerHTML = '';
    }
  };

  const syncWindMap = () => {
    if (!windMapCtrl) return;
    windMapCtrl.update({
      timeline,
      frameIdx: state.windSimFrameIdx,
      unit: state.unit,
      modelKey: state.windSimModel,
      selectedKey: state.selectedMapStationKey,
      enabled: state.windSimEnabled,
      visible: state.tab === 'now',
      onSelectStation: (st) => {
        state.selectedMapStationKey =
          state.selectedMapStationKey === st.key ? null : st.key;
        syncWindMap();
      },
      onChangeFrame: (idx, frame) => {
        state.windSimFrameIdx = idx;
        renderMapSelectedBar(frame);
      },
      onChangeModel: (nextModel) => {
        state.windSimModel = nextModel;
        renderHeroAndStations();
      },
    });
    renderMapSelectedBar(windMapCtrl.getActiveFrame());
  };
  syncWindMap();

  $('stationList').innerHTML = combined.length
    ? combined
        .map((st) => {
          const stTier = classifyWindTier(st.windMph, st.gustMph);
          const spd = formatSpeed(st.windMph, state.unit, 0);
          const gst = st.gustMph != null ? `G ${formatSpeed(st.gustMph, state.unit, 0)}` : 'steady';
          const tempStr = st.tempF != null ? ` · ${Math.round(st.tempF)}°F` : '';
          return `
            <a class="station-row ${st.onLake ? 'on-lake' : ''}" href="${escapeHtml(st.url)}" target="_blank" rel="noopener noreferrer">
              <div class="station-info">
                <div class="station-name">
                  <span>${escapeHtml(st.name)}</span>
                  ${st.onLake ? '<span class="tag-lake">On-Lake</span>' : ''}
                </div>
                <div class="station-meta">${escapeHtml(st.sub)}${escapeHtml(tempStr)}</div>
              </div>
              <div class="station-dir mono">
                ${miniArrowSvg(st.dirDeg)}
                <span>${escapeHtml(st.dirCardinal || degToCardinal(st.dirDeg))}</span>
              </div>
              <div class="wind-badge ${stTier.tier} mono">
                ${spd} ${unitLbl}
                <small>${gst}</small>
              </div>
            </a>
          `;
        })
        .join('')
    : '<div class="empty-state">No live stations available.</div>';
}

function formatCamDirection(dir) {
  if (!dir) return '';
  const d = String(dir).trim().toUpperCase();
  if (d === 'B') return 'Both Directions';
  return `Looking ${d}`;
}

function getCamBadgeState(camId, hasImage, hasIframe) {
  const entry = camImageCache.get(camId);
  if (entry?.fetchedAtMs != null) {
    const f = classifyCamFreshness(entry.fetchedAtMs);
    const clock = formatLocalTime(new Date(entry.fetchedAtMs).toISOString());
    const updating = entry.loading ? ' · Updating…' : '';
    return {
      cls: f.isStale ? 'stale' : 'fresh',
      text: f.isStale
        ? `Stale · ${clock} (${f.ageText})${updating}`
        : `Fetched ${clock} (${f.ageText})${updating}`,
      isStale: f.isStale,
    };
  }
  if (hasImage) {
    if (entry?.failed) {
      return { cls: 'stale', text: 'Frame unavailable', isStale: true };
    }
    return { cls: 'loading', text: 'Loading frame…', isStale: false };
  }
  if (hasIframe) {
    return { cls: 'fresh', text: `Live · ${formatLocalTime(new Date(state.camCacheBust).toISOString())}`, isStale: false };
  }
  return null;
}

function syncCamElements(camId) {
  const entry = camImageCache.get(camId);
  const badge = getCamBadgeState(camId, true, false);

  document.querySelectorAll(`[data-cam-img="${camId}"]`).forEach((img) => {
    const media = img.closest('.cam-media');
    const fb = media?.querySelector('.cam-fallback');
    const loaderEl = media?.querySelector('.cam-loading-state');
    if (entry?.currentSrc) {
      if (img.getAttribute('src') !== entry.currentSrc) {
        img.src = entry.currentSrc;
      }
      img.style.display = 'block';
      if (fb) fb.classList.add('hidden');
      if (loaderEl) loaderEl.classList.add('hidden');
    } else if (entry?.failed) {
      img.style.display = 'none';
      if (fb) fb.classList.remove('hidden');
      if (loaderEl) loaderEl.classList.add('hidden');
    }
  });

  if (badge) {
    document.querySelectorAll(`[data-cam-ts="${camId}"]`).forEach((el) => {
      el.className = `cam-ts-badge mono ${badge.cls}`;
      el.innerHTML = `<span class="cam-ts-dot"></span><span>${escapeHtml(badge.text)}</span>`;
    });
  }

  // Keep open Lightbox synced with cached frame & timestamp
  if (state.lightboxIdx >= 0) {
    const cams = buildCameraList();
    const activeCam = cams[state.lightboxIdx];
    if (activeCam && activeCam.id === camId) {
      updateLightboxMedia(activeCam);
    }
  }
}

function refreshAllCamBadges() {
  for (const [camId, entry] of camImageCache.entries()) {
    if (entry?.fetchedAtMs != null) {
      syncCamElements(camId);
    }
  }
}

function preloadCamFrame(cam, stamp) {
  if (!cam?.imageUrl) return;
  let entry = camImageCache.get(cam.id);
  if (!entry) {
    entry = {
      currentSrc: null,
      fetchedAtMs: null,
      loading: false,
      failed: false,
      hasLoadedOnce: false,
      lastRequestedStamp: 0,
    };
    camImageCache.set(cam.id, entry);
  }
  if (entry.lastRequestedStamp === stamp && (entry.loading || entry.fetchedAtMs != null)) {
    return;
  }

  entry.lastRequestedStamp = stamp;
  entry.loading = true;
  entry.failed = false;
  syncCamElements(cam.id);

  const primarySrc = cacheBustUrl(cam.imageUrl, stamp);
  const retrySrc = cam.fallbackImageUrl ? cacheBustUrl(cam.fallbackImageUrl, stamp) : null;

  const attemptLoad = (src, allowRetry) => {
    const loader = new Image();
    loader.onload = () => {
      if (loader.naturalWidth > 0) {
        const useInitialAge = !entry.hasLoadedOnce && cam.initialAgeMinutes != null;
        entry.currentSrc = src;
        entry.fetchedAtMs = useInitialAge
          ? Date.now() - Number(cam.initialAgeMinutes) * 60_000
          : Date.now();
        entry.hasLoadedOnce = true;
        entry.loading = false;
        entry.failed = false;
        syncCamElements(cam.id);
      } else if (allowRetry && retrySrc && retrySrc !== src) {
        attemptLoad(retrySrc, false);
      } else {
        entry.loading = false;
        entry.failed = !entry.currentSrc;
        syncCamElements(cam.id);
      }
    };
    loader.onerror = () => {
      if (allowRetry && retrySrc && retrySrc !== src) {
        attemptLoad(retrySrc, false);
        return;
      }
      // Keep previous cached image visible if one exists; only show fallback if never loaded
      entry.loading = false;
      entry.failed = !entry.currentSrc;
      syncCamElements(cam.id);
    };
    loader.src = src;
  };

  attemptLoad(primarySrc, true);
}

function renderCamCard(cam, idx) {
  const dirLabel = formatCamDirection(cam.compassDirection);
  const dirBadge = dirLabel
    ? `<span class="cam-dir-badge">${escapeHtml(dirLabel)}</span>`
    : '';
  const entry = camImageCache.get(cam.id);
  const badge = getCamBadgeState(cam.id, Boolean(cam.imageUrl), Boolean(cam.iframeUrl));
  const tsBadge = badge
    ? `<span class="cam-ts-badge mono ${badge.cls}" data-cam-ts="${escapeHtml(cam.id)}"><span class="cam-ts-dot"></span><span>${escapeHtml(badge.text)}</span></span>`
    : '';

  let mediaInner = '';
  if (cam.iframeUrl) {
    mediaInner = `<iframe src="${escapeHtml(cam.iframeUrl)}" title="${escapeHtml(cam.title)}" loading="lazy" allow="autoplay; fullscreen; picture-in-picture" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>`;
  } else if (cam.videoUrl) {
    mediaInner = `<video src="${escapeHtml(cam.videoUrl)}" controls muted playsinline style="width:100%;height:100%;object-fit:cover;"></video>`;
  } else if (cam.imageUrl) {
    const hasCached = Boolean(entry?.currentSrc);
    const showFallback = !hasCached && Boolean(entry?.failed);
    const showLoading = !hasCached && !showFallback;
    mediaInner = `
      <img
        ${hasCached ? `src="${escapeHtml(entry.currentSrc)}"` : ''}
        alt="${escapeHtml(cam.title)}"
        data-cam-idx="${idx}"
        data-cam-img="${escapeHtml(cam.id)}"
        style="display:${hasCached ? 'block' : 'none'};"
      />
      <div class="cam-loading-state ${showLoading ? '' : 'hidden'}">
        <span>Fetching live camera frame…</span>
      </div>
      <div class="cam-fallback ${showFallback ? '' : 'hidden'}">
        <strong>${escapeHtml(cam.title)}</strong>
        <span>Camera frame currently unavailable — open live view on source site.</span>
        <a class="btn" href="${escapeHtml(cam.mapUrl)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">Open Source ↗</a>
      </div>
    `;
  } else {
    mediaInner = `
      <div class="cam-fallback">
        <strong>${escapeHtml(cam.title)}</strong>
        <span>Tap below to open the live camera feed on ${escapeHtml(cam.source)}.</span>
        <a class="btn" href="${escapeHtml(cam.mapUrl)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">Open Live Cam ↗</a>
      </div>
    `;
  }

  return `
    <article class="cam-card" data-cam-card="${escapeHtml(cam.id)}">
      <div class="cam-media" data-open-lightbox="${idx}">
        ${mediaInner}
        ${dirBadge}
        ${tsBadge}
      </div>
      <div class="cam-footer">
        <div>
          <div class="cam-title">${escapeHtml(cam.title)}</div>
          <div class="cam-source">${escapeHtml(cam.source)}</div>
        </div>
        <a class="btn" href="${escapeHtml(cam.mapUrl)}" target="_blank" rel="noopener noreferrer">Source ↗</a>
      </div>
    </article>
  `;
}

function renderCams() {
  const cams = buildCameraList();
  // Featured Sail Sand Point webcam near the top of the Now tab
  const sspIdx = cams.findIndex((c) => c.id === 'sail-sand-point');
  const nowSspWrap = $('nowSspCamWrap');
  if (nowSspWrap && sspIdx >= 0) {
    nowSspWrap.innerHTML = renderCamCard(cams[sspIdx], sspIdx);
  }

  // Quick glance: Kirkland Marina + SR 520 West Bridge (#1192)
  const quickCams = [cams[0], cams[2] || cams[1]].filter(Boolean);
  $('quickCamsGrid').innerHTML = quickCams
    .map((cam) => renderCamCard(cam, cams.indexOf(cam)))
    .join('');

  $('allCamsGrid').innerHTML = cams.map((cam, idx) => renderCamCard(cam, idx)).join('');
  $('camsUpdatedText').textContent = `Last refresh ${formatLocalTime(new Date(state.camCacheBust).toISOString())} · Cached frames stay visible while refreshing · Red badge = >5m stale`;

  document.querySelectorAll('[data-open-lightbox]').forEach((el) => {
    el.addEventListener('click', () => {
      const idx = Number(el.dataset.openLightbox);
      const cam = cams[idx];
      if (cam && cam.imageUrl) openLightbox(idx);
    });
  });

  // Only preload visible cameras immediately; preload all 7 once Cams tab is opened
  const camsToPreload =
    state.tab === 'cams'
      ? cams
      : [cams[sspIdx], ...quickCams].filter((c, i, arr) => c && arr.indexOf(c) === i);
  for (const cam of camsToPreload) {
    if (cam.imageUrl) preloadCamFrame(cam, state.camCacheBust);
  }
}

function updateLightboxMedia(cam) {
  const entry = camImageCache.get(cam.id);
  const badge = getCamBadgeState(cam.id, Boolean(cam.imageUrl), Boolean(cam.iframeUrl));
  const dirPart = cam.compassDirection ? ` · ${formatCamDirection(cam.compassDirection)}` : '';
  const tsPart = badge ? ` · ${badge.text}` : '';
  const subEl = $('lightboxSub');
  subEl.textContent = `${cam.source}${dirPart}${tsPart}`;
  subEl.style.color = badge?.isStale ? '#f87171' : '#9eb6c7';

  const img = $('lightboxImg');
  const fb = $('lightboxFallback');
  if (entry?.currentSrc) {
    fb.classList.add('hidden');
    img.style.display = 'block';
    if (img.getAttribute('src') !== entry.currentSrc) {
      img.src = entry.currentSrc;
    }
  } else if (cam.imageUrl && !entry?.failed) {
    fb.classList.add('hidden');
    img.style.display = 'block';
    img.src = cacheBustUrl(cam.imageUrl, state.camCacheBust);
  } else {
    img.style.display = 'none';
    fb.classList.remove('hidden');
  }
}

function openLightbox(idx) {
  const cams = buildCameraList();
  const cam = cams[idx];
  if (!cam) return;
  state.lightboxIdx = idx;
  $('lightboxTitle').textContent = cam.title;
  $('lightboxFallbackTitle').textContent = cam.title;
  updateLightboxMedia(cam);
  $('lightboxSourceLink').href = cam.mapUrl;
  $('camLightbox').classList.remove('hidden');
}

function closeLightbox() {
  $('camLightbox').classList.add('hidden');
  state.lightboxIdx = -1;
}

function renderForecast({ syncChartScroll = true, skipMatrix = false, skipWindows = false } = {}) {
  const fc = state.data.forecast;
  const allModels = fc?.models || [];
  const unitLbl = formatUnitLabel(state.unit);

  // Model visibility checkboxes (all enabled by default)
  const filterBar = $('modelFilterBar');
  if (filterBar) {
    if (allModels.length) {
      const hiddenCount = allModels.filter((m) => state.hiddenModels.has(m.key)).length;
      filterBar.innerHTML = `
        <span class="model-filter-label">Models:</span>
        ${allModels
          .map((m) => {
            const checked = !state.hiddenModels.has(m.key);
            const color = MODEL_COLORS[m.key] || '#0c7c92';
            return `
              <label class="model-checkbox-chip ${checked ? 'checked' : 'unchecked'}" style="--model-col:${color}">
                <input type="checkbox" data-model-toggle="${escapeHtml(m.key)}" ${checked ? 'checked' : ''} />
                <span class="legend-swatch" style="background:${color}"></span>
                <span>${escapeHtml(m.shortName || m.name)}</span>
              </label>
            `;
          })
          .join('')}
        ${hiddenCount > 0 ? '<button type="button" id="showAllModelsBtn" class="chip-btn">Show all</button>' : ''}
      `;
      filterBar.querySelectorAll('[data-model-toggle]').forEach((cb) => {
        cb.addEventListener('change', () => {
          const key = cb.dataset.modelToggle;
          if (cb.checked) state.hiddenModels.delete(key);
          else state.hiddenModels.add(key);
          renderForecast();
        });
      });
      const showAllBtn = $('showAllModelsBtn');
      if (showAllBtn) {
        showAllBtn.addEventListener('click', () => {
          state.hiddenModels.clear();
          renderForecast();
        });
      }
    } else {
      filterBar.innerHTML = '';
    }
  }

  const models = allModels.filter((m) => !state.hiddenModels.has(m.key));

  if (allModels.length && !models.length) {
    if ($('forecastHorizonBar')) $('forecastHorizonBar').innerHTML = '';
    if ($('forecastDayHeader')) {
      $('forecastDayHeader').classList.add('hidden');
      $('forecastDayHeader').innerHTML = '';
    }
    $('forecastChart').innerHTML = '<div class="empty-state">All forecast models are hidden — check one or more models above.</div>';
    $('selectedHourBar').innerHTML = '<span>No forecast models selected.</span>';
    $('foilingWindows').innerHTML = '<div class="empty-state">Enable at least one forecast model above to see foiling windows.</div>';
    $('modelMatrixWrap').innerHTML = '<div class="empty-state">Enable at least one forecast model above to view the hourly matrix.</div>';
    renderSspForecastEmbed();
    updateEpinomoControls();
    return;
  }

  // Build full 10-day (up to 240h) consensus horizon across enabled models
  const now = Date.now();
  const horizon = buildConsensusHorizon(models, now, 240);
  const allTimes = horizon.hours.map((h) => h.time);
  const visibleHours = Math.max(8, Math.min(allTimes.length || 1, state.forecastVisibleHours || 24));
  const maxStartIdx = Math.max(0, allTimes.length - visibleHours);
  state.forecastWindowStartIdx = Math.max(0, Math.min(state.forecastWindowStartIdx, maxStartIdx));

  const selectedGlobalIdx = allTimes.length
    ? Math.max(0, Math.min(state.selectedHourIdx, allTimes.length - 1))
    : 0;
  state.selectedHourIdx = selectedGlobalIdx;

  // 0. 10-Day "At a Glance" Consensus Colored Bar
  const handleHorizonPan = (newStartIdx, targetGlobalIdx) => {
    const curVisible = Math.max(8, Math.min(allTimes.length || 1, state.forecastVisibleHours || 24));
    const curMaxStart = Math.max(0, allTimes.length - curVisible);
    state.forecastWindowStartIdx = Math.max(0, Math.min(curMaxStart, newStartIdx));
    state.selectedHourIdx = Math.max(0, Math.min(Math.max(0, allTimes.length - 1), targetGlobalIdx));
    renderForecast({ syncChartScroll: true });
  };

  renderConsensusHorizonBar(
    $('forecastHorizonBar'),
    horizon,
    state.forecastWindowStartIdx,
    visibleHours,
    selectedGlobalIdx,
    state.unit,
    handleHorizonPan
  );

  // Day Context Header (selected date + sunrise/sunset + model availability)
  const dayHeaderEl = $('forecastDayHeader');
  if (dayHeaderEl) {
    const selHorizonHour = horizon.hours[selectedGlobalIdx];
    if (selHorizonHour) {
      const mDate = String(selHorizonHour.dateKey || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const dObj = mDate ? new Date(Number(mDate[1]), Number(mDate[2]) - 1, Number(mDate[3])) : new Date(selHorizonHour.ts);
      const dayTitle = dObj.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
      const dailyMatch = (fc?.daily || []).find((d) => d.date === selHorizonHour.dateKey);
      const formatSunTime = (iso) => {
        const tm = String(iso || '').match(/T(\d{2}):(\d{2})/);
        if (!tm) return null;
        const h24 = Number(tm[1]);
        const h12 = h24 === 0 ? 12 : h24 > 12 ? h24 - 12 : h24;
        const ampm = h24 >= 12 ? 'PM' : 'AM';
        return `${h12}:${tm[2]} ${ampm}`;
      };
      const riseStr = dailyMatch?.sunrise ? formatSunTime(dailyMatch.sunrise) : null;
      const setStr = dailyMatch?.sunset ? formatSunTime(dailyMatch.sunset) : null;
      const sunHtml =
        riseStr && setStr
          ? `<span class="forecast-sun-meta mono">☀ ${escapeHtml(riseStr)} · ☾ ${escapeHtml(setStr)}</span>`
          : '';
      const activeAtHour = selHorizonHour.modelCount || 0;
      const rangeNote =
        activeAtHour < models.length
          ? `${activeAtHour}/${models.length} models (long-range)`
          : `${activeAtHour}/${models.length} models`;

      dayHeaderEl.classList.remove('hidden');
      dayHeaderEl.innerHTML = `
        <div class="forecast-day-left">
          <strong class="forecast-day-title">${escapeHtml(dayTitle)}</strong>
          ${sunHtml}
        </div>
        <div class="forecast-day-right mono">
          <span>${visibleHours}h view</span>
          <span>·</span>
          <span>${escapeHtml(rangeNote)}</span>
        </div>
      `;
    } else {
      dayHeaderEl.classList.add('hidden');
      dayHeaderEl.innerHTML = '';
    }
  }

  // 1. Foiling Windows (>= 8 mph) across full 10-day horizon linked to chart W1/W2 brackets
  const windows = findFoilingWindows(models, 240, 8);

  // 2. Interactive Scrollable 10-Day SVG Multi-Model Chart (bidirectional sync with consensus bar)
  const chartMeta = renderMultiModelChart(
    $('forecastChart'),
    models,
    state.unit,
    selectedGlobalIdx,
    (globalIdx) => {
      state.selectedHourIdx = Math.max(0, Math.min(allTimes.length - 1, globalIdx));
      renderForecast({ syncChartScroll: false });
    },
    windows,
    (winIdx) => {
      const targetWin = windows[winIdx];
      if (targetWin && allTimes.length) {
        const pIdx = targetWin.peakTime ? allTimes.indexOf(targetWin.peakTime) : -1;
        const sIdx = allTimes.indexOf(targetWin.start);
        const jumpIdx = pIdx !== -1 ? pIdx : sIdx !== -1 ? sIdx : 0;
        state.selectedHourIdx = jumpIdx;
        renderForecast({ syncChartScroll: false });
      }
      const card = document.getElementById(`window-card-${winIdx}`);
      if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        card.classList.remove('just-linked');
        void card.offsetWidth;
        card.classList.add('just-linked');
        setTimeout(() => card.classList.remove('just-linked'), 1600);
      }
    },
    allTimes,
    fc?.daily || [],
    {
      windowStartIdx: state.forecastWindowStartIdx,
      syncScrollToWindow: syncChartScroll,
      onViewportScroll: (newStartIdx, focusGlobalIdx, visHrs, settled) => {
        state.forecastVisibleHours = visHrs;
        const nextMaxStart = Math.max(0, allTimes.length - visHrs);
        state.forecastWindowStartIdx = Math.max(0, Math.min(nextMaxStart, newStartIdx));
        state.selectedHourIdx = Math.max(0, Math.min(Math.max(0, allTimes.length - 1), focusGlobalIdx));
        renderForecast({
          syncChartScroll: false,
          skipMatrix: !settled,
          skipWindows: !settled,
        });
      },
    }
  );

  // Keep consensus bar thumb width matched to the measured visible chart span on first visible paint/resize
  if (chartMeta?.visibleHours && chartMeta.visibleHours !== visibleHours) {
    state.forecastVisibleHours = chartMeta.visibleHours;
    renderConsensusHorizonBar(
      $('forecastHorizonBar'),
      horizon,
      state.forecastWindowStartIdx,
      chartMeta.visibleHours,
      selectedGlobalIdx,
      state.unit,
      handleHorizonPan
    );
    const viewSpan = dayHeaderEl?.querySelector('.forecast-day-right span:first-child');
    if (viewSpan) viewSpan.textContent = `${chartMeta.visibleHours}h view`;
  }

  // 3. Rated Foiling Windows cards linked directly to W1/W2 markers & 10-day bar above
  if (skipWindows && $('foilingWindows')?.children.length) {
    windows.forEach((w, idx) => {
      const card = document.getElementById(`window-card-${idx}`);
      if (!card) return;
      const g0 = allTimes.indexOf(w.start);
      const g1 = allTimes.indexOf(w.end);
      const isActive = g0 !== -1 && g1 !== -1 && selectedGlobalIdx >= g0 && selectedGlobalIdx <= g1;
      card.classList.toggle('active', isActive);
    });
  } else {
    $('foilingWindows').innerHTML = windows.length
      ? windows
          .map((w, idx) => {
            const gear = recommendGear(w.peakWindMph, w.peakGustMph);
            const tier = classifyWindTier(w.peakWindMph, w.peakGustMph);
            const globalStartIdx = allTimes.indexOf(w.start);
            const globalEndIdx = allTimes.indexOf(w.end);
            const globalPeakIdx = w.peakTime ? allTimes.indexOf(w.peakTime) : globalStartIdx;
            const targetGlobalIdx = globalPeakIdx !== -1 ? globalPeakIdx : Math.max(0, globalStartIdx);
            const isActive =
              globalStartIdx !== -1 &&
              globalEndIdx !== -1 &&
              selectedGlobalIdx >= globalStartIdx &&
              selectedGlobalIdx <= globalEndIdx;
            return `
              <button type="button" id="window-card-${idx}" class="window-card ${isActive ? 'active' : ''}" data-window-global="${targetGlobalIdx}" data-window-idx="${idx}">
                <div>
                  <div class="window-head">
                    <span class="window-badge ${tier.tier} mono">W${idx + 1}</span>
                    <span class="window-time">${escapeHtml(formatHourLabel(w.start))} → ${escapeHtml(formatHourLabel(w.end))} (${w.hours}h)</span>
                  </div>
                  <div class="window-detail">
                    Peak ${formatSpeed(w.peakWindMph, state.unit, 0)}–${formatSpeed(w.peakGustMph, state.unit, 0)} ${unitLbl} ${degToCardinal(w.dominantDirDeg)}
                    · <strong class="mono">${escapeHtml(gear.wingSize)}</strong> · Sail <strong class="mono">${escapeHtml(gear.windsurfSail)}</strong>
                  </div>
                </div>
                <span class="verdict-badge ${tier.tier}">${tier.shortLabel}</span>
              </button>
            `;
          })
          .join('')
      : '<div class="empty-state">No 8+ mph wing/windsurf windows detected across the 10-day forecast.</div>';

    $('foilingWindows').querySelectorAll('[data-window-global]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetGlobal = Number(btn.dataset.windowGlobal);
        if (targetGlobal >= 0 && targetGlobal < allTimes.length) {
          const curVis = Math.max(8, Math.min(allTimes.length, state.forecastVisibleHours || 24));
          const curMaxStart = Math.max(0, allTimes.length - curVis);
          state.forecastWindowStartIdx = Math.max(
            0,
            Math.min(curMaxStart, targetGlobal - Math.floor(curVis / 3))
          );
          state.selectedHourIdx = targetGlobal;
          renderForecast({ syncChartScroll: true });
          $('forecastChart')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });
    });
  }

  if (!allTimes.length) {
    $('selectedHourBar').innerHTML = '<span>No hourly data available.</span>';
    $('modelMatrixWrap').innerHTML = '<div class="empty-state">Forecast matrix unavailable.</div>';
    return;
  }

  const selTime = allTimes[selectedGlobalIdx];

  // Consensus + individual model breakdown at selected hour
  const selWinds = [];
  const selGusts = [];
  const selDirs = [];
  const perModelReadings = [];
  for (const m of models) {
    const pt = m.points?.find((p) => p.time === selTime);
    if (pt?.windMph != null) selWinds.push(pt.windMph);
    if (pt?.gustMph != null) selGusts.push(pt.gustMph);
    if (pt?.dirDeg != null) selDirs.push(pt.dirDeg);
    perModelReadings.push({
      key: m.key,
      shortName: m.shortName || m.name,
      color: MODEL_COLORS[m.key] || '#0c7c92',
      windMph: pt?.windMph ?? null,
      gustMph: pt?.gustMph ?? null,
      dirDeg: pt?.dirDeg ?? null,
    });
  }
  const avgWind = selWinds.length ? selWinds.reduce((a, b) => a + b, 0) / selWinds.length : null;
  const avgGust = selGusts.length ? selGusts.reduce((a, b) => a + b, 0) / selGusts.length : null;
  const selDir = selDirs.length ? selDirs[0] : null;
  const selGear = recommendGear(avgWind, avgGust);

  const perModelHtml = perModelReadings
    .map((m) => {
      const hasData = m.windMph != null || m.gustMph != null;
      const avgStr = m.windMph != null ? formatSpeed(m.windMph, state.unit, 1) : '—';
      const gustStr = m.gustMph != null ? formatSpeed(m.gustMph, state.unit, 1) : '—';
      const dirStr = m.dirDeg != null ? degToCardinal(m.dirDeg) : '';
      return `
        <div class="model-readout-pill ${hasData ? '' : 'out-of-range'}" data-model-readout="${escapeHtml(m.key)}" style="--model-col:${m.color}">
          <div class="model-readout-head">
            <span class="model-readout-name"><span class="model-dot" style="background:${m.color}"></span>${escapeHtml(m.shortName)}</span>
            ${dirStr ? `<span class="model-readout-dir mono">${escapeHtml(dirStr)}</span>` : ''}
          </div>
          <div class="model-readout-vals mono">
            ${
              hasData
                ? `<strong>${avgStr}</strong> <small>avg</small> · G <strong>${gustStr}</strong> <small>${unitLbl}</small>`
                : '<small>48h short-range only</small>'
            }
          </div>
        </div>
      `;
    })
    .join('');

  $('selectedHourBar').className = 'selected-hour-bar forecast-selected';
  $('selectedHourBar').innerHTML = `
    <div class="selected-hour-summary">
      <div>
        <strong>${escapeHtml(formatHourLabel(selTime))}</strong>
        <span class="mono" style="margin-left:8px;">
          Consensus ${formatSpeed(avgWind, state.unit, 1)} avg · G ${formatSpeed(avgGust, state.unit, 1)} ${unitLbl} ${degToCardinal(selDir)}
        </span>
      </div>
      <div class="mono">
        <strong>${escapeHtml(selGear.wingSize)}</strong> · Sail <strong>${escapeHtml(selGear.windsurfSail)}</strong>
      </div>
    </div>
    <div class="selected-models-grid" aria-label="Individual forecast model speeds at selected hour">
      ${perModelHtml}
    </div>
  `;

  // 4. Multi-Model Matrix Table (36h slice anchored to current scrolled viewport; deferred until scroll settles)
  if (!skipMatrix) {
    const matrixLen = Math.min(36, allTimes.length);
    let matrixStart = Math.max(0, Math.min(allTimes.length - matrixLen, state.forecastWindowStartIdx));
    if (selectedGlobalIdx < matrixStart) matrixStart = selectedGlobalIdx;
    else if (selectedGlobalIdx >= matrixStart + matrixLen) {
      matrixStart = Math.max(0, Math.min(allTimes.length - matrixLen, selectedGlobalIdx - Math.floor(matrixLen / 3)));
    }
    const matrixHours = allTimes.slice(matrixStart, matrixStart + matrixLen);
    const matrixSelIdx = selectedGlobalIdx - matrixStart;

    const headerCells = matrixHours
      .map((t, i) => {
        const m = t.match(/T(\d{2}):/);
        const hr = m ? Number(m[1]) : 0;
        const lbl = hr === 0 ? '12a' : hr === 12 ? '12p' : hr > 12 ? `${hr - 12}p` : `${hr}a`;
        const dayTag = hr === 0 || i === 0 ? `<div style="font-size:0.62rem;opacity:0.75;">${formatHourLabel(t).split(' ')[0]}</div>` : '';
        return `<th class="${i === matrixSelIdx ? 'selected-col' : ''}" data-matrix-col="${i}">${dayTag}${lbl}</th>`;
      })
      .join('');

    const bodyRows = models
      .map((model) => {
        const map = new Map((model.points || []).map((p) => [p.time, p]));
        const cells = matrixHours
          .map((t, i) => {
            const pt = map.get(t);
            if (!pt || pt.windMph == null) {
              return `<td class="cell-wind cell-calm ${i === matrixSelIdx ? 'selected-col' : ''}" data-matrix-col="${i}">—</td>`;
            }
            const cTier = classifyWindTier(pt.windMph, pt.gustMph);
            return `
              <td class="cell-wind cell-${cTier.tier} ${i === matrixSelIdx ? 'selected-col' : ''}" data-matrix-col="${i}">
                <div class="cell-spd mono">${formatSpeed(pt.windMph, state.unit, 0)}</div>
                <div class="cell-gust mono">${pt.gustMph != null ? formatSpeed(pt.gustMph, state.unit, 0) : ''}</div>
                <div>${miniArrowSvg(pt.dirDeg)}</div>
              </td>
            `;
          })
          .join('');
        return `
          <tr>
            <td>
              <strong>${escapeHtml(model.shortName)}</strong>
              <div style="font-size:0.65rem;color:var(--ink-muted);">${escapeHtml(model.resolution || '')}</div>
            </td>
            ${cells}
          </tr>
        `;
      })
      .join('');

    $('modelMatrixWrap').innerHTML = `
      <table class="model-table">
        <thead>
          <tr>
            <th>Model (${unitLbl})</th>
            ${headerCells}
          </tr>
        </thead>
        <tbody>${bodyRows}</tbody>
      </table>
    `;

    $('modelMatrixWrap').querySelectorAll('[data-matrix-col]').forEach((cell) => {
      cell.addEventListener('click', () => {
        state.selectedHourIdx = matrixStart + Number(cell.dataset.matrixCol);
        renderForecast({ syncChartScroll: false });
      });
    });
  }

  renderSspForecastEmbed();
  updateEpinomoControls();
}

function renderSspForecastEmbed() {
  const card = $('sspForecastCard');
  const frame = $('sspForecastIframe');
  const embedUrl = state.data.ssp?.forecastEmbed?.url;
  if (!card || !frame) return;
  if (embedUrl) {
    card.classList.remove('hidden');
    // Lazy-load external SailFlow iframe only when user opens Forecast tab (keeps initial Now load instant)
    if (state.tab === 'forecast' && frame.src !== embedUrl) {
      frame.src = embedUrl;
    }
  } else {
    card.classList.add('hidden');
  }
}

function updateEpinomoControls() {
  const url = `https://epinomo.ai/atmos/wind/pnw/seattle?hour=${state.epinomoHour}&model=uw-wrf-4km&view=pictures`;
  $('epinomoOpenLink').href = url;
  $('epinomoOpenLink').textContent = `Open Epinomo UW-WRF (${String(state.epinomoHour).padStart(2, '0')}:00) ↗`;
  document.querySelectorAll('[data-epi-hour]').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.epiHour) === state.epinomoHour);
  });
  if (state.epinomoEmbedOpen) {
    $('epinomoFrameWrap').classList.remove('hidden');
    if ($('epinomoIframe').src !== url) {
      $('epinomoIframe').src = url;
    }
  } else {
    $('epinomoFrameWrap').classList.add('hidden');
  }
}

function renderBuoyStats(buoy, unitLbl) {
  const latest = buoy?.latest;
  const stats = [
    {
      label: 'Mid-Lake Wind',
      val: latest?.windMph != null ? `${formatSpeed(latest.windMph, state.unit, 1)} ${unitLbl}` : '—',
    },
    {
      label: 'Peak Gusts',
      val: latest?.gustMph != null ? `${formatSpeed(latest.gustMph, state.unit, 1)} ${unitLbl}` : '—',
    },
    {
      label: 'Direction',
      val: latest?.dirDeg != null ? `${latest.dirCardinal || degToCardinal(latest.dirDeg)} (${Math.round(latest.dirDeg)}°)` : '—',
    },
    {
      label: 'Surface Water Temp',
      val: buoy?.waterTempF != null ? `${buoy.waterTempF.toFixed(1)}°F` : '—',
    },
  ];
  $('buoyStatsGrid').innerHTML = stats
    .map(
      (s) => `
      <div class="stat-box">
        <div class="stat-label">${escapeHtml(s.label)}</div>
        <div class="stat-val mono">${escapeHtml(s.val)}</div>
      </div>`
    )
    .join('');
}

function renderHistoricalTab() {
  const { buoy, ssp, wsdot, stations } = state.data;
  const unitLbl = formatUnitLabel(state.unit);
  const latest = buoy?.latest;

  renderBuoyStats(buoy, unitLbl);

  // Sync lookback window chips
  document.querySelectorAll('[data-hist-hours]').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.histHours) === state.historyHours);
  });

  const histBundle = buildHistoricalStationSeries({
    buoy,
    ssp,
    wsdotStations: wsdot?.weatherStations || [],
    areaStations: stations?.stations || [],
    hoursBack: state.historyHours,
  });

  const allSeries = histBundle.series;
  if (allSeries.length) {
    // Auto-enable core default stations as progressive endpoints arrive unless user manually toggled them
    for (const s of allSeries) {
      if (s.defaultVisible && !state.historyTouchedStations.has(s.key)) {
        state.historyEnabledStations.add(s.key);
      }
    }
    if (state.historyEnabledStations.size === 0 && state.historyTouchedStations.size === 0) {
      allSeries.forEach((s) => state.historyEnabledStations.add(s.key));
    }
    const filterBar = $('historyStationFilterBar');
    if (filterBar) {
      const allSelected = allSeries.every((s) => state.historyEnabledStations.has(s.key));
      filterBar.innerHTML = `
        <span class="model-filter-label">Stations:</span>
        ${allSeries
          .map((s) => {
            const checked = state.historyEnabledStations.has(s.key);
            return `
              <label class="model-checkbox-chip ${checked ? 'checked' : 'unchecked'}" style="--model-col:${s.color}">
                <input type="checkbox" data-hist-station="${escapeHtml(s.key)}" ${checked ? 'checked' : ''} />
                <span class="legend-swatch" style="background:${s.color}"></span>
                <span>${escapeHtml(s.shortName)}</span>
              </label>
            `;
          })
          .join('')}
        ${!allSelected ? '<button type="button" id="showAllHistStationsBtn" class="chip-btn">Show all</button>' : ''}
      `;
      filterBar.querySelectorAll('[data-hist-station]').forEach((cb) => {
        cb.addEventListener('change', () => {
          const key = cb.dataset.histStation;
          state.historyTouchedStations.add(key);
          if (cb.checked) state.historyEnabledStations.add(key);
          else state.historyEnabledStations.delete(key);
          renderHistoricalTab();
        });
      });
      const showAllBtn = $('showAllHistStationsBtn');
      if (showAllBtn) {
        showAllBtn.addEventListener('click', () => {
          allSeries.forEach((s) => {
            state.historyTouchedStations.add(s.key);
            state.historyEnabledStations.add(s.key);
          });
          renderHistoricalTab();
        });
      }
    }

    const activeSeries = allSeries.filter((s) => state.historyEnabledStations.has(s.key));
    const onSelectTs = (ts) => {
      state.historySelectedTs = ts;
      renderHistoricalTab();
    };

    renderMultiStationHistoryChart(
      $('buoyChart'),
      activeSeries,
      histBundle.minTs,
      histBundle.maxTs,
      state.unit,
      state.historySelectedTs,
      onSelectTs
    );
    renderMultiStationTempChart(
      $('buoyTempChart'),
      activeSeries,
      histBundle.minTs,
      histBundle.maxTs,
      buoy?.waterTempF ?? null,
      state.historySelectedTs,
      onSelectTs
    );

    const selBar = $('historySelectedBar');
    if (selBar) {
      if (state.historySelectedTs != null && activeSeries.length) {
        const clampedTs = Math.max(histBundle.minTs, Math.min(histBundle.maxTs, state.historySelectedTs));
        const timeStr = formatLocalTime(new Date(clampedTs).toISOString());
        const cards = activeSeries
          .map((s) => {
            const pt = findClosestHistoryPoint(s.points, clampedTs);
            if (!pt) {
              return `
                <div class="model-readout-pill" data-hist-readout="${escapeHtml(s.key)}" style="--model-col:${s.color}">
                  <div class="model-readout-head">
                    <span class="model-readout-name"><span class="model-dot" style="background:${s.color}"></span>${escapeHtml(s.shortName)}</span>
                  </div>
                  <div class="model-readout-vals mono"><small>No reading nearby</small></div>
                </div>
              `;
            }
            const avgStr = pt.windMph != null ? formatSpeed(pt.windMph, state.unit, 1) : '—';
            const gustStr = pt.gustMph != null ? ` · G <strong>${formatSpeed(pt.gustMph, state.unit, 1)}</strong>` : '';
            const tempStr = pt.airTempF != null ? ` · ${Math.round(pt.airTempF)}°F` : '';
            const dirStr = pt.dirDeg != null ? degToCardinal(pt.dirDeg) : '';
            return `
              <div class="model-readout-pill" data-hist-readout="${escapeHtml(s.key)}" style="--model-col:${s.color}">
                <div class="model-readout-head">
                  <span class="model-readout-name"><span class="model-dot" style="background:${s.color}"></span>${escapeHtml(s.shortName)}</span>
                  ${dirStr ? `<span class="model-readout-dir mono">${escapeHtml(dirStr)}</span>` : ''}
                </div>
                <div class="model-readout-vals mono">
                  <strong>${avgStr}</strong>${gustStr} <small>${unitLbl}${escapeHtml(tempStr)}</small>
                </div>
              </div>
            `;
          })
          .join('');
        selBar.classList.remove('hidden');
        selBar.innerHTML = `
          <div class="selected-hour-summary">
            <div><strong>Historical Snapshot · ${escapeHtml(timeStr)}</strong></div>
            <button type="button" id="clearHistSelectionBtn" class="chip-btn">Clear</button>
          </div>
          <div class="selected-models-grid">${cards}</div>
        `;
        $('clearHistSelectionBtn')?.addEventListener('click', () => {
          state.historySelectedTs = null;
          renderHistoricalTab();
        });
      } else {
        selBar.classList.add('hidden');
        selBar.innerHTML = '';
      }
    }
  } else {
    const filterBar = $('historyStationFilterBar');
    if (filterBar) filterBar.innerHTML = '';
    const selBar = $('historySelectedBar');
    if (selBar) {
      selBar.classList.add('hidden');
      selBar.innerHTML = '';
    }
    renderBuoyHistoryChart($('buoyChart'), buoy?.history24h || [], state.unit);
    renderTempHistoryChart($('buoyTempChart'), buoy?.history24h || [], buoy?.waterTempF ?? null);
  }

  const wetsuit = recommendWetsuit(buoy?.waterTempF);
  const noteParts = [];
  if (wetsuit) noteParts.push(`Wetsuit guide: ${wetsuit}.`);
  if (latest?.airTempF != null) noteParts.push(`Air temp at buoy: ${Math.round(latest.airTempF)}°F.`);
  if (latest?.pressure != null) noteParts.push(`Pressure: ${latest.pressure} hPa.`);
  if (buoy?.note) noteParts.push(buoy.note);
  $('buoyExtraNote').textContent = noteParts.join(' ') || 'Provisional data courtesy of King County Lake Buoy program.';

  // Recent sensor snapshot table (wind, gust, temp, observation age)
  const sensorsWrap = $('historicalSensorsWrap');
  if (sensorsWrap) {
    const rows = [];
    if (buoy?.ok && buoy.latest?.windMph != null) {
      rows.push({
        name: 'Lake WA Buoy',
        sourceType: 'buoy',
        windMph: buoy.latest.windMph,
        gustMph: buoy.latest.gustMph,
        dirDeg: buoy.latest.dirDeg,
        airTempF: buoy.latest.airTempF,
        waterTempF: buoy.waterTempF,
        timestamp: buoy.latest.time || buoy.fetchedAt,
      });
    }
    if (ssp?.ok && ssp.windMph != null) {
      rows.push({
        name: 'Sail Sand Point',
        sourceType: 'ssp',
        windMph: ssp.windMph,
        gustMph: ssp.gustMph,
        dirDeg: ssp.dirDeg,
        airTempF: ssp.airTempF,
        waterTempF: null,
        timestamp: ssp.timestamp || ssp.fetchedAt,
      });
    }
    for (const s of wsdot?.weatherStations || []) {
      rows.push({
        name: s.name,
        sourceType: 'wsdot',
        windMph: s.windMph,
        gustMph: s.gustMph,
        dirDeg: s.dirDeg,
        airTempF: s.airTempF,
        waterTempF: null,
        timestamp: s.timestamp,
      });
    }
    for (const s of stations?.stations || []) {
      rows.push({
        name: s.name,
        sourceType: s.id === 'NOAA-9447130' ? 'coops' : 'nws',
        windMph: s.windMph,
        gustMph: s.gustMph,
        dirDeg: s.dirDeg,
        airTempF: s.airTempF,
        waterTempF: null,
        timestamp: s.timestamp,
      });
    }

    sensorsWrap.innerHTML = rows.length
      ? `
        <table class="model-table">
          <thead>
            <tr>
              <th>Sensor</th>
              <th>Wind (${unitLbl})</th>
              <th>Gusts</th>
              <th>Dir</th>
              <th>Temp</th>
              <th>Observed</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map((r) => {
                const f = assessReadingFreshness(r.timestamp, r.sourceType);
                const tempParts = [];
                if (r.airTempF != null) tempParts.push(`${Math.round(r.airTempF)}°F air`);
                if (r.waterTempF != null) tempParts.push(`${r.waterTempF.toFixed(1)}°F H₂O`);
                return `
                  <tr>
                    <td><strong>${escapeHtml(r.name)}</strong></td>
                    <td class="mono"><strong>${formatSpeed(r.windMph, state.unit, 1)}</strong></td>
                    <td class="mono">${r.gustMph != null ? formatSpeed(r.gustMph, state.unit, 1) : '—'}</td>
                    <td class="mono">${escapeHtml(degToCardinal(r.dirDeg))}</td>
                    <td class="mono">${tempParts.length ? escapeHtml(tempParts.join(' · ')) : '—'}</td>
                    <td class="mono ${f.isStale ? 'text-stale' : ''}">${escapeHtml(f.ageText)}</td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      `
      : '<div class="empty-state">No recent sensor readings available.</div>';
  }
}

function getGearCatalogForCategory(cat) {
  if (cat === 'board') return QUIVER_BOARDS;
  if (cat === 'mast') return QUIVER_MASTS;
  if (cat === 'boom') return QUIVER_BOOMS;
  if (cat === 'wing') return QUIVER_WINGS;
  return QUIVER_SAILS;
}

function selectGearItem(category, itemId) {
  const catalog = getGearCatalogForCategory(category);
  const exists = catalog.some((item) => item.id === itemId);
  state.gearCategory = category;
  state.selectedGearId = exists ? itemId : catalog[0]?.id || '';
  renderGearMatcher();
  renderQuiverTable();
}

function renderGearMatcher() {
  const selectEl = $('gearMatcherSelect');
  const chipsEl = $('gearPickerChips');
  const resultsEl = $('gearMatchResults');
  if (!selectEl || !chipsEl || !resultsEl) return;

  const cat = state.gearCategory;
  const catalog = getGearCatalogForCategory(cat);
  if (!catalog.some((i) => i.id === state.selectedGearId)) {
    state.selectedGearId = catalog[0]?.id || '';
  }

  document.querySelectorAll('[data-gear-cat]').forEach((btn) => {
    const active = btn.dataset.gearCat === cat;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  selectEl.innerHTML = catalog
    .map(
      (item) =>
        `<option value="${escapeHtml(item.id)}" ${item.id === state.selectedGearId ? 'selected' : ''}>${escapeHtml(item.name)}</option>`
    )
    .join('');

  chipsEl.innerHTML = catalog
    .map(
      (item) => `
        <button
          type="button"
          class="chip-btn ${item.id === state.selectedGearId ? 'active' : ''}"
          data-gear-pick="${escapeHtml(item.id)}"
        >${escapeHtml(item.name)}</button>
      `
    )
    .join('');

  chipsEl.querySelectorAll('[data-gear-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedGearId = btn.dataset.gearPick;
      renderGearMatcher();
      renderQuiverTable();
    });
  });

  const match = findMatchingGear(cat, state.selectedGearId);
  resultsEl.innerHTML = `
    <div class="matcher-selected-banner">
      <div class="matcher-selected-title">${escapeHtml(match.selected.name)}</div>
      <div class="matcher-selected-sub mono">${escapeHtml(match.selected.subtitle)}</div>
    </div>
    <div class="matcher-groups">
      ${match.groups
        .map(
          (g) => `
          <div class="matcher-group">
            <h3 class="matcher-group-title">${escapeHtml(g.title)}</h3>
            <div class="matcher-cards">
              ${
                g.items.length
                  ? g.items
                      .map(
                        (item) => `
                        <button
                          type="button"
                          class="matcher-item-card"
                          data-pivot-cat="${escapeHtml(g.category)}"
                          data-pivot-id="${escapeHtml(item.id)}"
                        >
                          <div class="matcher-item-top">
                            <strong>${escapeHtml(item.name)}</strong>
                            ${item.badge ? `<span class="matcher-item-badge ${item.badge === 'Ideal' ? 'ideal' : ''}">${escapeHtml(item.badge)}</span>` : ''}
                          </div>
                          <div class="matcher-item-detail">${escapeHtml(item.detail)}</div>
                        </button>
                      `
                      )
                      .join('')
                  : '<div class="empty-state">No matching items in quiver.</div>'
              }
            </div>
          </div>
        `
        )
        .join('')}
    </div>
  `;

  resultsEl.querySelectorAll('[data-pivot-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectGearItem(btn.dataset.pivotCat, btn.dataset.pivotId);
    });
  });
}

function renderCalculator() {
  const windMph = Number($('calcWindSlider').value);
  const gustSpread = Number($('calcGustSlider').value);
  const gustMph = windMph + gustSpread;
  const unitLbl = formatUnitLabel(state.unit);

  $('calcWindVal').textContent = `${formatSpeed(windMph, state.unit, 1)} ${unitLbl}`;
  $('calcGustVal').textContent = `+${formatSpeed(gustSpread, state.unit, 0)} ${unitLbl} (${formatSpeed(gustMph, state.unit, 0)} ${unitLbl} gusts)`;

  const rec = recommendGear(windMph, gustMph);
  $('calcWing').textContent = rec.wingSize;
  $('calcWingSpec').textContent = rec.wingSpec || '5m / 6m / 8m quiver';
  if ($('calcWingBoardPick')) {
    $('calcWingBoardPick').textContent = rec.wingBoardPick ? `Board: ${rec.wingBoardPick}` : '';
  }
  $('calcWindsurf').textContent = rec.windsurfSail;
  $('calcWindsurfSpec').textContent = rec.windsurfSpec || 'Sail & rigging specs';
  $('calcBoardPick').textContent = `Board: ${rec.boardPick}`;
  $('calcNote').textContent = rec.riggingNote;
}

function renderQuiverTable() {
  const wrap = $('quiverTableWrap');
  if (!wrap) return;
  const wingsList = QUIVER_WINGS.map(
    (w) => `<strong>${escapeHtml(w.name)}</strong> (${escapeHtml(w.windRangeMph)} · ${escapeHtml(w.role)})`
  ).join(' · ');

  const sailRows = QUIVER_SAILS.map((s) => {
    const isSelected = state.gearCategory === 'sail' && state.selectedGearId === s.id;
    return `
      <tr class="quiver-sail-row ${isSelected ? 'selected-row' : ''}" data-quiver-sail="${escapeHtml(s.id)}">
        <td><strong>${escapeHtml(s.name)}</strong></td>
        <td class="mono">${s.luff ?? '—'}</td>
        <td class="mono">${escapeHtml(s.mast || '—')}</td>
        <td class="mono">${s.boom ?? '—'}</td>
        <td style="text-align:left;">${escapeHtml(s.boomGear || '—')}</td>
      </tr>`;
  }).join('');

  const mastsList = QUIVER_MASTS.map(
    (m) => `<strong>${escapeHtml(m.name)}</strong> (${escapeHtml(m.notes)})`
  ).join(' · ');

  const boomsList = QUIVER_BOOMS.map(
    (b) => `<strong>${escapeHtml(b.name)}</strong> (${escapeHtml(b.notes)})`
  ).join(' · ');

  const wingBoardsList = QUIVER_BOARDS.filter((b) => b.discipline === 'wingfoil')
    .map((b) => `<strong>${escapeHtml(b.name)}</strong> (${escapeHtml(b.role)})`)
    .join(' · ');

  const windsurfBoardsList = QUIVER_BOARDS.filter((b) => b.discipline === 'windsurf')
    .map((b) => `<strong>${escapeHtml(b.name)}</strong> (${escapeHtml(b.role)})`)
    .join(' · ');

  wrap.innerHTML = `
    <div style="padding:10px 12px;font-size:0.78rem;color:var(--ink-secondary);border-bottom:1px solid var(--border);line-height:1.5;">
      <div><strong>Wingfoil Quiver:</strong> ${wingsList}</div>
      <div style="margin-top:4px;"><strong>Wingfoil Boards:</strong> ${wingBoardsList}</div>
    </div>
    <table class="model-table">
      <thead>
        <tr>
          <th>Windsurf Sail</th>
          <th>Luff</th>
          <th>Mast</th>
          <th>Boom</th>
          <th style="text-align:left;">Recommended Boom</th>
        </tr>
      </thead>
      <tbody>${sailRows}</tbody>
    </table>
    <div style="padding:10px 12px;font-size:0.75rem;color:var(--ink-secondary);border-top:1px solid var(--border);line-height:1.55;">
      <div><strong>Masts:</strong> ${mastsList}</div>
      <div style="margin-top:6px;"><strong>Booms:</strong> ${boomsList}</div>
      <div style="margin-top:6px;"><strong>Windsurf Boards:</strong> ${windsurfBoardsList}</div>
    </div>
  `;

  wrap.querySelectorAll('[data-quiver-sail]').forEach((row) => {
    row.addEventListener('click', () => {
      selectGearItem('sail', row.dataset.quiverSail);
      $('gearMatcherCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

function renderOriginalLinks() {
  $('resourceLinksGrid').innerHTML = ORIGINAL_LINKS.map(
    (item) => `
      <a class="resource-link" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">
        <span>${escapeHtml(item.label)} <small style="display:block;color:var(--ink-muted);font-weight:500;">${escapeHtml(item.sub)}</small></span>
        <span>Open ↗</span>
      </a>
    `
  ).join('');
}

/* ---------- Navigation, Units, Theme & Timers ---------- */

function setTab(tabName) {
  state.tab = tabName;
  document.querySelectorAll('.tab-panel').forEach((el) => {
    el.classList.toggle('active', el.id === `tab-${tabName}`);
  });
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  if (windMapCtrl) {
    windMapCtrl.setVisible(tabName === 'now');
  }
  if (tabName === 'forecast') {
    renderForecast({ syncChartScroll: true, skipMatrix: true, skipWindows: true });
    renderSspForecastEmbed();
  } else if (tabName === 'cams') {
    for (const cam of buildCameraList()) {
      if (cam.imageUrl) preloadCamFrame(cam, state.camCacheBust);
    }
  }
  const mainEl = document.querySelector('main.container');
  if (mainEl) mainEl.scrollTop = 0;
  window.scrollTo({ top: 0, behavior: 'instant' });
}

/**
 * Lock mobile flex shell height to the actual unobstructed visual viewport height
 * so Android standalone PWA bottom navigation never slips beneath OS navigation controls.
 */
function syncAppViewportHeight() {
  const vv = window.visualViewport;
  if (vv && Math.abs(vv.scale - 1) > 0.02) return;
  const h = vv ? Math.round(vv.height) : window.innerHeight;
  if (h > 200) {
    document.documentElement.style.setProperty('--app-height', `${h}px`);
  }
}

function syncUnitButtons() {
  $('unitMphBtn').classList.toggle('active', state.unit === 'mph');
  $('unitKphBtn').classList.toggle('active', state.unit === 'kph');
  $('unitKtBtn').classList.toggle('active', state.unit === 'kt');
}

function setUnit(unit) {
  state.unit = VALID_UNITS.has(unit) ? unit : 'mph';
  localStorage.setItem('lww_unit', state.unit);
  syncUnitButtons();
  renderAll();
}

function applyTheme(theme) {
  state.theme = theme === 'dark' ? 'dark' : 'light';
  localStorage.setItem('lww_theme', state.theme);
  document.documentElement.setAttribute('data-theme', state.theme);
}

function configureCamTimer() {
  if (camTimer) clearInterval(camTimer);
  if (state.autoRefreshCams) {
    camTimer = setInterval(() => {
      state.camCacheBust = Date.now();
      renderCams();
    }, 120_000);
  }
  if (!camBadgeTimer) {
    camBadgeTimer = setInterval(refreshAllCamBadges, 15_000);
  }
}

function wireEvents() {
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => setTab(btn.dataset.tab));
  });

  $('seeAllCamsBtn').addEventListener('click', () => setTab('cams'));
  if ($('nowSspAllCamsBtn')) {
    $('nowSspAllCamsBtn').addEventListener('click', () => setTab('cams'));
  }
  if ($('toggleWindSimBtn')) {
    $('toggleWindSimBtn').addEventListener('click', () => {
      state.windSimEnabled = !state.windSimEnabled;
      const btn = $('toggleWindSimBtn');
      btn.classList.toggle('active', state.windSimEnabled);
      btn.setAttribute('aria-pressed', String(state.windSimEnabled));
      windMapCtrl?.setSimEnabled(state.windSimEnabled);
    });
  }

  document.querySelectorAll('[data-unit]').forEach((btn) => {
    btn.addEventListener('click', () => setUnit(btn.dataset.unit));
  });

  $('refreshBtn').addEventListener('click', () => loadAllData({ forceDemo: false }));
  $('retryLiveBtn').addEventListener('click', () => loadAllData({ forceDemo: false }));

  $('themeBtn').addEventListener('click', () => {
    applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  });

  document.querySelectorAll('[data-scenario]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (cachedDemoBuilder) {
        applyDemoDataSync(btn.dataset.scenario, 'Preview mode (sample Lake Washington scenario)');
        renderAll();
      } else {
        applyDemoData(btn.dataset.scenario, 'Preview mode (sample Lake Washington scenario)').then(renderAll);
      }
    });
  });

  document.querySelectorAll('[data-spot]').forEach((btn) => {
    btn.addEventListener('click', () => loadForecastSpot(btn.dataset.spot));
  });

  document.querySelectorAll('[data-hist-hours]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.historyHours = Number(btn.dataset.histHours) || 12;
      state.historySelectedTs = null;
      renderHistoricalTab();
    });
  });

  document.querySelectorAll('[data-epi-hour]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.epinomoHour = Number(btn.dataset.epiHour);
      updateEpinomoControls();
    });
  });

  $('epinomoEmbedBtn').addEventListener('click', () => {
    state.epinomoEmbedOpen = !state.epinomoEmbedOpen;
    updateEpinomoControls();
  });

  $('refreshCamsBtn').addEventListener('click', () => {
    state.camCacheBust = Date.now();
    renderCams();
  });

  $('autoRefreshCamsBtn').addEventListener('click', () => {
    state.autoRefreshCams = !state.autoRefreshCams;
    $('autoRefreshCamsBtn').classList.toggle('active', state.autoRefreshCams);
    configureCamTimer();
  });

  $('calcWindSlider').addEventListener('input', renderCalculator);
  $('calcGustSlider').addEventListener('input', renderCalculator);

  // Interactive Gear Matcher events
  document.querySelectorAll('[data-gear-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = btn.dataset.gearCat;
      const firstId = getGearCatalogForCategory(cat)[0]?.id || '';
      selectGearItem(cat, firstId);
    });
  });
  if ($('gearMatcherSelect')) {
    $('gearMatcherSelect').addEventListener('change', (e) => {
      state.selectedGearId = e.target.value;
      renderGearMatcher();
      renderQuiverTable();
    });
  }
  if ($('inspectCalcSailBtn')) {
    $('inspectCalcSailBtn').addEventListener('click', () => {
      const windMph = Number($('calcWindSlider').value);
      const gustMph = windMph + Number($('calcGustSlider').value);
      const rec = recommendGear(windMph, gustMph);
      const matchedSail =
        QUIVER_SAILS.find((s) => s.name === rec.windsurfSail) ||
        QUIVER_SAILS.find((s) => rec.windsurfSail.includes(String(s.size)));
      if (matchedSail) {
        selectGearItem('sail', matchedSail.id);
      } else {
        selectGearItem('board', 'windsurfer-lt');
      }
      $('gearMatcherCard')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  // Lightbox controls
  $('lightboxClose').addEventListener('click', closeLightbox);
  $('camLightbox').addEventListener('click', (e) => {
    if (e.target === $('camLightbox')) closeLightbox();
  });
  $('lightboxRefresh').addEventListener('click', () => {
    state.camCacheBust = Date.now();
    const cams = buildCameraList();
    if (state.lightboxIdx >= 0 && cams[state.lightboxIdx]) {
      preloadCamFrame(cams[state.lightboxIdx], state.camCacheBust);
      updateLightboxMedia(cams[state.lightboxIdx]);
    }
  });
  $('lightboxPrev').addEventListener('click', () => {
    const cams = buildCameraList();
    const withImg = cams.map((c, i) => (c.imageUrl ? i : -1)).filter((i) => i >= 0);
    if (!withImg.length) return;
    const pos = withImg.indexOf(state.lightboxIdx);
    const nextPos = (pos - 1 + withImg.length) % withImg.length;
    openLightbox(withImg[nextPos]);
  });
  $('lightboxNext').addEventListener('click', () => {
    const cams = buildCameraList();
    const withImg = cams.map((c, i) => (c.imageUrl ? i : -1)).filter((i) => i >= 0);
    if (!withImg.length) return;
    const pos = withImg.indexOf(state.lightboxIdx);
    const nextPos = (pos + 1) % withImg.length;
    openLightbox(withImg[nextPos]);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeLightbox();
  });
}

/* ---------- Boot ---------- */

(function init() {
  syncAppViewportHeight();
  window.addEventListener('resize', syncAppViewportHeight, { passive: true });
  window.addEventListener('orientationchange', syncAppViewportHeight, { passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncAppViewportHeight, { passive: true });
    window.visualViewport.addEventListener('scroll', syncAppViewportHeight, { passive: true });
  }

  applyTheme(state.theme);
  syncUnitButtons();
  $('heroUnit').textContent = formatUnitLabel(state.unit);
  wireEvents();
  configureCamTimer();

  // Render static/quiver sections once up front so progressive live updates stay lightweight
  renderGearMatcher();
  renderCalculator();
  renderQuiverTable();
  renderOriginalLinks();

  const params = new URLSearchParams(window.location.search);
  const forceDemo = params.get('demo') === '1';
  loadAllData({ forceDemo });
})();
