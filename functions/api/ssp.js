import {
  jsonResponse,
  fetchWithTimeout,
  cardinalToDeg,
  toNumber,
} from './_lib.js';

const SSP_URL = 'https://www.sailsandpoint.org/current-conditions/';

function extractWebcamInfo(html) {
  // 1. Check for embedded iframes (YouTube, EarthCam, IPCamLive, Verkada, Angelcam, Windy, etc.)
  const iframeMatches = [...html.matchAll(/<iframe[^>]+src=["']([^"']+)["'][^>]*>/gi)];
  for (const m of iframeMatches) {
    const src = m[1].trim();
    if (/youtube|youtu\.be|ipcamlive|earthcam|angelcam|webcam|stream|verkada|cam|video|vimeo|twitch/i.test(src)) {
      return {
        type: 'iframe',
        url: src.startsWith('//') ? `https:${src}` : src,
      };
    }
  }

  // 2. Check for HLS / video stream URLs
  const streamMatch = html.match(/https?:\/\/[^"'<>\\\s]+(?:\.m3u8|\.mp4)/i);
  if (streamMatch) {
    return {
      type: 'video',
      url: streamMatch[0],
    };
  }

  // 3. Check for direct live camera snapshot image
  const imgMatches = [...html.matchAll(/<img[^>]+src=["']([^"']+)["'][^>]*>/gi)];
  for (const m of imgMatches) {
    const src = m[1].trim();
    if (/webcam|cam|live|snapshot|current|weather/i.test(src) && !/logo|facebook|icon|avatar/i.test(src)) {
      return {
        type: 'image',
        url: src.startsWith('http') ? src : `https://www.sailsandpoint.org${src.startsWith('/') ? '' : '/'}${src}`,
      };
    }
  }

  // 4. Check for an explicit "WEBCAM LIVE FEED" anchor link
  const linkMatch = html.match(/<a[^>]+href=["']([^"']+)["'][^>]*>[^<]*webcam[^<]*<\/a>/i);
  if (linkMatch) {
    const href = linkMatch[1].trim();
    return {
      type: 'link',
      url: href.startsWith('http') ? href : `https://www.sailsandpoint.org${href.startsWith('/') ? '' : '/'}${href}`,
    };
  }

  return {
    type: 'link',
    url: SSP_URL,
  };
}

function parseSspConditions(html) {
  const plain = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&deg;|&#176;|º|°/g, '°')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ');

  const tempMatch = plain.match(/Temp:\s*(-?\d+(?:\.\d+)?)\s*°?/i);
  const windMatch = plain.match(/Wind:\s*(\d+(?:\.\d+)?)\s*mph\s*(?:from\s*([A-Z]{1,3}))?/i);
  const gustMatch = plain.match(/Gusts?\s*(?:to)?:\s*(\d+(?:\.\d+)?)\s*mph/i);

  const airTempF = tempMatch ? toNumber(tempMatch[1]) : null;
  const windMph = windMatch ? toNumber(windMatch[1]) : null;
  const dirCardinal = windMatch && windMatch[2] ? windMatch[2].toUpperCase() : null;
  const gustMph = gustMatch ? toNumber(gustMatch[1]) : null;

  return {
    airTempF,
    windMph,
    gustMph,
    dirCardinal,
    dirDeg: cardinalToDeg(dirCardinal),
  };
}

export async function onRequestGet() {
  try {
    const res = await fetchWithTimeout(SSP_URL, {}, 8000);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const html = await res.text();
    const parsed = parseSspConditions(html);
    const webcam = extractWebcamInfo(html);

    return jsonResponse(
      {
        ok: true,
        source: 'Sail Sand Point',
        stationId: 'SSP',
        name: 'Sail Sand Point (Magnuson Park)',
        lat: 47.6852,
        lon: -122.2533,
        sourceUrl: SSP_URL,
        ...parsed,
        webcam,
        fetchedAt: new Date().toISOString(),
      },
      { status: 200, maxAge: 120 }
    );
  } catch (err) {
    return jsonResponse(
      {
        ok: false,
        source: 'Sail Sand Point',
        sourceUrl: SSP_URL,
        error: `Could not reach Sail Sand Point (${err?.message || 'network error'}).`,
        fetchedAt: new Date().toISOString(),
      },
      { status: 502, maxAge: 30 }
    );
  }
}
