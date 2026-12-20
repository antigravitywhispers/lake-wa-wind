import { jsonResponse, fetchWithTimeout } from './_lib.js';

/**
 * 6-point spatial grid spanning Puget Sound, Lake Washington (N/C/S), North Shoreline, and Eastside.
 * Fetched in a SINGLE batched Open-Meteo HTTP call (past 6h + next 48h) so the wind vector simulation
 * renders genuine spatial wind gradients across the region with minimal latency (~150 ms edge cached).
 */
export const WIND_FIELD_POINTS = [
  { id: 'north-sound', name: 'Shoreline / Edmonds', lat: 47.745, lon: -122.345 },
  { id: 'north-lake', name: 'Magnuson / Sand Pt', lat: 47.685, lon: -122.253 },
  { id: 'central-lake', name: 'SR-520 / Mid-Lake', lat: 47.640, lon: -122.246 },
  { id: 'south-lake', name: 'Renton / South Lake', lat: 47.515, lon: -122.215 },
  { id: 'eastside', name: 'Bellevue / Kirkland', lat: 47.620, lon: -122.175 },
  { id: 'puget-sound', name: 'Elliott Bay / Sound', lat: 47.605, lon: -122.368 },
];

export function normalizeWindFieldResponse(rawJson, metaPoints = WIND_FIELD_POINTS) {
  const list = Array.isArray(rawJson) ? rawJson : rawJson ? [rawJson] : [];
  if (!list.length) return null;

  const firstHourly = list[0]?.hourly || {};
  const times = Array.isArray(firstHourly.time) ? firstHourly.time : [];
  if (!times.length) return null;

  const nodes = metaPoints.slice(0, list.length).map((meta, idx) => {
    const h = list[idx]?.hourly || {};
    const wind = (h.wind_speed_10m || []).map((v) => (v == null ? null : Math.round(Number(v) * 10) / 10));
    const gust = (h.wind_gusts_10m || []).map((v) => (v == null ? null : Math.round(Number(v) * 10) / 10));
    const dir = (h.wind_direction_10m || []).map((v) => (v == null ? null : Math.round(Number(v))));
    return {
      id: meta.id,
      name: meta.name,
      lat: meta.lat,
      lon: meta.lon,
      wind,
      gust,
      dir,
    };
  });

  return { times, nodes };
}

export async function onRequestGet() {
  const params = new URLSearchParams({
    latitude: WIND_FIELD_POINTS.map((p) => p.lat).join(','),
    longitude: WIND_FIELD_POINTS.map((p) => p.lon).join(','),
    hourly: 'wind_speed_10m,wind_gusts_10m,wind_direction_10m',
    wind_speed_unit: 'mph',
    timezone: 'America/Los_Angeles',
    past_hours: '6',
    forecast_hours: '48',
    models: 'best_match',
  });

  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  try {
    const res = await fetchWithTimeout(url, {}, 8500);
    if (!res.ok) {
      throw new Error(`Open-Meteo wind-field HTTP ${res.status}`);
    }
    const raw = await res.json();
    const field = normalizeWindFieldResponse(raw, WIND_FIELD_POINTS);
    if (!field) {
      throw new Error('Empty wind-field payload');
    }
    return jsonResponse(
      {
        ok: true,
        times: field.times,
        nodes: field.nodes,
        attribution: 'Wind field by Open-Meteo.com (CC BY 4.0)',
        fetchedAt: new Date().toISOString(),
      },
      { status: 200, maxAge: 600 }
    );
  } catch (err) {
    return jsonResponse(
      {
        ok: false,
        error: String(err?.message || err),
        fetchedAt: new Date().toISOString(),
      },
      { status: 502, maxAge: 60 }
    );
  }
}
