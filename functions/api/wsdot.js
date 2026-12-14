import {
  jsonResponse,
  fetchWithTimeout,
  cardinalToDeg,
  toNumber,
} from './_lib.js';

const WSDOT_FEATURE_BASE =
  'https://data.wsdot.wa.gov/arcgis/rest/services/TravelInformation/TravelInfoCamerasWeather/FeatureServer';

const TARGET_CAMERA_IDS = [1192, 1489, 1090, 9584, 9990];

// Fallback metadata in case WSDOT ArcGIS catalog is temporarily slow;
// live queries always overwrite with the authoritative WSDOT ImageURL & title.
const KNOWN_CAMERA_FALLBACKS = {
  1192: {
    id: 1192,
    title: 'SR 520 at MP 2.4: West Bridge',
    imageUrl: 'https://images.wsdot.wa.gov/nw/520vc00241.jpg',
    compassDirection: 'E',
    region: 'SR 520 Bridge',
  },
  1489: {
    id: 1489,
    title: 'WSDOT Lake Washington Camera #1489',
    imageUrl: null,
    compassDirection: null,
    region: 'Lake Washington',
  },
  1090: {
    id: 1090,
    title: 'WSDOT Lake Washington Camera #1090',
    imageUrl: null,
    compassDirection: null,
    region: 'Lake Washington',
  },
  9584: {
    id: 9584,
    title: 'WSDOT Lake Washington Camera #9584',
    imageUrl: null,
    compassDirection: null,
    region: 'Lake Washington',
  },
  9990: {
    id: 9990,
    title: 'WSDOT Lake Washington Camera #9990',
    imageUrl: null,
    compassDirection: null,
    region: 'Lake Washington',
  },
};

async function fetchWsdotCameras() {
  const params = new URLSearchParams({
    where: `OBJECTID IN (${TARGET_CAMERA_IDS.join(',')})`,
    outFields: 'OBJECTID,CameraTitle,ImageURL,CompassDirection,CameraOwnerName',
    outSR: '4326',
    f: 'json',
  });
  const url = `${WSDOT_FEATURE_BASE}/0/query?${params.toString()}`;
  const res = await fetchWithTimeout(url, {}, 8000);
  if (!res.ok) throw new Error(`WSDOT Cameras HTTP ${res.status}`);
  const data = await res.json();
  const byId = new Map();
  for (const feat of data.features || []) {
    const a = feat.attributes || {};
    const id = Number(a.OBJECTID);
    byId.set(id, {
      id,
      title: a.CameraTitle || `WSDOT Camera #${id}`,
      imageUrl: a.ImageURL || null,
      compassDirection: a.CompassDirection || null,
      owner: a.CameraOwnerName || 'WSDOT',
      lat: feat.geometry?.y ?? null,
      lon: feat.geometry?.x ?? null,
      mapUrl: `https://wsdot.com/Travel/Real-time/Map/?featuretype=camera&featureid=${id}`,
    });
  }

  return TARGET_CAMERA_IDS.map((id) => {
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
}

async function fetchWsdotWeatherStations() {
  // Bounding box around Lake Washington (SR 520, I-90, I-405, Bellevue, Kirkland, Seattle, Renton)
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
  const res = await fetchWithTimeout(url, {}, 8000);
  if (!res.ok) throw new Error(`WSDOT Weather HTTP ${res.status}`);
  const data = await res.json();

  const stations = [];
  for (const feat of data.features || []) {
    const a = feat.attributes || {};
    const windMph = toNumber(a.WindSpeed);
    const gustMph = toNumber(a.WindGustSpeed || a.WindGust);
    const dirCardinal = a.CardinalCompassDirection
      ? String(a.CardinalCompassDirection).trim().toUpperCase()
      : null;
    const tempF = toNumber(a.TemperatureFarhenheit ?? a.TemperatureFahrenheit);
    const name = a.StationName || a.WeatherStationName || a.Title || `WSDOT Station #${a.OBJECTID}`;

    // Skip completely empty stations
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

  // Sort north-to-south, prioritizing bridge stations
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
      ? camsResult.value
      : TARGET_CAMERA_IDS.map((id) => ({
          ...KNOWN_CAMERA_FALLBACKS[id],
          owner: 'WSDOT',
          lat: null,
          lon: null,
          mapUrl: `https://wsdot.com/Travel/Real-time/Map/?featuretype=camera&featureid=${id}`,
        }));

  const weatherStations = wxResult.status === 'fulfilled' ? wxResult.value : [];
  const ok = camsResult.status === 'fulfilled' || wxResult.status === 'fulfilled';

  return jsonResponse(
    {
      ok,
      cameras,
      weatherStations,
      attribution: 'Camera images & bridge sensors courtesy of WSDOT',
      errors: [
        camsResult.status === 'rejected' ? String(camsResult.reason?.message || camsResult.reason) : null,
        wxResult.status === 'rejected' ? String(wxResult.reason?.message || wxResult.reason) : null,
      ].filter(Boolean),
      fetchedAt: new Date().toISOString(),
    },
    { status: ok ? 200 : 502, maxAge: 180 }
  );
}
