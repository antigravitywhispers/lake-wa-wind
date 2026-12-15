import {
  jsonResponse,
  fetchWithTimeout,
  cardinalToDeg,
  toNumber,
} from './_lib.js';

const WSDOT_FEATURE_BASE =
  'https://data.wsdot.wa.gov/arcgis/rest/services/TravelInformation/TravelInfoCamerasWeather/FeatureServer';
const WSDOT_MAP_BASE =
  'https://data.wsdot.wa.gov/arcgis/rest/services/TravelInformation/TravelInfoCamerasWeather/MapServer';

const TARGET_CAMERA_IDS = [1192, 1489, 1090, 9584, 9990];

const KNOWN_CAMERA_FALLBACKS = {
  1192: {
    id: 1192,
    title: 'SR 520 at MP 2.4: West Bridge',
    imageUrl: 'https://images.wsdot.wa.gov/nw/520vc00241.jpg',
    compassDirection: 'E',
  },
  1489: {
    id: 1489,
    title: 'WSDOT Lake Washington Camera #1489',
    imageUrl: null,
    compassDirection: null,
  },
  1090: {
    id: 1090,
    title: 'WSDOT Lake Washington Camera #1090',
    imageUrl: null,
    compassDirection: null,
  },
  9584: {
    id: 9584,
    title: 'WSDOT Lake Washington Camera #9584',
    imageUrl: null,
    compassDirection: null,
  },
  9990: {
    id: 9990,
    title: 'WSDOT Lake Washington Camera #9990',
    imageUrl: null,
    compassDirection: null,
  },
};

