import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mphToKt,
  mphToKph,
  formatSpeed,
  formatUnitLabel,
  degToCardinal,
  classifyWindTier,
  recommendGear,
  recommendLaunch,
  recommendWetsuit,
  selectPrimaryReading,
  findFoilingWindows,
  windSpeedToColor,
  buildConsensusHorizon,
  classifyDaylightHours,
  assessReadingFreshness,
  summarizeNext3Hours,
  classifyCamFreshness,
  findMatchingGear,
  buildHistoricalStationSeries,
  findClosestHistoryPoint,
  windToUV,
  uvToWind,
  sampleWindField,
  buildWindMapTimeline,
  buildFeedCachePayload,
  readFreshFeedCache,
  LIVE_CACHE_TTL_MS,
  QUIVER_WINGS,
  QUIVER_SAILS,
  QUIVER_MASTS,
  QUIVER_BOOMS,
  QUIVER_BOARDS,
} from '../public/js/wind-engine.js';
import { buildDemoBundle } from '../public/js/demo-data.js';
import { extractSspEmbeds, extractSspPwsUrl, buildEnvSspConfig } from '../functions/api/ssp.js';
import { parseDelimitedTable, parseMeteorologyTable } from '../functions/api/buoy.js';
import { normalizeWindFieldResponse } from '../functions/api/wind-field.js';
import { normalizeWsdotWeatherFeature } from '../functions/api/wsdot.js';

test('unit conversions (mph, kph, kt) and compass formatting', () => {
  assert.equal(Math.round(mphToKt(10) * 10) / 10, 8.7);
  assert.equal(Math.round(mphToKph(10) * 10) / 10, 16.1);
  assert.equal(formatSpeed(15, 'mph'), '15');
  assert.equal(formatSpeed(15, 'kt'), '13');
  assert.equal(formatSpeed(15, 'kph'), '24');
  assert.equal(formatUnitLabel('mph'), 'mph');
  assert.equal(formatUnitLabel('kph'), 'kph');
  assert.equal(formatUnitLabel('kt'), 'kt');
  assert.equal(degToCardinal(180), 'S');
  assert.equal(degToCardinal(202), 'SSW');
  assert.equal(degToCardinal(355), 'N');
});

test('8 mph wingfoiling baseline classification', () => {
  assert.equal(classifyWindTier(6, 7).foilable, false);
  assert.equal(classifyWindTier(6, 7).tier, 'calm');
  assert.equal(classifyWindTier(8.2, 10).foilable, true);
  assert.equal(classifyWindTier(8.2, 10).tier, 'baseline');
  assert.equal(classifyWindTier(13, 17).tier, 'prime');
  assert.equal(classifyWindTier(18, 24).tier, 'lit');
  assert.equal(classifyWindTier(25, 31).tier, 'storm');
});

test('personal wingfoil (5m, 6m, 8m) and windsurf quiver recommendations (no windfoil)', () => {
  assert.deepEqual(QUIVER_WINGS.map((w) => w.size), [5, 6, 8]);
  assert.equal(QUIVER_SAILS.length, 16);
  assert.equal(QUIVER_BOARDS.length, 10);

  const light = recommendGear(5, 6);
  assert.equal(light.foilable, false);
  assert.equal('windfoilSail' in light, false);
  assert.match(light.windsurfSail, /Windsurfer LT/);
  assert.match(light.wingSize, /Wait/);

  const baseline = recommendGear(8.5, 10.5);
  assert.equal(baseline.foilable, true);
  assert.equal(baseline.wingSize, '8m Wing');
  assert.match(baseline.windsurfSail, /12\.0 Warp/);

  const steady = recommendGear(11, 14);
  assert.equal(steady.wingSize, '8m Wing');
  assert.equal(steady.windsurfSail, '8.5 Sailworks Retro');
  assert.match(steady.windsurfSpec, /Luff 511/);

  const prime = recommendGear(14, 17);
  assert.equal(prime.wingSize, '6m Wing');
  assert.equal(prime.windsurfSail, '8.0 Maui');
  assert.match(prime.windsurfSpec, /Luff 487/);

  const strong = recommendGear(21, 25);
  assert.equal(strong.wingSize, '5m Wing');
  assert.equal(strong.wingBoardPick, 'Dragonfly 115L');
  assert.equal(strong.windsurfSail, '6.3 Goya');
  assert.match(strong.boardPick, /Shark 130L|Starboard Kode 98L/);
  assert.doesNotMatch(strong.boardPick, /Dragonfly|Bee/i);

  const nuking = recommendGear(25, 30);
  assert.equal(nuking.wingSize, '5m Wing');
  assert.equal(nuking.windsurfSail, '5.6 Sailworks Syncro');
  assert.match(nuking.boardPick, /Starboard Kode 98L/);
  assert.doesNotMatch(nuking.boardPick, /Dragonfly|Bee/i);
});

