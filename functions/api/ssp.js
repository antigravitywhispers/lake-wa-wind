import {
  jsonResponse,
  fetchWithTimeout,
  cardinalToDeg,
  degToCardinal,
  toNumber,
} from './_lib.js';

export const SSP_URL = 'https://www.sailsandpoint.org/current-conditions/';

const TRACKING_OR_MAP_RE =
  /googletagmanager|doubleclick|facebook\.com\/plugins|recaptcha|google\.com\/maps|translate\.google|fonts\.googleapis/i;

const FORECAST_WIDGET_RE =
  /sailflow|iwindsurf|ikitesurf|windalert|weatherflow|tempestwx|windguru|windfinder|windy\.com\/embed|forecast|widget\.weather|meteoblue/i;

const WEBCAM_HOST_RE =
  /youtube|youtu\.be|ipcamlive|earthcam|angelcam|ozolio|hdontap|nest\.com|video\.nest|verkada|webcam\.io|webcam|stream|vimeo|twitch|sensr|weatherstem|brownrice|cam2|netcam|axis|skylinewebcams|rtsp|hls|m3u8|mjpg|mjpeg/i;

const IGNORE_IMG_RE =
  /logo|facebook|instagram|twitter|icon|avatar|cropped-|ssp-facebook|badge|spinner|gravatar|emoji|wp-includes|flag|donate|sponsor|partner|lockup/i;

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
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|live\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  if (yt) return { type: 'iframe', url: `https://www.youtube.com/embed/${yt[1]}?autoplay=0&mute=1` };
  const ytCh = url.match(/youtube\.com\/channel\/(UC[A-Za-z0-9_-]+)/);
  if (ytCh) return { type: 'iframe', url: `https://www.youtube.com/embed/live_stream?channel=${ytCh[1]}&autoplay=0&mute=1` };

  const nest = url.match(/video\.nest\.com\/(?:embedded\/)?live\/([A-Za-z0-9_-]+)/i);
  if (nest) return { type: 'iframe', url: `https://video.nest.com/embedded/live/${nest[1]}?autoplay=0` };

  if (/\.(?:jpg|jpeg|png|webp|mjpg|mjpeg)(?:\?|$)/i.test(url) || /jpg\/image|axis-cgi\/jpg|snapshot/i.test(url)) {
    return { type: 'image', url };
  }
  if (/\.(?:m3u8|mp4)(?:\?|$)/i.test(url)) {
    return { type: 'video', url };
  }
  if (/ipcamlive|angelcam|ozolio|hdontap|earthcam|skylinewebcams|vimeo\.com\/video|player\.vimeo|weatherstem|brownrice|cam2|netcam|verkada|sensr|webcam\.io/i.test(url)) {
    return { type: 'iframe', url };
  }
  return null;
}

function isForecastWidgetUrl(url) {
  if (!url) return false;
  if (/webcam|cam\b|livecam|video|stream|snapshot/i.test(url)) return false;
  return FORECAST_WIDGET_RE.test(url);
}

/**
 * Extract webcam.io widget config (`timelapseview_options["<widgetKey>"] = {"e":"<embedId>","t":"<type>"}`).
 */
