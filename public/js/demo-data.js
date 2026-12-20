/**
 * Realistic Lake Washington sample scenarios used ONLY when:
 * 1) Explicit `?demo=1` query param or user taps the "Preview Scenario" button, OR
 * 2) Every live upstream endpoint is unreachable (e.g. offline / sandboxed local preview).
 * In production on Cloudflare Pages, live endpoints always take precedence.
 */

function generateHourlySeries(nowMs, profile, totalHours = 240) {
  const points = [];
  const start = new Date(nowMs);
  start.setMinutes(0, 0, 0);
  // Multi-day synoptic weather envelopes so the 10-day consensus bar shows realistic calm & windy fronts
  const dayEnvelopes = [1.0, 0.34, 0.28, 0.62, 1.15, 0.92, 1.25, 0.72, 0.32, 0.46];
  for (let i = 0; i < totalHours; i++) {
    const d = new Date(start.getTime() + i * 3600_000);
    const localHour = d.getHours();
    const pad = (n) => String(n).padStart(2, '0');
    const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(localHour)}:00`;

    const dayIdx = Math.min(dayEnvelopes.length - 1, Math.floor(i / 24));
    const nextDayIdx = Math.min(dayEnvelopes.length - 1, dayIdx + 1);
    const dayFrac = (i % 24) / 24;
    const envelope = dayEnvelopes[dayIdx] * (1 - dayFrac) + dayEnvelopes[nextDayIdx] * dayFrac;

    const diurnal = Math.sin(((i - 2) / 12) * Math.PI) * profile.amp;
    const raw = (profile.base + diurnal) * envelope + (profile.modelBias || 0);
    const windMph = Math.max(1.8, Math.round(raw * 10) / 10);
    const gustMph = Math.round((windMph + profile.gustAdd * Math.max(0.45, envelope) + Math.abs(Math.sin(i * 0.7)) * 2.2) * 10) / 10;
    const dirShift = dayIdx >= 4 && dayIdx <= 6 ? -18 : dayIdx >= 8 ? 140 : 0;
    const dirDeg = Math.round((profile.dir + dirShift + Math.sin(i * 0.25) * 14 + 360) % 360);
    const tempF = Math.round(47 + Math.sin(((localHour - 9) / 24) * Math.PI * 2) * 5 + (dayIdx % 3) - 1);

    points.push({
      time: iso,
      windMph,
      gustMph,
      dirDeg,
      tempF,
      precipIn: localHour >= 17 && localHour <= 20 && envelope > 0.9 ? 0.04 : 0,
      cloudPct: envelope > 0.85 ? 78 : 42,
    });
  }
  return points;
}

function generateDemoDaily(nowMs, totalDays = 10) {
  const days = [];
  const start = new Date(nowMs);
  start.setHours(0, 0, 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  for (let i = 0; i < totalDays; i++) {
    const d = new Date(start.getTime() + i * 86400_000);
    const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    days.push({
      date,
      sunrise: `${date}T07:54`,
      sunset: `${date}T16:20`,
    });
  }
  return days;
}

function buildDemoCamDataUri(title, subtitle, windMph, dirCardinal) {
  const waves = windMph >= 16 ? 7 : windMph >= 10 ? 4 : 1;
  const whitecaps = Array.from({ length: waves }, (_, i) => {
    const x = 55 + ((i * 89) % 520);
    const y = 215 + ((i * 37) % 105);
    return `<path d="M${x} ${y} Q${x + 14} ${y - 6} ${x + 28} ${y}" stroke="#e0f2fe" stroke-width="2.4" fill="none" stroke-linecap="round" opacity="0.82"/>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#355c7d"/><stop offset="100%" stop-color="#89b0c8"/></linearGradient>
      <linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#14455e"/><stop offset="100%" stop-color="#0b2838"/></linearGradient>
    </defs>
    <rect width="640" height="190" fill="url(#sky)"/>
    <path d="M0 190 L90 154 L185 168 L290 142 L410 162 L525 148 L640 166 L640 190 Z" fill="#2c4957" opacity="0.72"/>
    <rect y="190" width="640" height="170" fill="url(#water)"/>
    ${whitecaps}
    <rect x="190" y="16" width="434" height="40" rx="8" fill="#07131c" opacity="0.68"/>
    <text x="204" y="34" fill="#f0f9ff" font-family="sans-serif" font-size="13" font-weight="700">${title}</text>
    <text x="204" y="49" fill="#93c5fd" font-family="monospace" font-size="10.5">${subtitle} · ${windMph} mph ${dirCardinal} (Preview)</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function generateDemoWindField(nowMs, baseWind, baseGust, baseDir) {
  const start = new Date(nowMs);
  start.setMinutes(0, 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  const times = [];
  // -6h past through +42h forecast (49 hourly steps)
  for (let offset = -6; offset <= 42; offset++) {
    const d = new Date(start.getTime() + offset * 3600_000);
    times.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`);
  }
  // Spatial corridor multipliers matching Seattle/Puget Sound/Lake WA/Eastside topography
  const gridMeta = [
    { id: 'north-sound', name: 'Shoreline / Edmonds', lat: 47.745, lon: -122.345, mult: 1.08, dirShift: -8 },
    { id: 'north-lake', name: 'Magnuson / Sand Pt', lat: 47.685, lon: -122.253, mult: 0.96, dirShift: -4 },
    { id: 'central-lake', name: 'SR-520 / Mid-Lake', lat: 47.640, lon: -122.246, mult: 1.04, dirShift: 0 },
    { id: 'south-lake', name: 'Renton / South Lake', lat: 47.515, lon: -122.215, mult: 1.06, dirShift: 6 },
    { id: 'eastside', name: 'Bellevue / Kirkland', lat: 47.620, lon: -122.175, mult: 0.62, dirShift: 14 },
    { id: 'puget-sound', name: 'Elliott Bay / Sound', lat: 47.605, lon: -122.368, mult: 1.28, dirShift: -10 },
  ];

  const nodes = gridMeta.map((g, idx) => {
    const wind = [];
    const gust = [];
    const dir = [];
    for (let i = 0; i < times.length; i++) {
      const offset = i - 6;
      const wave = 0.85 + 0.32 * Math.sin(((offset + 2) / 14) * Math.PI + idx * 0.25);
      const w = Math.max(1.5, Math.round(baseWind * g.mult * wave * 10) / 10);
      const gu = Math.max(w, Math.round((w + Math.max(1.5, (baseGust - baseWind) * g.mult * 0.85)) * 10) / 10);
      const dd = Math.round((baseDir + g.dirShift + Math.sin(offset * 0.22 + idx * 0.4) * 14 + 360) % 360);
      wind.push(w);
      gust.push(gu);
      dir.push(dd);
    }
    return { id: g.id, name: g.name, lat: g.lat, lon: g.lon, wind, gust, dir };
  });

  return { ok: true, times, nodes, fetchedAt: new Date(nowMs).toISOString() };
}

export function buildDemoBundle(scenario = 'southerly') {
  const now = Date.now();
  const isLight = scenario === 'light';
  const isNuking = scenario === 'nuking';

  const baseWind = isLight ? 5.2 : isNuking ? 21.5 : 13.8;
  const baseGust = isLight ? 7.4 : isNuking ? 28.0 : 18.4;
  const baseDir = isLight ? 345 : 192;
  const baseCardinal = isLight ? 'NNW' : 'SSW';

  // Build 24h buoy history (ISO timestamps, wind, gusts, and realistic diurnal air temp curve)
  const makeStationHistory = (hours, stepMin, windOffset, gustOffset, tempOffset, phase = 0) => {
    const pts = [];
    const totalSteps = Math.floor((hours * 60) / stepMin);
    for (let i = totalSteps; i >= 0; i--) {
      const t = new Date(now - i * stepMin * 60_000);
      const frac = (totalSteps - i) / Math.max(1, totalSteps);
      const factor = 0.68 + 0.35 * Math.sin(frac * Math.PI + phase);
      const w = Math.max(1.5, Math.round((baseWind * factor + windOffset) * 10) / 10);
      const g = Math.max(w, Math.round((w + Math.max(1, (baseGust - baseWind) * 0.85 + gustOffset)) * 10) / 10);
      const hr = t.getHours() + t.getMinutes() / 60;
      const airTempF = Math.round((47.5 + tempOffset + Math.sin(((hr - 8) / 24) * Math.PI * 2) * 4.5) * 10) / 10;
      pts.push({
        time: t.toISOString(),
        windMph: w,
        gustMph: g,
        dirDeg: (baseDir + Math.round(Math.sin(i * 0.4 + phase) * 10) + 360) % 360,
        dirCardinal: baseCardinal,
        airTempF,
      });
    }
    return pts;
  };

  const history24h = makeStationHistory(24, 60, 0, 0, 0, 0);

  return {
    isDemo: true,
    scenario,
    kirklandCam: {
      imageUrl: buildDemoCamDataUri(
        'Kirkland Marina Park Dock',
        'Looking West across Central Lake WA',
        baseWind,
        baseCardinal
      ),
      fallbackImageUrl: null,
      initialAgeMinutes: 1,
    },
    buoy: {
      ok: true,
      source: 'King County Lake Washington Buoy',
      stationId: 'KC-LAKEWA',
      name: 'Lake Washington Buoy (Mid-Lake)',
      sourceUrl: 'https://green2.kingcounty.gov/lake-buoy/Meteorology.aspx?Buoy=Washington',
      latest: {
        time: new Date(now - 8 * 60_000).toISOString(),
        windMph: baseWind,
        gustMph: baseGust,
        dirDeg: baseDir,
        dirCardinal: baseCardinal,
        airTempF: 49,
        pressure: 1011.4,
        humidity: 78,
      },
      history24h,
      waterTempF: 47.6,
      waterTempDepthM: 1.0,
      chartImages: [],
      fetchedAt: new Date(now).toISOString(),
    },
    ssp: {
      ok: true,
      source: 'Sail Sand Point',
      stationId: 'KWASEATT232',
      name: 'Sail Sand Point (Magnuson Park)',
      sourceUrl: 'https://www.sailsandpoint.org/current-conditions/',
      windMph: baseWind,
      gustMph: baseGust,
      dirDeg: baseDir,
      dirCardinal: baseCardinal,
      airTempF: 49,
      timestamp: new Date(now - 3 * 60_000).toISOString(),
      history: makeStationHistory(12, 30, 0, 0, -0.4, 0.15),
      webcam: {
        type: 'image',
        url: buildDemoCamDataUri(
          'Sail Sand Point · Magnuson Park Dock',
          'Looking East across Lake Washington',
          baseWind,
          baseCardinal
        ),
        pageUrl: 'https://www.sailsandpoint.org/current-conditions/',
      },
      fetchedAt: new Date(now).toISOString(),
    },
    wsdot: {
      ok: true,
      cameras: [
        {
          id: 1192,
          title: 'SR 520 at MP 2.4: West Bridge',
          imageUrl: buildDemoCamDataUri(
            'SR 520 Floating Bridge · Cam #1192',
            'Looking East across Evergreen Point',
            Math.round((baseWind + 1.4) * 10) / 10,
            baseCardinal
          ),
          initialAgeMinutes: 7,
          compassDirection: 'E',
          mapUrl: 'https://wsdot.com/Travel/Real-time/Map/?featuretype=camera&featureid=1192',
        },
        {
          id: 1489,
          title: 'WSDOT Lake Washington #1489 (SR 520 / Floating Bridge)',
          imageUrl: null,
          compassDirection: 'W',
          mapUrl: 'https://wsdot.com/Travel/Real-time/Map/?featuretype=camera&featureid=1489',
        },
        {
          id: 1090,
          title: 'WSDOT Lake Washington #1090 (I-90 Floating Bridge)',
          imageUrl: null,
          compassDirection: 'E',
          mapUrl: 'https://wsdot.com/Travel/Real-time/Map/?featuretype=camera&featureid=1090',
        },
        {
          id: 9584,
          title: 'WSDOT Lake Washington #9584',
          imageUrl: null,
          compassDirection: 'S',
          mapUrl: 'https://wsdot.com/Travel/Real-time/Map/?featuretype=camera&featureid=9584',
        },
        {
          id: 9990,
          title: 'WSDOT Lake Washington #9990',
          imageUrl: null,
          compassDirection: 'N',
          mapUrl: 'https://wsdot.com/Travel/Real-time/Map/?featuretype=camera&featureid=9990',
        },
      ],
      weatherStations: [
        {
          id: 'WSDOT-520',
          name: 'SR 520 Evergreen Point Floating Bridge',
          source: 'WSDOT',
          windMph: Math.round((baseWind + 1.4) * 10) / 10,
          gustMph: Math.round((baseGust + 2.0) * 10) / 10,
          dirDeg: baseDir,
          dirCardinal: baseCardinal,
          airTempF: 49,
          lat: 47.6401,
          lon: -122.257,
          isBridge: true,
          timestamp: new Date(now - 5 * 60_000).toISOString(),
        },
        {
          id: 'WSDOT-I90',
          name: 'I-90 Homer M. Hadley Floating Bridge',
          source: 'WSDOT',
          windMph: Math.round((baseWind + 0.6) * 10) / 10,
          gustMph: Math.round((baseGust + 1.0) * 10) / 10,
          dirDeg: (baseDir - 6 + 360) % 360,
          dirCardinal: baseCardinal,
          airTempF: 49,
          lat: 47.5902,
          lon: -122.266,
          isBridge: true,
          timestamp: new Date(now - 6 * 60_000).toISOString(),
        },
      ],
      fetchedAt: new Date(now).toISOString(),
    },
    stations: {
      ok: true,
      stations: [
        {
          id: 'KPAE',
          name: 'Paine Field (Everett)',
          area: 'North Gradient',
          source: 'NOAA / NWS',
          lat: 47.9063,
          lon: -122.2815,
          windMph: Math.max(2, Math.round((baseWind - 2.2) * 10) / 10),
          gustMph: Math.max(4, Math.round((baseGust - 2.0) * 10) / 10),
          dirDeg: (baseDir - 8 + 360) % 360,
          dirCardinal: isLight ? 'NNW' : 'S',
          airTempF: 47,
          timestamp: new Date(now - 14 * 60_000).toISOString(),
          history: makeStationHistory(12, 60, -2.0, -1.2, -1.5, -0.3),
          sourceUrl: 'https://www.weather.gov/wrh/timeseries?site=KPAE',
        },
        {
          id: 'NOAA-9447130',
          name: 'Seattle Waterfront (Elliott Bay)',
          area: 'Puget Sound Ref',
          source: 'NOAA CO-OPS',
          lat: 47.6026,
          lon: -122.3393,
          windMph: Math.round((baseWind + 2.1) * 10) / 10,
          gustMph: Math.round((baseGust + 2.4) * 10) / 10,
          dirDeg: (baseDir + 5) % 360,
          dirCardinal: baseCardinal,
          airTempF: 49,
          timestamp: new Date(now - 6 * 60_000).toISOString(),
          history: makeStationHistory(12, 30, 1.9, 1.4, 0.5, 0.15),
          sourceUrl: 'https://tidesandcurrents.noaa.gov/stationhome.html?id=9447130',
        },
        {
          id: 'KBFI',
          name: 'Boeing Field (Seattle)',
          area: 'SW Seattle',
          source: 'NOAA / NWS',
          lat: 47.53,
          lon: -122.3019,
          windMph: Math.round((baseWind - 0.8) * 10) / 10,
          gustMph: Math.round((baseGust - 0.6) * 10) / 10,
          dirDeg: baseDir,
          dirCardinal: baseCardinal,
          airTempF: 50,
          timestamp: new Date(now - 12 * 60_000).toISOString(),
          history: makeStationHistory(12, 60, -0.8, -0.4, 1.1, -0.15),
          sourceUrl: 'https://www.weather.gov/wrh/timeseries?site=KBFI',
        },
        {
          id: 'KRNT',
          name: 'Renton Municipal (South Lake WA)',
          area: 'South Lake WA',
          source: 'NOAA / NWS',
          lat: 47.4931,
          lon: -122.2157,
          windMph: Math.round((baseWind + 0.5) * 10) / 10,
          gustMph: Math.round((baseGust + 0.8) * 10) / 10,
          dirDeg: (baseDir - 4 + 360) % 360,
          dirCardinal: baseCardinal,
          airTempF: 50,
          timestamp: new Date(now - 11 * 60_000).toISOString(),
          history: makeStationHistory(12, 60, 0.5, 0.4, 1.0, 0.35),
          sourceUrl: 'https://www.weather.gov/wrh/timeseries?site=KRNT',
        },
        {
          id: 'KSEA',
          name: 'Sea-Tac Airport',
          area: 'South Gradient',
          source: 'NOAA / NWS',
          lat: 47.4489,
          lon: -122.3094,
          windMph: Math.round((baseWind + 1.8) * 10) / 10,
          gustMph: Math.round((baseGust + 2.2) * 10) / 10,
          dirDeg: baseDir,
          dirCardinal: baseCardinal,
          airTempF: 49,
          timestamp: new Date(now - 10 * 60_000).toISOString(),
          history: makeStationHistory(12, 60, 1.6, 1.1, 0.4, -0.25),
          sourceUrl: 'https://www.weather.gov/wrh/timeseries?site=KSEA',
        },
      ],
      fetchedAt: new Date(now).toISOString(),
    },
    forecast: {
      ok: true,
      spot: { id: 'central', label: 'Central Lake (SR-520 / Kirkland / Buoy)', lat: 47.646, lon: -122.246 },
      daily: generateDemoDaily(now, 10),
      models: [
        {
          key: 'hrrr',
          modelId: 'gfs_hrrr',
          name: 'HRRR 3km',
          shortName: 'HRRR',
          provider: 'NOAA',
          resolution: '3 km',
          horizonHours: 48,
          points: generateHourlySeries(now, {
            base: isLight ? 5.5 : isNuking ? 18 : 11.5,
            amp: isLight ? 2.2 : 5.2,
            gustAdd: isLight ? 2.5 : 5.0,
            dir: baseDir,
            modelBias: 0.6,
          }, 48),
        },
        {
          key: 'ecmwf',
          modelId: 'ecmwf_ifs',
          name: 'ECMWF 9km',
          shortName: 'ECMWF',
          provider: 'ECMWF',
          resolution: '9 km',
          horizonHours: 240,
          points: generateHourlySeries(now, {
            base: isLight ? 5.0 : isNuking ? 17 : 10.8,
            amp: isLight ? 2.0 : 4.5,
            gustAdd: isLight ? 2.2 : 4.5,
            dir: baseDir - 6,
            modelBias: -0.3,
          }, 240),
        },
        {
          key: 'gfs',
          modelId: 'gfs_global',
          name: 'GFS Global',
          shortName: 'GFS',
          provider: 'NOAA',
          resolution: '13–25 km',
          horizonHours: 240,
          points: generateHourlySeries(now, {
            base: isLight ? 4.8 : isNuking ? 16.5 : 10.0,
            amp: isLight ? 1.8 : 4.2,
            gustAdd: isLight ? 2.0 : 4.2,
            dir: baseDir + 5,
            modelBias: -0.8,
          }, 240),
        },
        {
          key: 'hrdps',
          modelId: 'gem_hrdps_continental',
          name: 'HRDPS 2.5km',
          shortName: 'HRDPS',
          provider: 'CMC Canada',
          resolution: '2.5 km',
          horizonHours: 48,
          points: generateHourlySeries(now, {
            base: isLight ? 6.0 : isNuking ? 19.2 : 12.2,
            amp: isLight ? 2.5 : 5.6,
            gustAdd: isLight ? 2.8 : 5.4,
            dir: baseDir - 2,
            modelBias: 1.0,
          }, 48),
        },
      ],
      fetchedAt: new Date(now).toISOString(),
    },
    windField: generateDemoWindField(now, baseWind, baseGust, baseDir),
  };
}