// Invariant: wingfoil boards (Dragonfly 115L & Fanatic Bee 125L) are never recommended for windsurfing.
test('Bee and Dragonfly are strictly wingfoil boards and never recommended for windsurfing', () => {
  for (let mph = 4; mph <= 35; mph += 1) {
    const rec = recommendGear(mph, mph + 4);
    assert.doesNotMatch(rec.boardPick, /Dragonfly|Bee/i);
  }
  for (const sail of QUIVER_SAILS) {
    const res = findMatchingGear('sail', sail.id);
    const boardNames = res.groups[2].items.map((i) => i.name);
    assert.ok(!boardNames.some((n) => /Dragonfly|Bee/i.test(n)), `Sail ${sail.name} matched wingfoil board`);
  }
  const df = findMatchingGear('board', 'dragonfly-115');
  assert.equal(df.groups[0].category, 'wing');
  assert.ok(df.groups[0].items.some((w) => w.name === '5m Wing'));
  const bee = findMatchingGear('board', 'bee-125');
  assert.equal(bee.groups[0].category, 'wing');
  assert.ok(bee.groups[0].items.some((w) => w.name === '8m Wing'));
});

// Verify selectPrimaryReading prioritizes fresh SSP over Buoy/Bridge, prefers fresh over stale, and borrows gusts >= wind.
test('selectPrimaryReading prioritizes fresh Sail Sand Point and falls back cleanly when stale or missing gusts', () => {
  const now = Date.parse('2026-12-15T12:00:00Z');
  const freshTs = new Date(now - 4 * 60_000).toISOString();
  const staleTs = new Date(now - 90 * 60_000).toISOString();

  // 1. Fresh SSP wins over fresh Buoy while retaining Buoy water temperature
  const sspWins = selectPrimaryReading({
    buoy: {
      ok: true,
      latest: { windMph: 11.2, gustMph: null, dirDeg: 185, dirCardinal: 'S', airTempF: 48, time: freshTs },
      waterTempF: 47.5,
    },
    ssp: {
      ok: true,
      windMph: 13.4,
      gustMph: 18.2,
      dirDeg: 190,
      dirCardinal: 'S',
      airTempF: 47,
      timestamp: freshTs,
    },
    wsdotStations: [],
    areaStations: [],
    nowMs: now,
  });
  assert.equal(sspWins.shortName, 'SSP');
  assert.equal(sspWins.windMph, 13.4);
  assert.equal(sspWins.gustMph, 18.2);
  assert.equal(sspWins.waterTempF, 47.5);

  // 2. Fresh WSDOT Bridge beats stale SSP and stale Buoy
  const bridgeWins = selectPrimaryReading({
    buoy: {
      ok: true,
      latest: { windMph: 6.9, gustMph: null, dirDeg: 156, dirCardinal: 'SSE', airTempF: 46, time: staleTs },
      waterTempF: 50.3,
    },
    ssp: {
      ok: true,
      windMph: 5.0,
      gustMph: 7.0,
      dirDeg: 160,
      dirCardinal: 'SSE',
      airTempF: 45,
      timestamp: staleTs,
    },
    wsdotStations: [
      { name: 'SR 520 Bridge', isBridge: true, windMph: 12.0, gustMph: null, dirDeg: 180, dirCardinal: 'S', airTempF: 47, timestamp: freshTs },
    ],
    areaStations: [
      { id: 'KRNT', name: 'Renton', windMph: 10.0, gustMph: 16.5, dirDeg: 180, dirCardinal: 'S', airTempF: 48, timestamp: freshTs },
    ],
    nowMs: now,
  });
  assert.equal(bridgeWins.shortName, 'SR-520');
  assert.equal(bridgeWins.gustMph, 16.5);
  assert.equal(bridgeWins.gustSource, 'KRNT');

  // 3. Never borrow a donor gust that is lower than primary sustained wind
  const noLowGust = selectPrimaryReading({
    buoy: {
      ok: true,
      latest: { windMph: 11.2, gustMph: null, dirDeg: 185, dirCardinal: 'S', airTempF: 48, time: freshTs },
      waterTempF: 47.5,
    },
    ssp: null,
    wsdotStations: [],
    areaStations: [
      { id: 'KRNT', name: 'Renton', windMph: 4.0, gustMph: 6.0, dirDeg: 180, dirCardinal: 'S', airTempF: 48, timestamp: freshTs },
    ],
    nowMs: now,
  });
  assert.equal(noLowGust.shortName, 'Lake Buoy');
  assert.equal(noLowGust.gustMph, null);
});