export function extractWebcamIoWidget(html) {
  const optMatch = html.match(
    /timelapseview_options\s*\[\s*["']([A-Za-z0-9_-]+)["']\s*\]\s*=\s*\{([^}]+)\}/i
  );
  if (!optMatch) return null;
  const widgetKey = optMatch[1];
  const body = optMatch[2];
  const eMatch = body.match(/["']?e["']?\s*:\s*["']([A-Za-z0-9_-]+)["']/i);
  if (!eMatch) return null;
  const tMatch = body.match(/["']?t["']?\s*:\s*["']([A-Za-z0-9_-]+)["']/i);
  return {
    provider: 'webcam.io',
    widgetKey,
    embedId: eMatch[1],
    embedType: tMatch ? tMatch[1] : '7',
  };
}

/**
 * Extract Sail Sand Point's live Weather.com PWS endpoint (`KWASEATT232`) published in its page script.
 */
export function extractSspPwsUrl(html) {
  const unescaped = html.replace(/\\\//g, '/').replace(/&amp;/g, '&');
  const m = unescaped.match(
    /https:\/\/api\.weather\.com\/v2\/pws\/observations\/current\?[^"'`\s)]+/i
  );
  return m ? m[0] : null;
}

export function extractSspEmbeds(html) {
  const unescaped = html.replace(/\\\//g, '/').replace(/&amp;/g, '&');
  const discovered = { iframes: [], images: [], links: [], videos: [] };
  let forecastEmbed = null;
  let webcam = null;
  let fallbackLink = null;
  let followSspPageUrl = null;

  // 1. Collect all iframe URLs (separating SailFlow forecast table from webcam iframes)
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

  // 2. Check for webcam.io JS widget (Sail Sand Point's live camera provider)
  const webcamIo = extractWebcamIoWidget(html);
  if (!webcam && webcamIo) {
    webcam = {
      type: 'iframe',
      provider: 'webcam.io',
      widgetKey: webcamIo.widgetKey,
      embedId: webcamIo.embedId,
      embedType: webcamIo.embedType,
      url: `/ssp-cam.html?i=${encodeURIComponent(webcamIo.widgetKey)}&e=${encodeURIComponent(webcamIo.embedId)}&t=${encodeURIComponent(webcamIo.embedType)}`,
      pageUrl: SSP_URL,
    };
  }

  // 3. Check <video> / <source> tags and raw HLS/MP4 URLs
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

  // 4. Check for YouTube / Nest / IPCamLive / Ozolio / HDonTap / Angelcam URLs anywhere in HTML or JSON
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

  // 5. Inspect "WEBCAM LIVE FEED" links
  const linkMatches = [...html.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)];
  for (const m of linkMatches) {
    const text = m[2].replace(/<[^>]+>/g, '').trim();
    const url = normalizeUrl(m[1], 'https://www.sailsandpoint.org', { preserveHttp: true });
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

  // 6. Check direct webcam snapshot <img> tags
  if (!webcam) {
    const imgTags = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
    for (const tag of imgTags) {
      const attrs = [...tag.matchAll(/\b(?:data-lazy-src|data-src|data-orig-src|src)=["']([^"']+)["']/gi)];
      for (const a of attrs) {
        const url = normalizeUrl(a[1], 'https://www.sailsandpoint.org', { preserveHttp: true });
        if (!url || IGNORE_IMG_RE.test(url) || isForecastWidgetUrl(url)) continue;
        if (/webcam|cam|live|snap|ozolio|axis|jpg\/image|mjpg|mjpeg|current\.jpg|latest\.jpg|weatherlink|ambient/i.test(`${url} ${tag}`)) {
          if (!discovered.images.includes(url)) discovered.images.push(url);
          webcam = { type: 'image', url, proxyUrl: '/api/cam-proxy?id=ssp' };
          break;
        }
      }
      if (webcam) break;
    }
  }

  if (webcam && webcam.type === 'image' && !webcam.proxyUrl) {
    webcam.proxyUrl = '/api/cam-proxy?id=ssp';
  }

  return {
    webcam: webcam
      ? { ...webcam, discovered }
      : { type: 'link', url: fallbackLink || discovered.links[0] || SSP_URL, discovered },
    webcamIo,
    hasDirectEmbed: Boolean(webcam),
    followSspPageUrl,
    forecastEmbed,
  };
}

/**
 * Upgrade webcam.io widget to direct latest JPEG snapshot if accessible on assets1.webcam.io;
 * otherwise keep the exact embedded webcam.io widget frame (/ssp-cam.html).
 */
async function resolveWebcamIoBestView(webcam, webcamIo) {
  if (!webcamIo?.embedId) return webcam;
  const candidates = [
    `https://assets1.webcam.io/w/${webcamIo.embedId}/latest_hd.jpg`,
    `https://assets1.webcam.io/w/${webcamIo.embedId}/latest.jpg`,
  ];
  for (const imgUrl of candidates) {
    try {
      const res = await fetchWithTimeout(imgUrl, { method: 'HEAD' }, 3500);
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (res.ok && ct.startsWith('image/')) {
        return {
          ...webcam,
          type: 'image',
          url: imgUrl,
          proxyUrl: `/api/cam-proxy?id=ssp&e=${encodeURIComponent(webcamIo.embedId)}`,
          widgetUrl: webcam.url,
          timelapseUrl: `https://webcam.io/webcams/${webcamIo.embedId}`,
        };
      }
    } catch {
      // Fall through to next candidate or widget iframe
    }
  }
  return webcam;
}

async function fetchSspPwsWeather(pwsUrl) {
  if (!pwsUrl) return null;
  try {
    const res = await fetchWithTimeout(pwsUrl, {}, 6500);
    if (!res.ok) return null;
    const data = await res.json();
    const obs = data?.observations?.[0];
    if (!obs) return null;
    const imp = obs.imperial || {};
    const windMph = toNumber(imp.windSpeed);
    const gustMph = toNumber(imp.windGust);
    const airTempF = toNumber(imp.temp);
    const dirDeg = toNumber(obs.winddir);
    return {
      stationCode: obs.stationID || 'KWASEATT232',
      airTempF,
      windMph,
      gustMph,
      dirDeg,
      dirCardinal: degToCardinal(dirDeg),
      timestamp: obs.obsTimeUtc || obs.obsTimeLocal || null,
    };
  } catch {
    return null;
  }
}

async function fetchSspPwsHistory(pwsUrl) {
  if (!pwsUrl || !pwsUrl.includes('/observations/current')) return [];
  try {
    const histUrl = pwsUrl.replace('/observations/current', '/observations/all/1day');
    const res = await fetchWithTimeout(histUrl, {}, 6500);
    if (!res.ok) return [];
    const data = await res.json();
    const obsList = Array.isArray(data?.observations) ? data.observations : [];
    if (!obsList.length) return [];

    const cutoffMs = Date.now() - 24 * 3600_000;
    const raw = [];
    for (const obs of obsList) {
      const time = obs.obsTimeUtc || obs.obsTimeLocal || null;
      const ts = time ? Date.parse(time) : NaN;
      if (Number.isNaN(ts) || ts < cutoffMs) continue;
      const imp = obs.imperial || {};
      const windMph = toNumber(imp.windspeedAvg ?? imp.windSpeed);
      const gustMph = toNumber(imp.windgustHigh ?? imp.windGust);
      const airTempF = toNumber(imp.tempAvg ?? imp.temp);
      const dirDeg = toNumber(obs.winddirAvg ?? obs.winddir);
      if (windMph === null && airTempF === null) continue;
      raw.push({
        time,
        windMph,
        gustMph,
        dirDeg,
        dirCardinal: degToCardinal(dirDeg),
        airTempF,
      });
    }
    raw.sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
    // Downsample dense 5-min PWS points to ~15-min spacing (<= 96 pts), preserving newest point
    if (raw.length <= 96) return raw;
    const step = Math.ceil(raw.length / 80);
    return raw.filter((_, idx) => idx % step === 0 || idx === raw.length - 1);
  } catch {
    return [];
  }
}

function parseSspConditionsFallback(html) {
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

// Volatile isolate cache + Cloudflare PoP-wide Cache API (caches.default) for dynamically discovered SSP endpoints
const DISCOVERY_TTL_MS = 30 * 60_000;
const DISCOVERY_FALLBACK_TTL_MS = 6 * 3600_000;
const EDGE_CACHE_TTL_SEC = 86400; // 24h PoP-wide share across cold Worker isolates
const EDGE_CACHE_KEY = 'https://ssp-config.lake-wa-wind.internal/v1';
let sspDiscoveryCache = null;

/**
 * Fast-path SSP config when WU_API_KEY is configured as a Cloudflare Pages secret env var,
 * bypassing sailsandpoint.org WordPress scraping completely (0ms scrape overhead).
 */
export function buildEnvSspConfig(apiKey) {
  const key = String(apiKey || '').trim();
  if (!key) return null;
  return {
    pwsUrl: `https://api.weather.com/v2/pws/observations/current?stationId=KWASEATT232&format=json&units=e&apiKey=${encodeURIComponent(key)}`,
    fallbackParsed: null,
    webcam: {
      type: 'image',
      provider: 'webcam.io',
      widgetKey: 'gZmtA',
      embedId: '90lQN9',
      embedType: '7',
      url: 'https://assets1.webcam.io/w/90lQN9/latest_hd.jpg',
      proxyUrl: '/api/cam-proxy?id=ssp&e=90lQN9',
      widgetUrl: '/ssp-cam.html?i=gZmtA&e=90lQN9&t=7',
      timelapseUrl: 'https://webcam.io/webcams/90lQN9',
      pageUrl: SSP_URL,
    },
    webcamIo: { provider: 'webcam.io', widgetKey: 'gZmtA', embedId: '90lQN9', embedType: '7' },
    webcamResolved: true,
    forecastEmbed: {
      type: 'iframe',
      url: 'https://widgets.sailflow.com/widgets/web/modelTable?spot_id=116695&units_wind=mph&units_temp=F&type=daily&width=650&height=310&color=0A2946&name=Sail%20Sand%20Point&activity=Sail&app=sailflow',
    },
    fromEnv: true,
    cachedAt: Date.now(),
  };
}

async function readEdgeDiscoveryCache() {
  if (typeof caches === 'undefined' || !caches.default) return null;
  try {
    const match = await caches.default.match(new Request(EDGE_CACHE_KEY));
    if (!match) return null;
    const cfg = await match.json();
    return cfg && cfg.pwsUrl ? cfg : null;
  } catch {
    return null;
  }
}

async function writeEdgeDiscoveryCache(cfg, waitUntil) {
  if (typeof caches === 'undefined' || !caches.default || !cfg?.pwsUrl) return;
  const resp = new Response(JSON.stringify(cfg), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': `public, max-age=${EDGE_CACHE_TTL_SEC}`,
    },
  });
  const putPromise = caches.default.put(new Request(EDGE_CACHE_KEY), resp).catch(() => {});
  if (typeof waitUntil === 'function') waitUntil(putPromise);
  else await putPromise;
}

async function clearEdgeDiscoveryCache(waitUntil) {
  if (typeof caches === 'undefined' || !caches.default) return;
  const delPromise = caches.default.delete(new Request(EDGE_CACHE_KEY)).catch(() => {});
  if (typeof waitUntil === 'function') waitUntil(delPromise);
  else await delPromise;
}

async function fetchSspPageWithRetry() {
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetchWithTimeout(SSP_URL, {}, 9500);
      if (res.ok) return await res.text();
      lastErr = new Error(`HTTP ${res.status}`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('SSP page unreachable');
}

async function discoverSspConfig({ env, waitUntil, forceRefresh = false } = {}) {
  // 1. Zero-scrape fast path when WU_API_KEY secret is set in Cloudflare Pages env
  const envCfg = buildEnvSspConfig(env?.WU_API_KEY);
  if (envCfg) return envCfg;

  const now = Date.now();
  // 2. Per-isolate memory cache
  if (!forceRefresh && sspDiscoveryCache && now - sspDiscoveryCache.cachedAt < DISCOVERY_TTL_MS) {
    return sspDiscoveryCache;
  }

  // 3. PoP-wide Cloudflare Edge Cache shared across cold Worker isolates
  if (!forceRefresh) {
    const edgeCfg = await readEdgeDiscoveryCache();
    if (edgeCfg) {
      sspDiscoveryCache = edgeCfg;
      return edgeCfg;
    }
  }

  try {
    const html = await fetchSspPageWithRetry();
    const pwsUrl = extractSspPwsUrl(html);
    const fallbackParsed = parseSspConditionsFallback(html);
    let { webcam, webcamIo, hasDirectEmbed, followSspPageUrl, forecastEmbed } = extractSspEmbeds(html);

    // If WEBCAM LIVE FEED links to a separate sailsandpoint.org page, follow 1 hop
    if (!hasDirectEmbed && followSspPageUrl) {
      try {
        const subRes = await fetchWithTimeout(followSspPageUrl, {}, 6500);
        if (subRes.ok) {
          const subHtml = await subRes.text();
          const sub = extractSspEmbeds(subHtml);
          if (sub.hasDirectEmbed) {
            webcam = { ...sub.webcam, pageUrl: followSspPageUrl };
            webcamIo = sub.webcamIo || webcamIo;
          }
          if (!forecastEmbed && sub.forecastEmbed) {
            forecastEmbed = sub.forecastEmbed;
          }
        }
      } catch {
        // Keep primary page fallback
      }
    }

    sspDiscoveryCache = {
      pwsUrl,
      fallbackParsed,
      webcam,
      webcamIo,
      webcamResolved: false,
      forecastEmbed,
      cachedAt: now,
    };
    await writeEdgeDiscoveryCache(sspDiscoveryCache, waitUntil);
    return sspDiscoveryCache;
  } catch (err) {
    // If sailsandpoint.org WordPress briefly 502s, reuse cached dynamic PWS URL to keep live wind flowing
    if (sspDiscoveryCache && now - sspDiscoveryCache.cachedAt < DISCOVERY_FALLBACK_TTL_MS) {
      return sspDiscoveryCache;
    }
    throw err;
  }
}

export async function onRequestGet(context) {
  const env = context?.env || {};
  const waitUntil = context?.waitUntil?.bind(context);
  try {
    let cfg = await discoverSspConfig({ env, waitUntil });

    // Fetch live KWASEATT232 current + 1-day history in parallel with one-time webcam.io snapshot probe
    let [pwsWeather, pwsHistory, resolvedWebcam] = await Promise.all([
      fetchSspPwsWeather(cfg.pwsUrl),
      fetchSspPwsHistory(cfg.pwsUrl),
      !cfg.webcamResolved && cfg.webcamIo
        ? resolveWebcamIoBestView(cfg.webcam, cfg.webcamIo)
        : Promise.resolve(cfg.webcam),
    ]);

    // Self-heal: if a cached dynamic key stops working (e.g., rotated by SSP), re-discover once
    if (!pwsWeather && !cfg.fromEnv && cfg.cachedAt < Date.now() - 60_000) {
      sspDiscoveryCache = null;
      await clearEdgeDiscoveryCache(waitUntil);
      try {
        cfg = await discoverSspConfig({ env, waitUntil, forceRefresh: true });
        [pwsWeather, pwsHistory] = await Promise.all([
          fetchSspPwsWeather(cfg.pwsUrl),
          fetchSspPwsHistory(cfg.pwsUrl),
        ]);
      } catch {
        // Fall back to existing config
      }
    }

    if (!cfg.webcamResolved && cfg.webcamIo) {
      cfg.webcam = resolvedWebcam;
      cfg.webcamResolved = true;
      await writeEdgeDiscoveryCache(cfg, waitUntil);
    }

    const conditions = pwsWeather || cfg.fallbackParsed || {};

    return jsonResponse(
      {
        ok: true,
        source: 'Sail Sand Point',
        stationId: pwsWeather?.stationCode || 'KWASEATT232',
        name: 'Sail Sand Point (Magnuson Park)',
        lat: 47.6852,
        lon: -122.2533,
        sourceUrl: SSP_URL,
        airTempF: conditions.airTempF ?? null,
        windMph: conditions.windMph ?? null,
        gustMph: conditions.gustMph ?? null,
        dirCardinal: conditions.dirCardinal ?? null,
        dirDeg: conditions.dirDeg ?? null,
        timestamp: pwsWeather?.timestamp || new Date().toISOString(),
        history: pwsHistory,
        webcam: cfg.webcam,
        forecastEmbed: cfg.forecastEmbed,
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
