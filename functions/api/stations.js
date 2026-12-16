import {
  jsonResponse,
  fetchWithTimeout,
  degToCardinal,
  toNumber,
  msToMph,
  kmhToMph,
  ktToMph,
  cToF,
} from './_lib.js';

const NWS_STATIONS = [
  { id: 'KPAE', name: 'Paine Field (Everett)', area: 'North Gradient', lat: 47.9063, lon: -122.2815 },
  { id: 'KRNT', name: 'Renton Municipal (South Lake WA)', area: 'South Lake WA', lat: 47.4931, lon: -122.2157 },
  { id: 'KBFI', name: 'Boeing Field (Seattle)', area: 'SW Seattle', lat: 47.5300, lon: -122.3019 },
  { id: 'KSEA', name: 'Sea-Tac Airport', area: 'South Gradient', lat: 47.4489, lon: -122.3094 },
];

function convertNwsSpeedToMph(obj) {
  if (!obj || obj.value === null || obj.value === undefined) return null;
  const val = Number(obj.value);
  if (!Number.isFinite(val)) return null;
  const unit = String(obj.unitCode || '').toLowerCase();
  if (unit.includes('km_h')) return kmhToMph(val);
  if (unit.includes('m_s')) return msToMph(val);
  if (unit.includes('kt') || unit.includes('kn')) return ktToMph(val);
  if (unit.includes('mi_h') || unit.includes('mph')) return Math.round(val * 10) / 10;
  // Default NWS API v1 windSpeed is km/h
  return kmhToMph(val);
}

function convertNwsTempToF(obj) {
  if (!obj || obj.value === null || obj.value === undefined) return null;
  const val = Number(obj.value);
  if (!Number.isFinite(val)) return null;
  const unit = String(obj.unitCode || '').toLowerCase();
  if (unit.includes('degf')) return Math.round(val * 10) / 10;
  return cToF(val);
}

async function fetchNwsStation(meta) {
  const histUrl = `https://api.weather.gov/stations/${meta.id}/observations?limit=24`;
  let features = [];
  try {
    const res = await fetchWithTimeout(
      histUrl,
      { headers: { Accept: 'application/geo+json' } },
      8000
    );
    if (res.ok) {
      const data = await res.json();
      features = Array.isArray(data.features) ? data.features : [];
    }
  } catch {
    // Fall through to /observations/latest
  }

  if (features.length === 0) {
    const latestUrl = `https://api.weather.gov/stations/${meta.id}/observations/latest`;
    const res = await fetchWithTimeout(
      latestUrl,
      { headers: { Accept: 'application/geo+json' } },
      7500
    );
    if (!res.ok) throw new Error(`${meta.id} HTTP ${res.status}`);
    const data = await res.json();
    if (data?.properties) features = [{ properties: data.properties }];
  }

  const parsed = features
    .map((f) => {
      const p = f?.properties || {};
      const windMph = convertNwsSpeedToMph(p.windSpeed);
      const gustMph = convertNwsSpeedToMph(p.windGust);
      const dirDeg = toNumber(p.windDirection?.value);
      const airTempF = convertNwsTempToF(p.temperature);
      const pressureHpa =
        p.barometricPressure?.value != null
          ? Math.round((Number(p.barometricPressure.value) / 100) * 10) / 10
          : null;
      return {
        time: p.timestamp || null,
        windMph,
        gustMph,
        dirDeg,
        dirCardinal: degToCardinal(dirDeg),
        airTempF,
        pressureHpa,
        textDescription: p.textDescription || null,
      };
    })
    .filter((pt) => pt.time && (pt.windMph !== null || pt.airTempF !== null));

  const latest =
    parsed.find((pt) => pt.windMph !== null) ||
    parsed[0] || {
      time: null,
      windMph: null,
      gustMph: null,
      dirDeg: null,
      dirCardinal: null,
      airTempF: null,
      pressureHpa: null,
      textDescription: null,
    };

  const cutoffMs = Date.now() - 24 * 3600_000;
  const history = parsed
    .filter((pt) => {
      const ts = Date.parse(pt.time);
      return !Number.isNaN(ts) && ts >= cutoffMs;
    })
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time))
    .map((pt) => ({
      time: pt.time,
      windMph: pt.windMph,
      gustMph: pt.gustMph,
      dirDeg: pt.dirDeg,
      dirCardinal: pt.dirCardinal,
      airTempF: pt.airTempF,
    }));

  return {
    id: meta.id,
    name: meta.name,
    area: meta.area,
    source: 'NOAA / NWS',
    lat: meta.lat,
    lon: meta.lon,
    windMph: latest.windMph,
    gustMph: latest.gustMph,
    dirDeg: latest.dirDeg,
    dirCardinal: latest.dirCardinal,
    airTempF: latest.airTempF,
    pressureHpa: latest.pressureHpa,
    textDescription: latest.textDescription,
    timestamp: latest.time,
    history,
    sourceUrl: `https://www.weather.gov/wrh/timeseries?site=${meta.id}`,
  };
}