test('Lake Washington launch advisor distinguishes Southerly vs Northerly fetch', () => {
  const south = recommendLaunch(190);
  assert.ok(south.primaryLaunches.includes('Magnuson South Point'));

  const north = recommendLaunch(5);
  assert.ok(north.primaryLaunches.includes('Sail Sand Point'));

  assert.match(recommendWetsuit(47), /5\/4/);
  assert.match(recommendWetsuit(66), /3\/2/);
});

test('multi-model foiling window detection finds upcoming >= 8 mph windows with peakTime', () => {
  const demo = buildDemoBundle('southerly');
  const windows = findFoilingWindows(demo.forecast.models, 48);
  assert.ok(windows.length > 0);
  assert.ok(windows[0].peakWindMph >= 8);
  assert.ok(Boolean(windows[0].peakTime));
});

test('SSP extractor separates SailFlow forecast embed from webcam.io widget and extracts KWASEATT232 PWS URL', () => {
  const html = `
    <script type="text/javascript">window.timelapseview_options=window.timelapseview_options || {};window.timelapseview_options["gZmtA"] = {"e":"90lQN9","t":"7"};</script>
    <script src="https://webcam.io/s/widget-v1_03.load.js?i=gZmtA" async></script>
    <iframe src="https://widgets.sailflow.com/widgets/web/modelTable?spot_id=116695&units_wind=mph"></iframe>
    <script>
      async function loadWeather() {
        const response = await fetch('https://api.weather.com/v2/pws/observations/current?stationId=KWASEATT232&format=json&units=e&apiKey=testkey123');
      }
    </script>
  `;
  const res = extractSspEmbeds(html);
  assert.equal(res.forecastEmbed?.url, 'https://widgets.sailflow.com/widgets/web/modelTable?spot_id=116695&units_wind=mph');
  assert.equal(res.webcam?.type, 'iframe');
  assert.equal(res.webcam?.provider, 'webcam.io');
  assert.equal(res.webcam?.embedId, '90lQN9');
  assert.equal(res.webcam?.url, '/ssp-cam.html?i=gZmtA&e=90lQN9&t=7');
  assert.equal(
    extractSspPwsUrl(html),
    'https://api.weather.com/v2/pws/observations/current?stationId=KWASEATT232&format=json&units=e&apiKey=testkey123'
  );
});

// Verify reading freshness classifies age and remaining validity across feed cadences.
test('assessReadingFreshness reports staleness and validity window', () => {
  const now = Date.parse('2026-12-15T20:00:00Z');
  const cases = [
    { minsAgo: 5, sourceType: 'buoy', expectedStatus: 'fresh', expectedStale: false, expectedRem: 15 },
    { minsAgo: 15, sourceType: 'buoy', expectedStatus: 'aging', expectedStale: false, expectedRem: 5 },
    { minsAgo: 32, sourceType: 'buoy', expectedStatus: 'stale', expectedStale: true, expectedRem: 0 },
    { minsAgo: 45, sourceType: 'nws', expectedStatus: 'aging', expectedStale: false, expectedRem: 15 },
    { minsAgo: 70, sourceType: 'nws', expectedStatus: 'stale', expectedStale: true, expectedRem: 0 },
  ];
  for (const tc of cases) {
    const ts = new Date(now - tc.minsAgo * 60_000).toISOString();
    const res = assessReadingFreshness(ts, tc.sourceType, now);
    assert.equal(res.status, tc.expectedStatus);
    assert.equal(res.isStale, tc.expectedStale);
    assert.equal(res.remainingMinutes, tc.expectedRem);
  }
});

