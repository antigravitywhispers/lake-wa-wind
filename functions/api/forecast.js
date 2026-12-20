import { jsonResponse, fetchWithTimeout } from './_lib.js';

const SPOTS = {
  north: {
    id: 'north',
    label: 'North Lake (Magnuson / Sail Sand Point)',
    lat: 47.684,
    lon: -122.248,
  },
  central: {
    id: 'central',
    label: 'Central Lake (SR-520 / Kirkland / Buoy)',
    lat: 47.646,
    lon: -122.246,
  },
  south: {
    id: 'south',
    label: 'South Lake (I-90 / Newcastle / Renton)',
    lat: 47.558,
    lon: -122.226,
  },
};

const MODELS = [
  { id: 'gfs_hrrr', key: 'hrrr', name: 'HRRR 3km', shortName: 'HRRR', provider: 'NOAA', resolution: '3 km', horizonHours: 48, forecastDays: 3, fallbackId: 'gfs_seamless' },
  { id: 'ecmwf_ifs', key: 'ecmwf', name: 'ECMWF 9km', shortName: 'ECMWF', provider: 'ECMWF', resolution: '9 km', horizonHours: 240, forecastDays: 10, includeDaily: true, fallbackId: 'ecmwf_ifs025' },
  { id: 'gfs_global', key: 'gfs', name: 'GFS Global', shortName: 'GFS', provider: 'NOAA', resolution: '13–25 km', horizonHours: 240, forecastDays: 10, includeDaily: true, fallbackId: 'gfs_seamless' },
  { id: 'gem_hrdps_continental', key: 'hrdps', name: 'HRDPS 2.5km', shortName: 'HRDPS', provider: 'CMC Canada', resolution: '2.5 km', horizonHours: 48, forecastDays: 3, fallbackId: 'gem_seamless' },
];

async function fetchSingleModel(spot, model) {
  const buildUrl = (modelId) => {
    const params = new URLSearchParams({
      latitude: String(spot.lat),
      longitude: String(spot.lon),
      hourly: 'wind_speed_10m,wind_gusts_10m,wind_direction_10m,temperature_2m,precipitation,cloud_cover',
      wind_speed_unit: 'mph',
      temperature_unit: 'fahrenheit',
      precipitation_unit: 'inch',
      timezone: 'America/Los_Angeles',
      forecast_days: String(model.forecastDays || 5),
      models: modelId,
    });
    if (model.includeDaily) {
      params.set('daily', 'sunrise,sunset');
    }
    return `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  };

  let res = await fetchWithTimeout(buildUrl(model.id), {}, 8500);
  let activeModelId = model.id;
  if (!res.ok && model.fallbackId) {
    res = await fetchWithTimeout(buildUrl(model.fallbackId), {}, 8500);
    activeModelId = model.fallbackId;
  }
  if (!res.ok) {
    throw new Error(`${model.name} HTTP ${res.status}`);
  }
  const data = await res.json();
  const h = data.hourly || {};
  const times = h.time || [];
  const points = [];
  for (let i = 0; i < times.length; i++) {
    const windMph = h.wind_speed_10m?.[i] ?? null;
    const gustMph = h.wind_gusts_10m?.[i] ?? null;
    const dirDeg = h.wind_direction_10m?.[i] ?? null;
    const tempF = h.temperature_2m?.[i] ?? null;
    // Skip trailing empty rows beyond a short-range model's actual horizon (e.g. HRRR/HRDPS after ~48h)
    if (windMph === null && gustMph === null && dirDeg === null && tempF === null) continue;
    points.push({
      time: times[i],
      windMph,
      gustMph,
      dirDeg,
      tempF,
      precipIn: h.precipitation?.[i] ?? null,
      cloudPct: h.cloud_cover?.[i] ?? null,
    });
  }

  let daily = null;
  if (data.daily && Array.isArray(data.daily.time)) {
    daily = data.daily.time.map((date, i) => ({
      date,
      sunrise: data.daily.sunrise?.[i] ?? null,
      sunset: data.daily.sunset?.[i] ?? null,
    }));
  }

  return {
    key: model.key,
    modelId: activeModelId,
    name: model.name,
    shortName: model.shortName,
    provider: model.provider,
    resolution: model.resolution,
    horizonHours: model.horizonHours,
    points,
    daily,
  };
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const spotKey = url.searchParams.get('spot') || 'central';
  const spot = SPOTS[spotKey] || SPOTS.central;

  const results = await Promise.allSettled(
    MODELS.map((m) => fetchSingleModel(spot, m))
  );

  const models = [];
  const errors = [];
  let daily = [];
  for (const r of results) {
    if (r.status === 'fulfilled') {
      const { daily: modelDaily, ...modelOut } = r.value;
      if (!daily.length && Array.isArray(modelDaily) && modelDaily.length) {
        daily = modelDaily;
      }
      models.push(modelOut);
    } else {
      errors.push(String(r.reason?.message || r.reason));
    }
  }

  return jsonResponse(
    {
      ok: models.length > 0,
      spot,
      models,
      daily,
      errors,
      attribution: 'Weather forecasts by Open-Meteo.com (CC BY 4.0)',
      fetchedAt: new Date().toISOString(),
    },
    { status: models.length > 0 ? 200 : 502, maxAge: 600 }
  );
}
