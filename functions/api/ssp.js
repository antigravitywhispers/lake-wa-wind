import {
  jsonResponse,
  fetchWithTimeout,
  cardinalToDeg,
  toNumber,
} from './_lib.js';

export const SSP_URL = 'https://www.sailsandpoint.org/current-conditions/';

const TRACKING_OR_MAP_RE =
  /googletagmanager|doubleclick|facebook\.com\/plugins|recaptcha|google\.com\/maps|translate\.google|fonts\.googleapis/i;

const FORECAST_WIDGET_RE =
  /sailflow|iwindsurf|ikitesurf|windalert|weatherflow|tempestwx|windguru|windfinder|windy\.com\/embed|forecast|widget\.weather|meteoblue/i;

const WEBCAM_HOST_RE =
  /youtube|youtu\.be|ipcamlive|earthcam|angelcam|ozolio|hdontap|nest\.com|video\.nest|verkada|webcam|stream|vimeo|twitch|sensr|weatherstem|brownrice|cam2|netcam|axis|skylinewebcams|rtsp|hls|m3u8|mjpg|mjpeg/i;

const IGNORE_IMG_RE =
  /logo|facebook|instagram|twitter|icon|avatar|cropped-|ssp-facebook|badge|spinner|gravatar|emoji|wp-includes|flag|donate|sponsor|partner/i;