// Verify 3-hour forecast summary computes consensus hours and building/easing/steady trend.
test('summarizeNext3Hours computes 3-hour consensus and wind trend', () => {
  const now = Date.parse('2026-12-15T16:00:00Z');
  const makeModel = (winds) => ({
    key: 'm',
    points: winds.map((w, i) => ({
      time: new Date(now + i * 3600_000).toISOString(),
      windMph: w,
      gustMph: w + 4,
      dirDeg: 190,
    })),
  });
  const cases = [
    { winds: [10, 12, 15, 16], expectedTrend: 'Building' },
    { winds: [16, 14, 11, 10], expectedTrend: 'Easing' },
    { winds: [13, 13.5, 13.8, 14], expectedTrend: 'Holding steady' },
  ];
  for (const tc of cases) {
    const out = summarizeNext3Hours([makeModel(tc.winds)], now);
    assert.equal(out.hours.length, 3);
    assert.equal(out.trend, tc.expectedTrend);
    assert.equal(out.dominantCardinal, 'S');
  }
});

// Verify webcam freshness flags frames strictly older than 5 minutes as stale.
test('classifyCamFreshness marks images older than 5 minutes as stale', () => {
  const now = Date.parse('2026-12-15T20:00:00Z');
  const cases = [
    { ageSec: 0, expectedStale: false, expectedStatus: 'fresh' },
    { ageSec: 299, expectedStale: false, expectedStatus: 'fresh' },
    { ageSec: 300, expectedStale: false, expectedStatus: 'fresh' },
    { ageSec: 301, expectedStale: true, expectedStatus: 'stale' },
    { ageSec: 720, expectedStale: true, expectedStatus: 'stale' },
  ];
  for (const tc of cases) {
    const out = classifyCamFreshness(now - tc.ageSec * 1000, now);
    assert.equal(out.isStale, tc.expectedStale);
    assert.equal(out.status, tc.expectedStatus);
  }
  assert.equal(classifyCamFreshness(null, now).status, 'pending');
});

// Verify interactive gear matcher links sails, masts, booms, boards, and wings bidirectionally.
test('findMatchingGear returns compatible masts, booms, boards, and sails across quiver', () => {
  assert.equal(QUIVER_MASTS.length, 5);
  assert.equal(QUIVER_BOOMS.length, 6);

  const cases = [
    {
      category: 'sail',
      id: '6.3-goya',
      expectedMast: '430 RDM',
      expectedBoom: 'Skinny 150–200',
      expectedBoard: 'Fanatic Shark 130L',
    },
    {
      category: 'sail',
      id: '8.0-maui',
      expectedMast: '460 SDM',
      expectedBoom: 'Chinook Carbon 160–226',
      expectedBoard: 'JP Xcite Ride 145L',
    },
    {
      category: 'sail',
      id: '12.0-warp-formula',
      expectedMast: '550 SDM',
      expectedBoom: 'Carbon Race 245+',
      expectedBoard: 'Formula Board',
    },
  ];

  for (const tc of cases) {
    const res = findMatchingGear(tc.category, tc.id);
    const mastNames = res.groups[0].items.map((i) => i.name);
    const boomNames = res.groups[1].items.map((i) => i.name);
    const boardNames = res.groups[2].items.map((i) => i.name);
    assert.ok(mastNames.includes(tc.expectedMast));
    assert.ok(boomNames.includes(tc.expectedBoom));
    assert.ok(boardNames.includes(tc.expectedBoard));
  }

  const mastMatch = findMatchingGear('mast', '430-rdm');
  assert.ok(mastMatch.groups[0].items.some((s) => s.name === '6.3 Goya'));

  const boardMatch = findMatchingGear('board', 'xcite-145');
  assert.ok(boardMatch.groups[0].items.some((s) => s.name === '8.0 Maui'));

  const wingMatch = findMatchingGear('wing', 'wing-6m');
  assert.ok(wingMatch.groups[0].items.some((b) => b.name === 'Dragonfly 115L'));
  assert.ok(wingMatch.groups[0].items.some((b) => b.name === 'Fanatic Bee 125L'));
  assert.ok(wingMatch.groups[1].items.some((s) => s.name === '8.0 Maui'));
});

