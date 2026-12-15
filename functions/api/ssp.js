import {
  jsonResponse,
  fetchWithTimeout,
  cardinalToDeg,
  toNumber,
} from './_lib.js';

const SSP_URL = 'https://www.sailsandpoint.org/current-conditions/';

const TRACKING_OR_MAP_RE =
  /googletagmanager|doubleclick|facebook\.com\/plugins|recaptcha|google\.com\/maps|translate\.google/i;

const FORECAST_WIDGET_RE =
  /sailflow|iwindsurf|ikitesurf|windalert|weatherflow|tempestwx|windguru|windy\.com\/embed|forecast|widget\.weather|meteoblue/i;

const WEBCAM_HOST_RE =
  /youtube|youtu\.be|ipcamlive|earthcam|angelcam|ozolio|hdontap|nest\.com|video\.nest|verkada|webcam|stream|vimeo|twitch|sensr|weatherstem|brownrice|cam2|netcam|axis|skylinewebcams|rtsp|hls|m3u8/i;

function normalizeUrl(raw, base = 'https://www.sailsandpoint.org') {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/&amp;/g, '&');
  if (!trimmed || trimmed === 'about:blank' || trimmed.startsWith('data:') || trimmed.startsWith('javascript:')) {
    return null;
  }
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (trimmed.startsWith('http://')) return trimmed.replace(/^http:\/\//i, 'https://');
  if (trimmed.startsWith('https://')) return trimmed;
  return `${base}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

function toYoutubeEmbed(url) {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|live\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  if (m) return `https://www.youtube.com/embed/${m[1]}?autoplay=0&mute=1`;
  const ch = url.match(/youtube\.com\/channel\/(UC[A-Za-z0-9_-]+)/);
  if (ch) return `https://www.youtube.com/embed/live_stream?channel=${ch[1]}&autoplay=0&mute=1`;
  return null;
}

function extractEmbeds(html) {
  const discovered = { iframes: [], images: [], links: [] };
  let forecastEmbed = null;
  let webcam = null;

  // 1. Collect all iframe URLs (including WordPress lazy-loaded data-src / data-lazy-src)
  const iframeTags = [...html.matchAll(/<iframe\b[^>]*>/gi)].map((m) => m[0]);
  const nonForecastIframes = [];

  for (const tag of iframeTags) {
    const attrs = [...tag.matchAll(/\b(?:data-lazy-src|data-src|data-litespeed-src|src)=["']([^"']+)["']/gi)];
    for (const a of attrs) {
      const url = normalizeUrl(a[1]);
      if (!url || TRACKING_OR_MAP_RE.test(url)) continue;
      if (!discovered.iframes.includes(url)) discovered.iframes.push(url);

      if (FORECAST_WIDGET_RE.test(url)) {
        if (!forecastEmbed) forecastEmbed = { type: 'iframe', url };
        continue;
      }
      nonForecastIframes.push(url);
    }
  }

  // Prefer known webcam/video iframe hosts first, then any other non-forecast iframe
  const preferredCamIframe =
    nonForecastIframes.find((u) => WEBCAM_HOST_RE.test(u)) || nonForecastIframes[0] || null;
  if (preferredCamIframe) {
    webcam = { type: 'iframe', url: toYoutubeEmbed(preferredCamIframe) || preferredCamIframe };
  }

  // 2. Inspect explicit "WEBCAM LIVE FEED" link or section in HTML
  const linkMatches = [...html.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)];
  for (const m of linkMatches) {
    const text = m[2].replace(/<[^>]+>/g, '').trim();
    const url = normalizeUrl(m[1]);
    if (!url) continue;

    if (/webcam|live\s*feed|camera/i.test(text)) {
      if (!discovered.links.includes(url)) discovered.links.push(url);
      if (!webcam && !/current-conditions\/?$/i.test(url) && !FORECAST_WIDGET_RE.test(url)) {
        const yt = toYoutubeEmbed(url);
        if (yt) webcam = { type: 'iframe', url: yt };
        else if (/\.(?:jpg|jpeg|png|webp)(?:\?|$)/i.test(url)) webcam = { type: 'image', url };
        else if (/\.(?:m3u8|mp4)(?:\?|$)/i.test(url)) webcam = { type: 'video', url };
        else webcam = { type: 'link', url };
      }
    }
  }

  // 3. Check for HLS / direct video stream URLs anywhere in markup/scripts
  if (!webcam) {
    const streamMatch = html.match(/https?:\/\/[^"'<>\\\s]+(?:\.m3u8|\.mp4)/i);
    if (streamMatch) {
      webcam = { type: 'video', url: normalizeUrl(streamMatch[0]) };
    }
  }

  // 4. Check for YouTube live / watch / embed / channel live URLs anywhere in the page
  if (!webcam) {
    const ytMatch = html.match(
      /https?:\/\/(?:www\.)?(?:youtube\.com\/(?:embed\/|live\/|watch\?v=|channel\/UC[A-Za-z0-9_-]+)|youtu\.be\/[A-Za-z0-9_-]{11})[^\s"'<>]*/i
    );
    if (ytMatch) {
      const embed = toYoutubeEmbed(ytMatch[0]);
      if (embed) webcam = { type: 'iframe', url: embed };
    }
  }

  // 5. Check for direct webcam snapshot <img> tags (excluding site logos & forecast charts)
  if (!webcam) {
    const imgTags = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
    for (const tag of imgTags) {
      const attrs = [...tag.matchAll(/\b(?:data-lazy-src|data-src|src)=["']([^"']+)["']/gi)];
      for (const a of attrs) {
        const url = normalizeUrl(a[1]);
        if (!url) continue;
        if (/logo|facebook|icon|avatar|cropped-|ssp-facebook|badge|spinner/i.test(url)) continue;
        if (FORECAST_WIDGET_RE.test(url)) continue;
        if (/webcam|cam|live|snap|ozolio|axis|jpg\/image|mjpg/i.test(url)) {
          discovered.images.push(url);
          webcam = { type: 'image', url };
          break;
        }
      }
      if (webcam) break;
    }
  }

  if (!webcam) {
    webcam = { type: 'link', url: discovered.links[0] || SSP_URL };
  }

  return {
    webcam: { ...webcam, discovered },
    forecastEmbed,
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
    const { webcam, forecastEmbed } = extractEmbeds(html);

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
        forecastEmbed,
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