function noaaGmtToIso(raw) {
  if (!raw) return null;
  const m = String(raw).trim().match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})(?::(\d{2}))?$/);
  if (!m) return raw;
  return `${m[1]}T${m[2]}:${m[3] || '00'}Z`;
}

async function fetchNoaaSeattleWaterfront() {
  const windUrl =
    'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?range=12&station=9447130&product=wind&units=english&time_zone=gmt&format=json';
  const tempUrl =
    'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?range=12&station=9447130&product=air_temperature&units=english&time_zone=gmt&format=json';

  const [windRes, tempRes] = await Promise.allSettled([
    fetchWithTimeout(windUrl, {}, 7500),
    fetchWithTimeout(tempUrl, {}, 6500),
  ]);

  if (windRes.status !== 'fulfilled' || !windRes.value.ok) {
    throw new Error(
      `NOAA 9447130 HTTP ${windRes.status === 'fulfilled' ? windRes.value.status : windRes.reason?.message || 'error'}`
    );
  }
  const windData = await windRes.value.json();
  const rows = Array.isArray(windData.data) ? windData.data : [];
  if (!rows.length) throw new Error('No NOAA 9447130 wind rows');

  const tempByTime = new Map();
  if (tempRes.status === 'fulfilled' && tempRes.value.ok) {
    try {
      const tData = await tempRes.value.json();
      for (const r of tData.data || []) {
        const val = toNumber(r.v);
        if (r.t && val !== null) tempByTime.set(r.t, Math.round(val * 10) / 10);
      }
    } catch {
      // Ignore optional air temperature failure
    }
  }

  // Downsample 6-min CO-OPS rows to ~12-min cadence (keeping newest row) for compact payloads
  const history = [];
  for (let i = 0; i < rows.length; i++) {
    if (rows.length > 65 && i % 2 !== 0 && i !== rows.length - 1) continue;
    const r = rows[i];
    const windMph = ktToMph(toNumber(r.s));
    const gustMph = ktToMph(toNumber(r.g));
    const dirDeg = toNumber(r.d);
    const airTempF = tempByTime.has(r.t) ? tempByTime.get(r.t) : null;
    if (windMph === null && airTempF === null) continue;
    history.push({
      time: noaaGmtToIso(r.t),
      windMph,
      gustMph,
      dirDeg,
      dirCardinal: r.dr || degToCardinal(dirDeg),
      airTempF,
    });
  }

  const latestRow = rows[rows.length - 1];
  const latestWindMph = ktToMph(toNumber(latestRow.s));
  const latestGustMph = ktToMph(toNumber(latestRow.g));
  const latestDirDeg = toNumber(latestRow.d);
  const latestAirTemp =
    tempByTime.get(latestRow.t) ??
    (tempByTime.size ? [...tempByTime.values()][tempByTime.size - 1] : null);

  return {
    id: 'NOAA-9447130',
    name: 'Seattle Waterfront (Elliott Bay)',
    area: 'Puget Sound Ref',
    source: 'NOAA CO-OPS',
    lat: 47.6026,
    lon: -122.3393,
    windMph: latestWindMph,
    gustMph: latestGustMph,
    dirDeg: latestDirDeg,
    dirCardinal: latestRow.dr || degToCardinal(latestDirDeg),
    airTempF: latestAirTemp,
    pressureHpa: null,
    textDescription: null,
    timestamp: noaaGmtToIso(latestRow.t),
    history,
    sourceUrl: 'https://tidesandcurrents.noaa.gov/stationhome.html?id=9447130',
  };
}

export async function onRequestGet() {
  const tasks = [
    ...NWS_STATIONS.map((s) => fetchNwsStation(s)),
    fetchNoaaSeattleWaterfront(),
  ];

  const results = await Promise.allSettled(tasks);
  const stations = [];
  const errors = [];

  for (const r of results) {
    if (r.status === 'fulfilled') stations.push(r.value);
    else errors.push(String(r.reason?.message || r.reason));
  }

  stations.sort((a, b) => (b.lat || 0) - (a.lat || 0));

  return jsonResponse(
    {
      ok: stations.length > 0,
      stations,
      errors,
      fetchedAt: new Date().toISOString(),
    },
    { status: stations.length > 0 ? 200 : 502, maxAge: 180 }
  );
}