// Verify multi-station history builder aligns Buoy, SSP, and NOAA series within lookback windows.
test('buildHistoricalStationSeries filters and orders station timeseries by lookback window', () => {
  const demo = buildDemoBundle('southerly');
  const now = Date.parse(demo.buoy.fetchedAt);
  for (const hoursBack of [6, 12, 24]) {
    const out = buildHistoricalStationSeries({
      buoy: demo.buoy,
      ssp: demo.ssp,
      wsdotStations: demo.wsdot.weatherStations,
      areaStations: demo.stations.stations,
      hoursBack,
      nowMs: now,
    });
    assert.ok(out.series.length >= 6);
    assert.equal(out.series[0].key, 'kc-buoy');
    assert.equal(out.series[1].key, 'ssp');
    for (const s of out.series) {
      assert.ok(s.points.every((p) => p.ts >= now - hoursBack * 3600_000));
    }
  }
});

// Verify closest-point lookup respects maxGapMs when scrubbing historical station charts.
test('findClosestHistoryPoint returns nearest observation within tolerance or null', () => {
  const base = Date.parse('2026-12-15T20:00:00Z');
  const pts = [
    { ts: base - 3600_000, windMph: 10 },
    { ts: base, windMph: 14 },
  ];
  const cases = [
    { target: base - 10 * 60_000, expectedWind: 14 },
    { target: base - 50 * 60_000, expectedWind: 10 },
    { target: base + 90 * 60_000, expectedWind: null },
  ];
  for (const tc of cases) {
    const found = findClosestHistoryPoint(pts, tc.target, 30 * 60_000);
    assert.equal(found ? found.windMph : null, tc.expectedWind);
  }
});

// Verify King County Buoy DataScrape HTML banner before <table> does not corrupt the Date column.
test('parseMeteorologyTable extracts ISO timestamps from King County DataScrape HTML', () => {
  const html = `KING COUNTY LAKE BUOY PROVISIONAL DATA SUBJECT TO REVISION<table border='1'><tr><th>Date</th><th>Relative Humidity (%)</th><th>Atmosphere Pressure (mb)</th><th>Wind Speed (m/sec)</th><th>Wind Direction (degrees)</th><th>Air Temperature (°C)</th></tr><tr><td>12/15/2026 8:47:00 PM</td><td>65.5</td><td>1024.2</td><td>3.43</td><td>164.1</td><td>7.8</td></tr><tr><td>12/15/2026 9:02:00 PM</td><td>65.1</td><td>1024.3</td><td>3.09</td><td>156.1</td><td>7.65</td></tr></table>`;
  const table = parseDelimitedTable(html);
  const parsed = parseMeteorologyTable(table);
  assert.ok(parsed);
  assert.equal(parsed.history24h.length, 2);
  assert.equal(parsed.latest.rawTime, '12/15/2026 9:02:00 PM');
  assert.equal(parsed.latest.time, '2026-12-16T05:02:00.000Z');
  assert.ok(parsed.latest.windMph > 6 && parsed.latest.windMph < 8);
});

