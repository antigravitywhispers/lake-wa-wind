import { fetchWithTimeout } from './_lib.js';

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

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const id = (url.searchParams.get('id') || '').toLowerCase();

  // Strict allowlist — never act as an open proxy
  if (id === 'kirkland') {
    let img = await fetchImage(KIRKLAND_DIRECT_JPG, 'https://www.kirklandwa.gov/');
    if (!img) {
      // Try Axis standard snapshot path & discovered page image URL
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

  return new Response('Unknown camera id', { status: 400 });
}
