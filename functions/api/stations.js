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
  const url = `https://api.weather.gov/stations/${meta.id}/observations/latest`;
  const res = await fetchWithTimeout(
    url,
    { headers: { Accept: 'application/geo+json' } },
    7500
  );
  if (!res.ok) throw new Error(`${meta.id} HTTP ${res.status}`);
  const data = await res.json();
  const p = data.properties || {};

  const windMph = convertNwsSpeedToMph(p.windSpeed);
  const gustMph = convertNwsSpeedToMph(p.windGust);
  const dirDeg = toNumber(p.windDirection?.value);
  const airTempF = convertNwsTempToF(p.temperature);
  const pressureHpa =
    p.barometricPressure?.value != null
      ? Math.round((Number(p.barometricPressure.value) / 100) * 10) / 10
      : null;

  return {
    id: meta.id,
    name: meta.name,
    area: meta.area,
    source: 'NOAA / NWS',
    lat: meta.lat,
    lon: meta.lon,
    windMph,
    gustMph,
    dirDeg,
    dirCardinal: degToCardinal(dirDeg),
    airTempF,
    pressureHpa,
    textDescription: p.textDescription || null,
    timestamp: p.timestamp || null,
    sourceUrl: `https://www.weather.gov/wrh/timeseries?site=${meta.id}`,
  };
}

async function fetchNoaaSeattleWaterfront() {
  const url =
    'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?date=latest&station=9447130&product=wind&units=english&time_zone=lst_ldt&format=json';
  const res = await fetchWithTimeout(url, {}, 7000);
  if (!res.ok) throw new Error(`NOAA 9447130 HTTP ${res.status}`);
  const data = await res.json();
  const row = data.data?.[0];
  if (!row) throw new Error('No NOAA 9447130 wind rows');

  // NOAA CO-OPS units=english returns wind speed in knots
  const windMph = ktToMph(toNumber(row.s));
  const gustMph = ktToMph(toNumber(row.g));
  const dirDeg = toNumber(row.d);

  return {
    id: 'NOAA-9447130',
    name: 'Seattle Waterfront (Elliott Bay)',
    area: 'Puget Sound Ref',
    source: 'NOAA CO-OPS',
    lat: 47.6026,
    lon: -122.3393,
    windMph,
    gustMph,
    dirDeg,
    dirCardinal: row.dr || degToCardinal(dirDeg),
    airTempF: null,
    pressureHpa: null,
    textDescription: null,
    timestamp: row.t ? row.t : null,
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