function normalizeUrl(raw, base = 'https://www.sailsandpoint.org', { preserveHttp = false } = {}) {
  if (!raw) return null;
  const trimmed = raw
    .trim()
    .replace(/\\\//g, '/')
    .replace(/&amp;/g, '&');
  if (!trimmed || trimmed === 'about:blank' || trimmed.startsWith('data:') || trimmed.startsWith('javascript:') || trimmed.startsWith('#')) {
    return null;
  }
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (trimmed.startsWith('http://')) {
    return preserveHttp ? trimmed : trimmed.replace(/^http:\/\//i, 'https://');
  }
  if (trimmed.startsWith('https://')) return trimmed;
  return `${base}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

function toEmbeddableUrl(url) {
  if (!url) return null;
  // YouTube watch / live / embed / short / channel
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|live\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  if (yt) return { type: 'iframe', url: `https://www.youtube.com/embed/${yt[1]}?autoplay=0&mute=1` };
  const ytCh = url.match(/youtube\.com\/channel\/(UC[A-Za-z0-9_-]+)/);
  if (ytCh) return { type: 'iframe', url: `https://www.youtube.com/embed/live_stream?channel=${ytCh[1]}&autoplay=0&mute=1` };

  // Nest Cam live share link -> embeddable player URL
  const nest = url.match(/video\.nest\.com\/(?:embedded\/)?live\/([A-Za-z0-9_-]+)/i);
  if (nest) return { type: 'iframe', url: `https://video.nest.com/embedded/live/${nest[1]}?autoplay=0` };

  // Direct image snapshot or MJPEG
  if (/\.(?:jpg|jpeg|png|webp|mjpg|mjpeg)(?:\?|$)/i.test(url) || /jpg\/image|axis-cgi\/jpg|snapshot/i.test(url)) {
    return { type: 'image', url };
  }

  // Direct HTML5 / HLS video
  if (/\.(?:m3u8|mp4)(?:\?|$)/i.test(url)) {
    return { type: 'video', url };
  }

  // Known embeddable webcam iframe players
  if (/ipcamlive|angelcam|ozolio|hdontap|earthcam|skylinewebcams|vimeo\.com\/video|player\.vimeo|weatherstem|brownrice|cam2|netcam|verkada|sensr/i.test(url)) {
    return { type: 'iframe', url };
  }

  return null;
}

function isForecastWidgetUrl(url) {
  if (!url) return false;
  if (/webcam|cam\b|livecam|video|stream|snapshot/i.test(url)) return false;
  return FORECAST_WIDGET_RE.test(url);
}

export function extractSspEmbeds(html) {
  const unescaped = html.replace(/\\\//g, '/').replace(/&amp;/g, '&');
  const discovered = { iframes: [], images: [], links: [], videos: [] };
  let forecastEmbed = null;
  let webcam = null;
  let fallbackLink = null;
  let followSspPageUrl = null;

  // 1. Collect all iframe URLs (including WordPress/Elementor lazy-loaded data-src attributes)
  const iframeTags = [...html.matchAll(/<iframe\b[^>]*>/gi)].map((m) => m[0]);
  const nonForecastIframes = [];

  for (const tag of iframeTags) {
    const attrs = [
      ...tag.matchAll(/\b(?:data-lazy-src|data-src|data-litespeed-src|data-orig-src|src)=["']([^"']+)["']/gi),
    ];
    for (const a of attrs) {
      const url = normalizeUrl(a[1]);
      if (!url || TRACKING_OR_MAP_RE.test(url)) continue;
      if (!discovered.iframes.includes(url)) discovered.iframes.push(url);

      if (isForecastWidgetUrl(url)) {
        if (!forecastEmbed) forecastEmbed = { type: 'iframe', url };
        continue;
      }
      nonForecastIframes.push(url);
    }
  }

  const preferredCamIframe =
    nonForecastIframes.find((u) => WEBCAM_HOST_RE.test(u)) || nonForecastIframes[0] || null;
  if (preferredCamIframe) {
    const conv = toEmbeddableUrl(preferredCamIframe);
    webcam = conv || { type: 'iframe', url: preferredCamIframe };
  }

  // 2. Check <video> / <source> tags and raw HLS/MP4/MJPEG URLs anywhere in HTML/scripts
  if (!webcam) {
    const videoAttrMatches = [
      ...unescaped.matchAll(/<(?:video|source)\b[^>]*\b(?:src|data-src)=["']([^"']+)["']/gi),
    ];
    for (const m of videoAttrMatches) {
      const url = normalizeUrl(m[1]);
      if (!url) continue;
      if (!discovered.videos.includes(url)) discovered.videos.push(url);
      webcam = { type: 'video', url };
      break;
    }
  }
  if (!webcam) {
    const streamMatch = unescaped.match(/https?:\/\/[^"'<>\\\s]+(?:\.m3u8|\.mp4)(?:\?[^"'<>\\\s]*)?/i);
    if (streamMatch) {
      const url = normalizeUrl(streamMatch[0]);
      if (url && !/wp-content\/uploads.*\.(?:mp4)/i.test(url)) {
        discovered.videos.push(url);
        webcam = { type: 'video', url };
      }
    }
  }

  // 3. Check for YouTube / Nest / IPCamLive / Ozolio / HDonTap / Angelcam URLs anywhere in HTML or Elementor JSON
  if (!webcam) {
    const playerPatterns = [
      /https?:\/\/(?:www\.)?(?:youtube\.com\/(?:embed\/|live\/|watch\?v=|channel\/UC[A-Za-z0-9_-]+)|youtu\.be\/[A-Za-z0-9_-]{11})[^\s"'<>\\]*/i,
      /https?:\/\/video\.nest\.com\/(?:embedded\/)?live\/[A-Za-z0-9_-]+[^\s"'<>\\]*/i,
      /https?:\/\/[^\s"'<>\\]*(?:ipcamlive\.com|ozolio\.com|hdontap\.com|angelcam\.com|earthcam\.com|weatherstem\.com|brownrice\.com)[^\s"'<>\\]*/i,
    ];
    for (const re of playerPatterns) {
      const m = unescaped.match(re);
      if (m) {
        const url = normalizeUrl(m[0]);
        const conv = toEmbeddableUrl(url);
        if (conv) {
          webcam = conv;
          if (!discovered.iframes.includes(conv.url)) discovered.iframes.push(conv.url);
          break;
        }
      }
    }
  }

  // 4. Inspect "WEBCAM LIVE FEED" / camera links — convert embeddable targets or schedule 1-hop follow on sailsandpoint.org
  const linkMatches = [...html.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)];
  for (const m of linkMatches) {
    const text = m[2].replace(/<[^>]+>/g, '').trim();
    const rawHref = m[1];
    const url = normalizeUrl(rawHref, 'https://www.sailsandpoint.org', { preserveHttp: true });
    if (!url || isForecastWidgetUrl(url)) continue;

    const looksLikeCamLink = /webcam|live\s*feed|camera/i.test(text) || /webcam|live-?feed/i.test(url);
    if (!looksLikeCamLink) continue;

    if (!discovered.links.includes(url)) discovered.links.push(url);

    if (!webcam) {
      const conv = toEmbeddableUrl(url);
      if (conv) {
        webcam = conv;
      } else if (/^https?:\/\/(?:www\.)?sailsandpoint\.org\//i.test(url) && !/\/current-conditions\/?$/i.test(url)) {
        followSspPageUrl = url;
      } else if (!/\/current-conditions\/?$/i.test(url)) {
        fallbackLink = url;
      }
    }
  }

  // 5. Check for webcam snapshot <img> tags (both keyword-matched and images near "WEBCAM" in HTML)
  if (!webcam) {
    const imgTags = [...html.matchAll(/<img\b[^>]*>/gi)];
    const webcamTextIdx = html.search(/webcam\s*live\s*feed|live\s*webcam|webcam/i);

    for (const match of imgTags) {
      const tag = match[0];
      const pos = match.index ?? -1;
      const nearWebcamHeading = webcamTextIdx !== -1 && pos > webcamTextIdx - 400 && pos < webcamTextIdx + 2400;
      const attrs = [...tag.matchAll(/\b(?:data-lazy-src|data-src|data-orig-src|src)=["']([^"']+)["']/gi)];
      for (const a of attrs) {
        const url = normalizeUrl(a[1], 'https://www.sailsandpoint.org', { preserveHttp: true });
        if (!url || IGNORE_IMG_RE.test(url) || isForecastWidgetUrl(url)) continue;
        const looksLikeCamImg =
          /webcam|cam|live|snap|ozolio|axis|jpg\/image|mjpg|mjpeg|current\.jpg|latest\.jpg|weatherlink|ambient|reolink|unifi/i.test(
            `${url} ${tag}`
          );
        if (looksLikeCamImg || nearWebcamHeading) {
          if (!discovered.images.includes(url)) discovered.images.push(url);
          webcam = { type: 'image', url, proxyUrl: '/api/cam-proxy?id=ssp' };
          break;
        }
      }
      if (webcam) break;
    }
  }

  // If webcam is an image, attach proxyUrl so HTTP or Referer-restricted cameras load cleanly over HTTPS
  if (webcam && webcam.type === 'image' && !webcam.proxyUrl) {
    webcam.proxyUrl = '/api/cam-proxy?id=ssp';
  }

  return {
    webcam: webcam ? { ...webcam, discovered } : { type: 'link', url: fallbackLink || discovered.links[0] || SSP_URL, discovered },
    hasDirectEmbed: Boolean(webcam),
    followSspPageUrl,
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

  const tempMatch = plain.match(/Temp\s*:?\s*(-?\d+(?:\.\d+)?)\s*°?/i);
  const windMatch = plain.match(/Wind\s*:?\s*(\d+(?:\.\d+)?)\s*mph\s*(?:from\s*([A-Z]{1,3}))?/i);
  const gustMatch = plain.match(/Gusts?\s*(?:to)?\s*:?\s*(\d+(?:\.\d+)?)\s*mph/i);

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

function extractDebugInfo(html) {
  const imgs = [...html.matchAll(/<img\b[^>]*>/gi)]
    .map((m) => m[0])
    .filter((t) => !/logo|facebook|instagram|icon|avatar|emoji|gravatar|wp-includes/i.test(t))
    .slice(0, 20);

  const scripts = [...html.matchAll(/<script\b[^>]*src=["']([^"']+)["'][^>]*>/gi)]
    .map((m) => m[1])
    .filter((s) => !/wp-includes|jquery|elementor|woocommerce|gtag|google-analytics|facebook|translate/i.test(s))
    .slice(0, 25);

  const inlineScripts = [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)]
    .map((m) => m[1].trim())
    .filter((s) => /webcam|cam|wind|temp|gust|stream|video|sailflow|weather|ozolio|nest|ipcam|angelcam|hdontap|youtube|live|fetch|ajax/i.test(s))
    .map((s) => s.slice(0, 500))
    .slice(0, 8);

  const snippets = [];
  for (const re of [/CURRENT CONDITIONS/gi, /WEBCAM/gi, /modelTable/gi]) {
    let m;
    let count = 0;
    while ((m = re.exec(html)) !== null && count < 3) {
      const start = Math.max(0, m.index - 200);
      const end = Math.min(html.length, m.index + 800);
      snippets.push(html.slice(start, end).replace(/\s+/g, ' '));
      count++;
    }
  }

  return { htmlLength: html.length, imgs, scripts, inlineScripts, snippets };
}

export async function onRequestGet(context) {
  const reqUrl = context?.request?.url ? new URL(context.request.url) : null;
  const debug = reqUrl?.searchParams.get('debug') === '1';

  try {
    const res = await fetchWithTimeout(SSP_URL, {}, 8000);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const html = await res.text();
    const parsed = parseSspConditions(html);
    let { webcam, hasDirectEmbed, followSspPageUrl, forecastEmbed } = extractSspEmbeds(html);

    // If WEBCAM LIVE FEED links to a separate sailsandpoint.org page (e.g. /webcam/), follow 1 hop to extract the embed
    if (!hasDirectEmbed && followSspPageUrl) {
      try {
        const subRes = await fetchWithTimeout(followSspPageUrl, {}, 6500);
        if (subRes.ok) {
          const subHtml = await subRes.text();
          const sub = extractSspEmbeds(subHtml);
          if (sub.hasDirectEmbed) {
            webcam = {
              ...sub.webcam,
              pageUrl: followSspPageUrl,
            };
          }
          if (!forecastEmbed && sub.forecastEmbed) {
            forecastEmbed = sub.forecastEmbed;
          }
        }
      } catch {
        // Keep primary page fallback
      }
    }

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
        ...(debug ? { debug: extractDebugInfo(html) } : {}),
        fetchedAt: new Date().toISOString(),
      },
      { status: 200, maxAge: debug ? 0 : 120 }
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
