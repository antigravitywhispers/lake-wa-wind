import { fetchWithTimeout } from './_lib.js';
import { extractSspEmbeds, SSP_URL } from './ssp.js';

const KIRKLAND_DIRECT_JPG = 'https://marinacam.kirklandwa.gov/jpg/image.jpg';
const KIRKLAND_PAGE_URL =
  'https://www.kirklandwa.gov/Government/Departments/Parks-and-Community-Services/Parks-Trails-and-Beaches/Boat-Launch-and-Moorage/Kirkland-Marina-Park-Dock-Camera';

async function fetchImage(url, referer) {
  const res = await fetchWithTimeout(
    url,
    {
      headers: {
        Accept: 'image/avif,image/webp,image/jpeg,image/*,*/*;q=0.8',
        ...(referer ? { Referer: referer } : {}),
      },
    },
    8000
  );
  if (!res.ok) return null;
  const ct = res.headers.get('content-type') || '';
  if (!ct.toLowerCase().startsWith('image/')) return null;
  const buf = await res.arrayBuffer();
  if (!buf || buf.byteLength < 512) return null;
  return { buf, contentType: ct };
}

async function discoverKirklandImageUrl() {
  try {
    const res = await fetchWithTimeout(KIRKLAND_PAGE_URL, {}, 7500);
    if (!res.ok) return null;
    const html = await res.text();
    const candidates = [
      ...html.matchAll(/<img[^>]+(?:src|data-src|data-lazy-src)=["']([^"']+)["'][^>]*>/gi),
    ].map((m) => m[1]);
    for (const src of candidates) {
      if (/marinacam|dock-cam|marina.*cam|axis-cgi|jpg\/image/i.test(src)) {
        return src.startsWith('http')
          ? src
          : `https://www.kirklandwa.gov${src.startsWith('/') ? '' : '/'}${src}`;
      }
    }
  } catch {
    // Ignore scrape error
  }
  return null;
}

// Volatile Worker isolate cache for dynamically discovered upstream image URLs (fresh JPEG fetched every time)
const URL_CACHE_TTL_MS = 30 * 60_000;
const URL_CACHE_FALLBACK_MS = 6 * 3600_000;
let sspUrlCache = null;

async function discoverSspImageUrls({ forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && sspUrlCache && now - sspUrlCache.cachedAt < URL_CACHE_TTL_MS) {
    return sspUrlCache.urls;
  }

  const urls = [];
  try {
    const res = await fetchWithTimeout(SSP_URL, {}, 7500);
    if (res.ok) {
      const html = await res.text();
      const found = extractSspEmbeds(html);
      if (found.webcamIo?.embedId) {
        urls.push(
          `https://assets1.webcam.io/w/${found.webcamIo.embedId}/latest_hd.jpg`,
          `https://assets1.webcam.io/w/${found.webcamIo.embedId}/latest.jpg`
        );
      }
      if (found.webcam?.type === 'image' && found.webcam.url) {
        urls.push(found.webcam.url);
      }
      if (!found.hasDirectEmbed && found.followSspPageUrl) {
        const subRes = await fetchWithTimeout(found.followSspPageUrl, {}, 6500);
        if (subRes.ok) {
          const subFound = extractSspEmbeds(await subRes.text());
          if (subFound.webcamIo?.embedId) {
            urls.push(
              `https://assets1.webcam.io/w/${subFound.webcamIo.embedId}/latest_hd.jpg`,
              `https://assets1.webcam.io/w/${subFound.webcamIo.embedId}/latest.jpg`
            );
          }
          if (subFound.webcam?.type === 'image' && subFound.webcam.url) {
            urls.push(subFound.webcam.url);
          }
        }
      }
    }
  } catch {
    // Ignore scrape error
  }

  if (urls.length) {
    sspUrlCache = { urls, cachedAt: now };
    return urls;
  }
  if (sspUrlCache && now - sspUrlCache.cachedAt < URL_CACHE_FALLBACK_MS) {
    return sspUrlCache.urls;
  }
  return urls;
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const id = (url.searchParams.get('id') || '').toLowerCase();

  // Strict allowlist — never act as an open proxy
  if (id === 'kirkland') {
    let img = await fetchImage(KIRKLAND_DIRECT_JPG, 'https://www.kirklandwa.gov/');
    if (!img) {
      const discovered = await discoverKirklandImageUrl();
      if (discovered && discovered !== KIRKLAND_DIRECT_JPG) {
        img = await fetchImage(discovered, 'https://www.kirklandwa.gov/');
      }
    }
    if (!img) {
      img = await fetchImage('https://marinacam.kirklandwa.gov/axis-cgi/jpg/image.cgi', 'https://www.kirklandwa.gov/');
    }
    if (!img) {
      return new Response('Kirkland Marina camera temporarily unavailable', {
        status: 502,
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    return new Response(img.buf, {
      status: 200,
      headers: {
        'Content-Type': img.contentType,
        'Cache-Control': 'public, max-age=30, s-maxage=30',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }

  if (id === 'ssp') {
    const rawEmbed = (url.searchParams.get('e') || '').trim();
    const validEmbed = /^[A-Za-z0-9_-]{4,20}$/.test(rawEmbed) ? rawEmbed : null;
    const usedCache = Boolean(sspUrlCache);
    const candidates = validEmbed
      ? [
          `https://assets1.webcam.io/w/${validEmbed}/latest_hd.jpg`,
          `https://assets1.webcam.io/w/${validEmbed}/latest.jpg`,
        ]
      : await discoverSspImageUrls();
    let img = null;
    for (const candidateUrl of candidates) {
      img = await fetchImage(candidateUrl, 'https://www.sailsandpoint.org/');
      if (img) break;
    }
    if (!img && (usedCache || validEmbed)) {
      const freshCandidates = await discoverSspImageUrls({ forceRefresh: true });
      for (const candidateUrl of freshCandidates) {
        img = await fetchImage(candidateUrl, 'https://www.sailsandpoint.org/');
        if (img) break;
      }
    }
    if (!img) {
      return new Response('Sail Sand Point camera image unavailable', {
        status: 502,
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    return new Response(img.buf, {
      status: 200,
      headers: {
        'Content-Type': img.contentType,
        'Cache-Control': 'public, max-age=30, s-maxage=30',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }

  return new Response('Unknown camera id', { status: 400 });
}
