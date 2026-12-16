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

const BUOY_BASE = 'https://green2.kingcounty.gov/lake-buoy';
const MET_PAGE_URL = `${BUOY_BASE}/Meteorology.aspx?Buoy=Washington`;

function getPacificYearMonth(offsetMonths = 0) {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: 'numeric',
  });
  const parts = fmt.formatToParts(now);
  let year = Number(parts.find((p) => p.type === 'year')?.value || now.getUTCFullYear());
  let month = Number(parts.find((p) => p.type === 'month')?.value || now.getUTCMonth() + 1);
  month += offsetMonths;
  while (month <= 0) {
    month += 12;
    year -= 1;
  }
  while (month > 12) {
    month -= 12;
    year += 1;
  }
  return { year, month };
}

export function parseDelimitedTable(text) {
  const stripped = text
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<tr\b[^>]*>/gi, '\n')
    .replace(/<\/tr>/gi, '\n')
    .replace(/<\/t[dh]>/gi, '\t')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\r/g, '');

  const lines = stripped
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) return null;

  // Locate header line containing Date/Time and Wind or Temp
  let headerIdx = -1;
  let delimiter = '\t';
  for (let i = 0; i < Math.min(lines.length, 25); i++) {
    const line = lines[i];
    if (/(date|time)/i.test(line) && /(wind|temp|air|depth|baro)/i.test(line)) {
      headerIdx = i;
      if (line.includes('\t')) delimiter = '\t';
      else if (line.includes(',')) delimiter = ',';
      else delimiter = /\s{2,}/;
      break;
    }
  }
  if (headerIdx === -1) return null;

  const headers = lines[headerIdx].split(delimiter).map((h) => h.trim());
  const rows = [];
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const cols = lines[i].split(delimiter).map((c) => c.trim());
    if (cols.length < Math.min(3, headers.length)) continue;
    if (!/\d/.test(cols[0])) continue;
    rows.push(cols);
  }
  return { headers, rows };
}

function convertWindByHeader(rawVal, headerText) {
  const n = toNumber(rawVal);
  if (n === null) return null;
  const h = (headerText || '').toLowerCase();
  if (h.includes('m/s') || h.includes('mps') || h.includes('ms')) return msToMph(n);
  if (h.includes('km/h') || h.includes('kph') || h.includes('kmh')) return kmhToMph(n);
  if (h.includes('kt') || h.includes('knot')) return ktToMph(n);
  // King County meteorology DataScrape commonly reports m/s when unitless or "(m/s)"
  if (h.includes('mph')) return Math.round(n * 10) / 10;
  return msToMph(n);
}

function convertTempByHeader(rawVal, headerText) {
  const n = toNumber(rawVal);
  if (n === null) return null;
  const h = (headerText || '').toLowerCase();
  if (h.includes('f') && !h.includes('c')) return Math.round(n * 10) / 10;
  if (h.includes('c')) return cToF(n);
  // Heuristic: Seattle air/water temp in Celsius is typically -5..38, Fahrenheit > 38
  return n < 36 ? cToF(n) : Math.round(n * 10) / 10;
}

async function fetchScrapeTable(types, year, month) {
  for (const type of types) {
    const url = `${BUOY_BASE}/DataScrape.aspx?type=${encodeURIComponent(type)}&buoy=washington&year=${year}&month=${month}`;
    try {
      const res = await fetchWithTimeout(url, {}, 7500);
      if (!res.ok) continue;
      const text = await res.text();
      const parsed = parseDelimitedTable(text);
      if (parsed && parsed.rows.length > 0) {
        return { ...parsed, type, url };
      }
    } catch {
      // Try next type
    }
  }
  return null;
}