// Verify 30-minute TTL feed cache hydrates fresh snapshots, drops mismatched forecast spots, and rejects >30m stale data.
test('readFreshFeedCache enforces 30-minute TTL and spot matching', () => {
  const savedAt = Date.parse('2026-12-19T19:00:00Z');
  const demo = buildDemoBundle('southerly');
  const raw = buildFeedCachePayload({ data: demo, spot: 'central', savedAtMs: savedAt });

  const cases = [
    { ageMin: 0, spot: 'central', expectHit: true, expectForecast: true },
    { ageMin: 15, spot: 'central', expectHit: true, expectForecast: true },
    { ageMin: 30, spot: 'central', expectHit: true, expectForecast: true },
    { ageMin: 10, spot: 'north', expectHit: true, expectForecast: false },
    { ageMin: 31, spot: 'central', expectHit: false, expectForecast: false },
    { ageMin: 120, spot: 'central', expectHit: false, expectForecast: false },
  ];
  for (const tc of cases) {
    const out = readFreshFeedCache(raw, tc.spot, savedAt + tc.ageMin * 60_000, LIVE_CACHE_TTL_MS);
    assert.equal(Boolean(out), tc.expectHit, `ageMin=${tc.ageMin}`);
    if (tc.expectHit) {
      assert.equal(Boolean(out.data.forecast), tc.expectForecast);
      assert.ok(out.data.ssp?.ok);
    }
  }
  assert.equal(readFreshFeedCache('{invalid json', 'central', savedAt), null);
});

// Verify buildEnvSspConfig builds direct KWASEATT232 PWS and webcam URLs when WU_API_KEY is configured.
test('buildEnvSspConfig creates direct SSP config from WU_API_KEY env secret', () => {
  assert.equal(buildEnvSspConfig(''), null);
  assert.equal(buildEnvSspConfig(null), null);
  const cfg = buildEnvSspConfig('demo_wu_key_123');
  assert.ok(cfg.fromEnv);
  assert.match(cfg.pwsUrl, /stationId=KWASEATT232.*apiKey=demo_wu_key_123/);
  assert.equal(cfg.webcam.proxyUrl, '/api/cam-proxy?id=ssp&e=90lQN9');
  assert.equal(cfg.webcamResolved, true);
});