function normalizeCameraFeature(feat) {
  const a = feat.attributes || {};
  const id = Number(a.OBJECTID ?? a.CameraID ?? a.ID ?? a.CameraId);
  if (!Number.isFinite(id)) return null;
  let imageUrl = a.ImageURL || a.ImageUrl || a.IMAGEURL || null;
  if (imageUrl && imageUrl.startsWith('http://')) {
    imageUrl = imageUrl.replace(/^http:\/\//i, 'https://');
  }
  return {
    id,
    title: a.CameraTitle || a.Title || a.Description || `WSDOT Camera #${id}`,
    imageUrl,
    compassDirection: a.CompassDirection || a.Direction || null,
    owner: a.CameraOwnerName || a.Owner || 'WSDOT',
    lat: feat.geometry?.y ?? null,
    lon: feat.geometry?.x ?? null,
    mapUrl: `https://wsdot.com/Travel/Real-time/Map/?featuretype=camera&featureid=${id}`,
  };
}

async function queryArcgis(url) {
  const res = await fetchWithTimeout(url, {}, 8500);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (data.error) {
    throw new Error(`ArcGIS ${data.error.code || ''}: ${data.error.message || 'query error'}`);
  }
  return data.features || [];
}

async function fetchWsdotCameras() {
  const attempts = [
    // 1. Native ArcGIS objectIds query with outFields=* (avoids invalid field name errors)
    `${WSDOT_FEATURE_BASE}/0/query?${new URLSearchParams({
      objectIds: TARGET_CAMERA_IDS.join(','),
      outFields: '*',
      outSR: '4326',
      f: 'json',
    })}`,
    // 2. MapServer equivalent with objectIds
    `${WSDOT_MAP_BASE}/0/query?${new URLSearchParams({
      objectIds: TARGET_CAMERA_IDS.join(','),
      outFields: '*',
      outSR: '4326',
      f: 'json',
    })}`,
    // 3. Spatial bounding box around Lake Washington (catches cameras even if CameraID != OBJECTID)
    `${WSDOT_FEATURE_BASE}/0/query?${new URLSearchParams({
      where: '1=1',
      geometry: '-122.38,47.46,-122.12,47.78',
      geometryType: 'esriGeometryEnvelope',
      inSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
      outFields: '*',
      outSR: '4326',
      f: 'json',
    })}`,
  ];

  const byId = new Map();
  const attemptErrors = [];

  for (const url of attempts) {
    try {
      const features = await queryArcgis(url);
      for (const feat of features) {
        const norm = normalizeCameraFeature(feat);
        if (norm && TARGET_CAMERA_IDS.includes(norm.id)) {
          byId.set(norm.id, norm);
        }
      }
      if (byId.size >= TARGET_CAMERA_IDS.length) break;
    } catch (err) {
      attemptErrors.push(String(err?.message || err));
    }
  }

  const cameras = TARGET_CAMERA_IDS.map((id) => {
    if (byId.has(id)) return byId.get(id);
    const fb = KNOWN_CAMERA_FALLBACKS[id];
    return {
      ...fb,
      owner: 'WSDOT',
      lat: null,
      lon: null,
      mapUrl: `https://wsdot.com/Travel/Real-time/Map/?featuretype=camera&featureid=${id}`,
    };
  });

  return { cameras, matchedCount: byId.size, attemptErrors };
}

async function fetchWsdotWeatherStations() {
  const params = new URLSearchParams({
    where: '1=1',
    geometry: '-122.42,47.45,-122.10,47.80',
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: '*',
    outSR: '4326',
    f: 'json',
  });
  const url = `${WSDOT_FEATURE_BASE}/1/query?${params.toString()}`;
  const features = await queryArcgis(url);

  const stations = [];
  for (const feat of features) {
    const a = feat.attributes || {};
    const windMph = toNumber(a.WindSpeed);
    const gustMph = toNumber(a.WindGustSpeed ?? a.WindGust ?? a.MaxWindSpeed ?? a.PeakWindSpeed);
    const dirCardinal = a.CardinalCompassDirection
      ? String(a.CardinalCompassDirection).trim().toUpperCase()
      : null;
    const tempF = toNumber(a.TemperatureFarhenheit ?? a.TemperatureFahrenheit);
    const name = a.StationName || a.WeatherStationName || a.Title || `WSDOT Station #${a.OBJECTID}`;

    if (windMph === null && tempF === null) continue;

    stations.push({
      id: `WSDOT-${a.OBJECTID ?? a.StationCode ?? stations.length}`,
      name,
      source: 'WSDOT',
      windMph,
      gustMph,
      dirCardinal,
      dirDeg: cardinalToDeg(dirCardinal),
      airTempF: tempF,
      timestamp: a.WeatherReportDateTime ? new Date(a.WeatherReportDateTime).toISOString() : null,
      lat: feat.geometry?.y ?? null,
      lon: feat.geometry?.x ?? null,
      isBridge: /520|90|bridge|floating|evergreen|mercer/i.test(name),
    });
  }

  stations.sort((a, b) => (b.lat || 0) - (a.lat || 0));
  return stations;
}

export async function onRequestGet() {
  const [camsResult, wxResult] = await Promise.allSettled([
    fetchWsdotCameras(),
    fetchWsdotWeatherStations(),
  ]);

  const cameras =
    camsResult.status === 'fulfilled'
      ? camsResult.value.cameras
      : TARGET_CAMERA_IDS.map((id) => ({
          ...KNOWN_CAMERA_FALLBACKS[id],
          owner: 'WSDOT',
          lat: null,
          lon: null,
          mapUrl: `https://wsdot.com/Travel/Real-time/Map/?featuretype=camera&featureid=${id}`,
        }));

  const weatherStations = wxResult.status === 'fulfilled' ? wxResult.value : [];
  const ok =
    (camsResult.status === 'fulfilled' && camsResult.value.matchedCount > 0) ||
    wxResult.status === 'fulfilled';

  return jsonResponse(
    {
      ok,
      cameras,
      matchedCameras: camsResult.status === 'fulfilled' ? camsResult.value.matchedCount : 0,
      weatherStations,
      attribution: 'Camera images & bridge sensors courtesy of WSDOT',
      errors: [
        ...(camsResult.status === 'fulfilled' ? camsResult.value.attemptErrors : [String(camsResult.reason?.message || camsResult.reason)]),
        wxResult.status === 'rejected' ? String(wxResult.reason?.message || wxResult.reason) : null,
      ].filter(Boolean),
      fetchedAt: new Date().toISOString(),
    },
    { status: ok ? 200 : 502, maxAge: 180 }
  );
}