function pacificDateTimeToIso(dtText) {
  if (!dtText) return null;
  const s = String(dtText).trim();
  // Match M/D/YYYY H:MM(:SS)? (AM/PM)? or YYYY-MM-DD H:MM(:SS)?
  let year, month, day, hour, minute, second = 0;
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (m) {
    month = Number(m[1]);
    day = Number(m[2]);
    year = Number(m[3]);
    hour = Number(m[4]);
    minute = Number(m[5]);
    second = Number(m[6] || 0);
    const ampm = m[7] ? m[7].toUpperCase() : null;
    if (ampm === 'PM' && hour < 12) hour += 12;
    if (ampm === 'AM' && hour === 12) hour = 0;
  } else {
    m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (!m) {
      const parsed = Date.parse(s);
      return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
    }
    year = Number(m[1]);
    month = Number(m[2]);
    day = Number(m[3]);
    hour = Number(m[4]);
    minute = Number(m[5]);
    second = Number(m[6] || 0);
  }

  // Convert Pacific wall-clock components to exact UTC instant via Intl offset probe
  const guessUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(new Date(guessUtc));
  const get = (t) => Number(parts.find((p) => p.type === t)?.value || 0);
  const pacHour = get('hour') === 24 ? 0 : get('hour');
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), pacHour, get('minute'), get('second'));
  const offsetMs = guessUtc - asUtc;
  return new Date(guessUtc + offsetMs).toISOString();
}

export function parseMeteorologyTable(table) {
  const { headers, rows } = table;
  const findCol = (patterns) =>
    headers.findIndex((h) => patterns.some((re) => re.test(h)));

  const dateCol = findCol([/^date/i, /\bdate\b/i, /date.*time/i, /time/i]);
  const timeCol = dateCol === 0 && headers[1] && /^time$/i.test(headers[1]) ? 1 : -1;
  const windSpdCol = findCol([/wind.*speed/i, /wind.*avg/i, /wspd/i, /^wind$/i]);
  const windGustCol = findCol([/gust/i, /wind.*max/i, /max.*wind/i, /peak.*wind/i, /wind.*peak/i, /wmax/i, /max.*spd/i]);
  const windDirCol = findCol([/wind.*dir/i, /wdir/i, /direction/i]);
  const airTempCol = findCol([/air.*temp/i, /temp.*air/i, /^temp/i]);
  const baroCol = findCol([/baro/i, /press/i]);
  const rhCol = findCol([/humid/i, /rh/i]);

  const points = [];
  for (const r of rows) {
    const dtText = timeCol !== -1 ? `${r[dateCol]} ${r[timeCol]}` : (r[dateCol] || '');
    const windMph = windSpdCol !== -1 ? convertWindByHeader(r[windSpdCol], headers[windSpdCol]) : null;
    const gustMph = windGustCol !== -1 ? convertWindByHeader(r[windGustCol], headers[windGustCol]) : null;
    const dirDeg = windDirCol !== -1 ? toNumber(r[windDirCol]) : null;
    const airTempF = airTempCol !== -1 ? convertTempByHeader(r[airTempCol], headers[airTempCol]) : null;
    const pressure = baroCol !== -1 ? toNumber(r[baroCol]) : null;
    const humidity = rhCol !== -1 ? toNumber(r[rhCol]) : null;

    if (windMph === null && airTempF === null) continue;
    const timeIso = pacificDateTimeToIso(dtText);
    points.push({
      time: timeIso || dtText,
      rawTime: dtText,
      windMph,
      gustMph,
      dirDeg,
      dirCardinal: degToCardinal(dirDeg),
      airTempF,
      pressure,
      humidity,
    });
  }

  if (points.length === 0) return null;

  // Keep last ~96 readings (approx 24 hours at 15-min intervals)
  const history24h = points.slice(-96);
  const latest = history24h[history24h.length - 1];
  return { latest, history24h, columns: headers };
}