// Verify windSpeedToColor maps calm->foil->prime->lit->storm speeds to valid smooth RGB/hex values.
test('windSpeedToColor produces smooth continuous RGB/hex colors across the wind scale', () => {
  const cases = [
    { mph: 0, expectHex: '#46698a' },
    { mph: 12, expectHex: '#22cc6c' },
    { mph: 25, expectHex: '#f7941d' },
    { mph: 50, expectHex: '#be226c' },
  ];
  for (const tc of cases) {
    const col = windSpeedToColor(tc.mph);
    assert.equal(col.hex, tc.expectHex, `mph=${tc.mph}`);
  }
  const mid = windSpeedToColor(10);
  assert.match(mid.hex, /^#[0-9a-f]{6}$/);
  assert.ok(mid.g > mid.r);
  assert.equal(windSpeedToColor(null).hex, '#5a7084');
});

// Verify buildConsensusHorizon blends 48h short-range + 10-day global models and groups calendar days cleanly.
test('buildConsensusHorizon aggregates mixed 48h and 10-day models into hourly consensus and daily peaks', () => {
  const demo = buildDemoBundle('southerly');
  const now = Date.parse(demo.forecast.fetchedAt);
  const horizon = buildConsensusHorizon(demo.forecast.models, now, 240);

  assert.ok(horizon.hours.length >= 216 && horizon.hours.length <= 240);
  assert.ok(horizon.days.length >= 10 && horizon.days.length <= 11);
  // First 48h blend all 4 models; hours beyond 48h gracefully fall back to the 2 long-range models (ECMWF + GFS)
  assert.equal(horizon.hours[0].modelCount, 4);
  assert.equal(horizon.hours[72].modelCount, 2);
  assert.ok(horizon.hours.every((h) => /^#[0-9a-f]{6}$/.test(h.colorHex)));
  for (let i = 1; i < horizon.hours.length; i++) {
    assert.ok(horizon.hours[i].ts > horizon.hours[i - 1].ts);
  }
  assert.ok(horizon.days.some((d) => d.isFoilable));
});

// Verify windToUV / uvToWind round-trip meteorological directions without 0/360 wraparound drift.
test('windToUV and uvToWind convert cardinal and diagonal winds cleanly', () => {
  const cases = [
    { spd: 12, deg: 0, expectU: 0, expectV: -12 },    // From N -> flows S (-v)
    { spd: 15, deg: 180, expectU: 0, expectV: 15 },   // From S -> flows N (+v)
    { spd: 10, deg: 270, expectU: 10, expectV: 0 },   // From W -> flows E (+u)
    { spd: 14, deg: 90, expectU: -14, expectV: 0 },   // From E -> flows W (-u)
    { spd: 18, deg: 205 },
    { spd: 9, deg: 355 },
  ];
  for (const tc of cases) {
    const uv = windToUV(tc.spd, tc.deg);
    if (tc.expectU !== undefined) assert.ok(Math.abs(uv.u - tc.expectU) < 1e-6);
    if (tc.expectV !== undefined) assert.ok(Math.abs(uv.v - tc.expectV) < 1e-6);
    const back = uvToWind(uv.u, uv.v);
    assert.equal(back.windMph, tc.spd);
    assert.equal(back.dirDeg, tc.deg);
  }
});

// Verify sampleWindField matches exact station values and interpolates across 0°/360° north boundary cleanly.
test('sampleWindField interpolates vector wind smoothly without 0/360 wraparound bugs', () => {
  const pts = [
    { lat: 47.68, lon: -122.25, windMph: 14, gustMph: 18, dirDeg: 355 },
    { lat: 47.58, lon: -122.25, windMph: 14, gustMph: 18, dirDeg: 5 },
  ];
  const exact = sampleWindField(pts, 47.68, -122.25);
  assert.equal(exact.windMph, 14);
  assert.equal(exact.dirDeg, 355);

  const mid = sampleWindField(pts, 47.63, -122.25);
  assert.ok(mid.windMph >= 13.8 && mid.windMph <= 14.2);
  assert.ok(mid.dirDeg === 0 || mid.dirDeg === 359 || mid.dirDeg === 1, `expected ~0 deg, got ${mid.dirDeg}`);
  assert.equal(sampleWindField([], 47.64, -122.25).windMph, 0);
});

// Verify buildWindMapTimeline produces chronological Past -> Live -> Forecast frames with spatial wind fields.
test('buildWindMapTimeline stitches past observed hours, live snapshot, and forecast hours', () => {
  const demo = buildDemoBundle('southerly');
  const now = Date.parse(demo.buoy.fetchedAt);
  const combined = [
    { key: 'ssp', name: 'Sail Sand Point', sub: 'West Shore', lat: 47.6852, lon: -122.2533, windMph: 13.8, gustMph: 18.4, dirDeg: 192, onLake: true },
    { key: 'kc-buoy', name: 'Lake Washington Buoy', sub: 'King County Buoy', lat: 47.6295, lon: -122.2564, windMph: 13.8, gustMph: 18.4, dirDeg: 192, onLake: true },
    { key: 'wsdot-road', name: 'I-405 Sheltered Roadway', sub: 'WSDOT Roadway Sensor', lat: 47.638, lon: -122.248, windMph: 0, gustMph: 0, dirDeg: 0, onLake: false },
  ];
  const tl = buildWindMapTimeline({
    combinedStations: combined,
    buoy: demo.buoy,
    ssp: demo.ssp,
    wsdot: demo.wsdot,
    stations: demo.stations,
    forecast: demo.forecast,
    windField: demo.windField,
    modelKey: 'consensus',
    pastHours: 6,
    forecastHours: 24,
    nowMs: now,
  });

  assert.equal(tl.liveIndex, 6);
  assert.equal(tl.frames[0].kind, 'past');
  assert.equal(tl.frames[tl.liveIndex].kind, 'live');
  assert.ok(tl.frames[tl.liveIndex].summaryWindMph > 12, 'sheltered roadway sensor should not dampen lake vector field');
  assert.equal(tl.frames[tl.liveIndex + 1].kind, 'forecast');
  assert.ok(tl.frames.length >= 25);
  for (let i = 1; i < tl.frames.length; i++) {
    assert.ok(tl.frames[i].ts >= tl.frames[i - 1].ts);
  }
  assert.ok(tl.frames[tl.liveIndex + 2].stations.length >= 6);
});

// Verify Open-Meteo multi-coordinate wind-field normalizer handles batched coordinate arrays cleanly.
test('normalizeWindFieldResponse parses batched Open-Meteo multi-point array', () => {
  const raw = [
    { hourly: { time: ['2026-12-20T10:00', '2026-12-20T11:00'], wind_speed_10m: [11.2, 13.4], wind_gusts_10m: [15.1, 18.2], wind_direction_10m: [190, 195] } },
    { hourly: { time: ['2026-12-20T10:00', '2026-12-20T11:00'], wind_speed_10m: [8.4, 9.6], wind_gusts_10m: [11.0, 13.5], wind_direction_10m: [185, 188] } },
  ];
  const out = normalizeWindFieldResponse(raw);
  assert.ok(out);
  assert.equal(out.times.length, 2);
  assert.equal(out.nodes.length, 2);
  assert.equal(out.nodes[0].wind[1], 13.4);
  assert.equal(out.nodes[1].dir[0], 185);
});

// Verify WSDOT ArcGIS Layer 1 normalizer uses WeatherStationDescription, drops CWOP/airports, and avoids false bridge IDs.
test('normalizeWsdotWeatherFeature filters residential CWOP stations and false bridge OBJECTIDs', () => {
  const cases = [
    {
      feat: { attributes: { OBJECTID: 5690, WeatherStationDescription: 'CW9583 Renton', WindSpeed: '1', CardinalCompassDirection: 'NE ' }, geometry: { x: -122.12, y: 47.47 } },
      expectNull: true,
    },
    {
      feat: { attributes: { OBJECTID: 1878, WeatherStationDescription: 'Renton Municipal Airport', WindSpeed: '17', CardinalCompassDirection: 'N/A' }, geometry: { x: -122.21, y: 47.49 } },
      expectNull: true,
    },
    {
      feat: { attributes: { OBJECTID: 1909, WeatherStationDescription: 'S 144th St on SB I-5 at mp 155.32', WindSpeed: '4', CardinalCompassDirection: 'N  ', TemperatureFarhenheit: '38' }, geometry: { x: -122.27, y: 47.47 } },
      expectNull: false,
      expectBridge: false,
    },
    {
      feat: { attributes: { OBJECTID: 2001, WeatherStationDescription: 'SR 520 Evergreen Point Floating Bridge', WindSpeed: '15', CardinalCompassDirection: 'SSW', TemperatureFarhenheit: '44' }, geometry: { x: -122.25, y: 47.64 } },
      expectNull: false,
      expectBridge: true,
    },
  ];
  for (const tc of cases) {
    const out = normalizeWsdotWeatherFeature(tc.feat);
    if (tc.expectNull) {
      assert.equal(out, null, tc.feat.attributes.WeatherStationDescription);
    } else {
      assert.ok(out);
      assert.equal(out.name, tc.feat.attributes.WeatherStationDescription);
      assert.equal(out.isBridge, tc.expectBridge);
    }
  }
});

// Verify classifyDaylightHours splits day vs. night spans accurately from daily sunrise/sunset metadata.
test('classifyDaylightHours classifies winter/summer sunrise-sunset spans and handles fallback', () => {
  const times = Array.from({ length: 24 }, (_, h) => `2026-12-20T${String(h).padStart(2, '0')}:00`);
  const daily = [{ date: '2026-12-20', sunrise: '2026-12-20T07:54', sunset: '2026-12-20T16:19' }];
  const winter = classifyDaylightHours(times, daily);
  assert.equal(winter.hours[5].isDay, false);
  assert.equal(winter.hours[8].isDay, true);
  assert.equal(winter.hours[15].isDay, true);
  assert.equal(winter.hours[17].isDay, false);
  assert.equal(winter.spans.length, 3);
  assert.equal(winter.spans[0].isDay, false);
  assert.equal(winter.spans[1].isDay, true);
  assert.equal(winter.spans[2].isDay, false);
  assert.ok(winter.spans[0].endFrac > 0.3 && winter.spans[0].endFrac < 0.37);

  // Fallback without daily metadata still yields valid day/night spans covering [0..1]
  const fb = classifyDaylightHours(times, []);
  assert.equal(fb.spans[0].startFrac, 0);
  assert.equal(fb.spans[fb.spans.length - 1].endFrac, 1);
  assert.equal(fb.hours[12].isDay, true);
  assert.equal(fb.hours[2].isDay, false);
});
