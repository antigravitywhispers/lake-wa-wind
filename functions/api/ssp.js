import {
  jsonResponse,
  fetchWithTimeout,
  cardinalToDeg,
  toNumber,
} from './_lib.js';

const SSP_URL = 'https://www.sailsandpoint.org/current-conditions/';

function normalizeUrl(raw, base = 'https://www.sailsandpoint.org') {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/&amp;/g, '&');
  if (!trimmed || trimmed === 'about:blank' || trimmed.startsWith('data:')) return null;
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (trimmed.startsWith('http://')) return trimmed.replace(/^http:\/\//i, 'https://');
  if (trimmed.startsWith('https://')) return trimmed;
  return `${base}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

function toYoutubeEmbed(url) {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  if (m) return `https://www.youtube.com/embed/${m[1]}?autoplay=0&mute=1`;
  return null;
}

function extractWebcamInfo(html) {
  const discovered = { iframes: [], images: [], links: [] };

  // 1. Inspect all iframes (including WordPress lazy-loaded data-src / data-lazy-src)
  const iframeTags = [...html.matchAll(/<iframe\b[^>]*>/gi)].map((m) => m[0]);
  for (const tag of iframeTags) {
    const attrs = [...tag.matchAll(/\b(?:data-lazy-src|data-src|data-litespeed-src|src)=["']([^"']+)["']/gi)];
    for (const a of attrs) {
      const url = normalizeUrl(a[1]);
      if (!url) continue;
      if (/googletagmanager|doubleclick|facebook\.com\/plugins|recaptcha|google\.com\/maps/i.test(url)) {
        continue;
      }
      discovered.iframes.push(url);
      // Prioritize obvious webcam/video/weather embeds first
      if (/youtube|youtu\.be|ipcamlive|earthcam|angelcam|ozolio|hdontap|nest|verkada|webcam|stream|windy|cam|video|vimeo|twitch|sensr|weatherstem|brownrice|player/i.test(url)) {
        return { type: 'iframe', url: toYoutubeEmbed(url) || url, discovered };
      }
    }
  }
  // If any non-tracking iframe exists on /current-conditions/, use the first one
  if (discovered.iframes.length > 0) {
    const first = discovered.iframes[0];
    return { type: 'iframe', url: toYoutubeEmbed(first) || first, discovered };
  }

  // 2. Check for HLS / direct video stream URLs anywhere in markup/scripts
  const streamMatch = html.match(/https?:\/\/[^"'<>\\\s]+(?:\.m3u8|\.mp4)/i);
  if (streamMatch) {
    return { type: 'video', url: normalizeUrl(streamMatch[0]), discovered };
  }

  // 3. Check for YouTube live / watch / embed URLs inside anchors or scripts
  const ytMatch = html.match(/https?:\/\/(?:www\.)?(?:youtube\.com\/(?:embed\/|live\/|watch\?v=)|youtu\.be\/)([A-Za-z0-9_-]{11})/i);
  if (ytMatch) {
    return {
      type: 'iframe',
      url: `https://www.youtube.com/embed/${ytMatch[1]}?autoplay=0&mute=1`,
      discovered,
    };
  }

  // 4. Check for direct live camera snapshot image (including lazy-loaded attributes)
  const imgTags = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  for (const tag of imgTags) {
    const attrs = [...tag.matchAll(/\b(?:data-lazy-src|data-src|src)=["']([^"']+)["']/gi)];
    for (const a of attrs) {
      const url = normalizeUrl(a[1]);
      if (!url) continue;
      if (/logo|facebook|icon|avatar|cropped-|ssp-facebook|badge/i.test(url)) continue;
      if (/webcam|cam|live|snap|current|weather|ozolio|ambient|windy|axis|jpg\/image/i.test(url)) {
        discovered.images.push(url);
        return { type: 'image', url, discovered };
      }
    }
  }

  // 5. Check for explicit "WEBCAM LIVE FEED" anchor link
  const linkMatches = [...html.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)];
  for (const m of linkMatches) {
    const text = m[2].replace(/<[^>]+>/g, '').trim();
    if (/webcam|live\s*feed|camera/i.test(text)) {
      const url = normalizeUrl(m[1]);
      if (url && !/current-conditions\/?$/i.test(url)) {
        discovered.links.push(url);
        const ytEmbed = toYoutubeEmbed(url);
        if (ytEmbed) return { type: 'iframe', url: ytEmbed, discovered };
        return { type: 'link', url, discovered };
      }
    }
  }

  return {
    type: 'link',
    url: SSP_URL,
    discovered,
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