function parseSurfaceWaterTemp(profileTable) {
  if (!profileTable || profileTable.rows.length === 0) return null;
  const { headers, rows } = profileTable;
  const depthCol = headers.findIndex((h) => /depth/i.test(h));
  const tempCol = headers.findIndex((h) => /temp/i.test(h));
  if (tempCol === -1) return null;

  // Scan from the end for the most recent shallow cast (<= 2.5m)
  const recentRows = rows.slice(-80).reverse();
  let chosen = null;
  for (const r of recentRows) {
    const depth = depthCol !== -1 ? toNumber(r[depthCol]) : 1;
    const tempF = convertTempByHeader(r[tempCol], headers[tempCol]);
    if (tempF !== null && tempF > 32 && tempF < 90) {
      if (depth !== null && depth <= 2.5) {
        chosen = { tempF, depthM: depth, time: r[0] };
        break;
      }
      if (!chosen) chosen = { tempF, depthM: depth, time: r[0] };
    }
  }
  return chosen;
}

async function fetchMeteorologyPageCharts() {
  try {
    const res = await fetchWithTimeout(MET_PAGE_URL, {}, 6500);
    if (!res.ok) return { chartImages: [], note: null };
    const html = await res.text();
    const chartImages = [];
    const imgRegex = /<img[^>]+src=["']([^"']+)["'][^>]*alt=["']([^"']*)["'][^>]*>/gi;
    let m;
    while ((m = imgRegex.exec(html)) !== null) {
      const src = m[1];
      const alt = m[2] || '';
      if (/wind|temp|graph|chart|buoy|met/i.test(`${src} ${alt}`) && !/logo|banner|icon/i.test(src)) {
        const absUrl = src.startsWith('http')
          ? src
          : `${BUOY_BASE}/${src.replace(/^\/+/, '')}`;
        chartImages.push({ url: absUrl, alt });
      }
    }
    const inactive = /offline|inactive|removed|maintenance/i.test(html)
      ? 'King County buoy may be temporarily offline or in seasonal maintenance.'
      : null;
    return { chartImages, note: inactive };
  } catch {
    return { chartImages: [], note: null };
  }
}

export async function onRequestGet() {
  const cur = getPacificYearMonth(0);
  const prev = getPacificYearMonth(-1);

  const [metCurrent, profileCurrent, pageInfo] = await Promise.all([
    fetchScrapeTable(['met', 'meteorology', 'weather'], cur.year, cur.month),
    fetchScrapeTable(['profile'], cur.year, cur.month),
    fetchMeteorologyPageCharts(),
  ]);

  let metTable = metCurrent;
  if (!metTable) {
    metTable = await fetchScrapeTable(['met', 'meteorology', 'weather'], prev.year, prev.month);
  }

  let profileTable = profileCurrent;
  if (!profileTable) {
    profileTable = await fetchScrapeTable(['profile'], prev.year, prev.month);
  }

  const parsedMet = metTable ? parseMeteorologyTable(metTable) : null;
  const waterSurface = parseSurfaceWaterTemp(profileTable);

  if (!parsedMet && !waterSurface && pageInfo.chartImages.length === 0) {
    return jsonResponse(
      {
        ok: false,
        source: 'King County Lake Washington Buoy',
        sourceUrl: MET_PAGE_URL,
        error: 'Unable to reach King County buoy feed right now.',
        fetchedAt: new Date().toISOString(),
      },
      { status: 502, maxAge: 30 }
    );
  }

  return jsonResponse(
    {
      ok: true,
      source: 'King County Lake Washington Buoy',
      stationId: 'KC-LAKEWA',
      name: 'Lake Washington Buoy (Mid-Lake)',
      lat: 47.6295,
      lon: -122.2564,
      sourceUrl: MET_PAGE_URL,
      latest: parsedMet?.latest || null,
      history24h: parsedMet?.history24h || [],
      waterTempF: waterSurface?.tempF ?? null,
      waterTempDepthM: waterSurface?.depthM ?? null,
      waterTempTime: waterSurface?.time ?? null,
      chartImages: pageInfo.chartImages,
      note: pageInfo.note,
      fetchedAt: new Date().toISOString(),
    },
    { status: 200, maxAge: 180 }
  );
}
