/**
 * Shared utilities for Lake Washington Wind Cloudflare Pages Functions.
 */

export const USER_AGENT = 'LakeWAWind/1.0 (https://wind.thomasmanning.dev)';

export function jsonResponse(data, { status = 200, maxAge = 120 } = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': `public, max-age=${maxAge}, s-maxage=${maxAge}`,
      'Access-Control-Allow-Origin': '*',
    },
  });
}

export async function fetchWithTimeout(url, options = {}, timeoutMs = 8500) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers = new Headers(options.headers || {});
    if (!headers.has('User-Agent')) {
      headers.set('User-Agent', USER_AGENT);
    }
    return await fetch(url, {
      ...options,
      headers,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(id);
  }
}

const CARDINAL_TO_DEG = {
  N: 0,
  NNE: 22.5,
  NE: 45,
  ENE: 67.5,
  E: 90,
  ESE: 112.5,
  SE: 135,
  SSE: 157.5,
  S: 180,
  SSW: 202.5,
  SW: 225,
  WSW: 247.5,
  W: 270,
  WNW: 292.5,
  NW: 315,
  NNW: 337.5,
};

const COMPASS_16 = [
  'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
  'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW',
];

export function cardinalToDeg(cardinal) {
  if (!cardinal) return null;
  const key = String(cardinal).trim().toUpperCase();
  return Object.prototype.hasOwnProperty.call(CARDINAL_TO_DEG, key)
    ? CARDINAL_TO_DEG[key]
    : null;
}

export function degToCardinal(deg) {
  if (deg === null || deg === undefined || Number.isNaN(Number(deg))) return null;
  const normalized = ((Number(deg) % 360) + 360) % 360;
  return COMPASS_16[Math.round(normalized / 22.5) % 16];
}

export function toNumber(val) {
  if (val === null || val === undefined || val === '') return null;
  const cleaned = String(val).replace(/[^\d.-]/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function msToMph(ms) {
  return ms === null ? null : Math.round(ms * 2.236936 * 10) / 10;
}

export function kmhToMph(kmh) {
  return kmh === null ? null : Math.round(kmh * 0.621371 * 10) / 10;
}

export function ktToMph(kt) {
  return kt === null ? null : Math.round(kt * 1.150779 * 10) / 10;
}

export function cToF(c) {
  return c === null ? null : Math.round((c * 9 / 5 + 32) * 10) / 10;
}
