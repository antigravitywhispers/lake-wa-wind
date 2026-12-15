/**
 * Lake Washington Wind & Gear Engine
 * Tuned for: 185 lb rider, 8 mph foiling baseline, prefers slightly larger / powered-up sails & wings,
 * matched directly to Thomas's personal windsurfing quiver & rigging specs.
 */

export const RIDER_PROFILE = {
  weightLbs: 185,
  foilingBaselineMph: 8,
  style: 'Powered-up (slightly larger sails & wings)',
};

export const QUIVER_SAILS = [
  { size: 3.2, name: '3.2 Northwave', luff: null, mast: '400 RDM', boom: null, boomGear: 'Carbon 130–180' },
  { size: 3.7, name: '3.7 Northwave', luff: null, mast: '400 RDM', boom: null, boomGear: 'Carbon 130–180' },
  { size: 4.2, name: '4.2 Vfree', luff: 391, mast: '400 RDM', boom: 151, boomGear: 'Carbon 130–180 / Skinny 150–200' },
  { size: 4.7, name: '4.7 Northwave', luff: null, mast: '400 RDM', boom: null, boomGear: 'Skinny 150–200' },
  { size: 4.7, name: '4.7 Neil Pryde', luff: 415, mast: '430 RDM (IMCS 21)', boom: 163, boomGear: 'Skinny 150–200' },
  { size: 5.0, name: '5.0 Sailworks Retro', luff: 429, mast: '400 / 430 RDM', boom: 170, boomGear: 'Skinny 150–200' },
  { size: 5.2, name: '5.2 Aerotech', luff: 420, mast: '400 RDM', boom: 167, boomGear: 'Skinny 150–200' },
  { size: 5.6, name: '5.6 Sailworks Syncro', luff: 451, mast: '430 RDM', boom: 182, boomGear: 'Skinny 150–200' },
  { size: 5.9, name: '5.9 Ezzy', luff: 460, mast: '430 RDM', boom: 184, boomGear: 'Skinny 150–200' },
  { size: 6.3, name: '6.3 Goya', luff: 457, mast: '430 RDM', boom: 179, boomGear: 'Skinny 150–200 / Chinook 160–226' },
  { size: 7.0, name: '7.0 Sailworks', luff: 484, mast: '460 SDM', boom: 203, boomGear: 'Chinook Carbon 160–226' },
  { size: 8.0, name: '8.0 Maui', luff: 487, mast: '460 SDM', boom: 208, boomGear: 'Chinook Carbon 160–226' },
  { size: 8.5, name: '8.5 Goya Mark', luff: null, mast: '490 SDM', boom: null, boomGear: 'Chinook Carbon 160–226' },
  { size: 8.5, name: '8.5 Sailworks Retro', luff: 511, mast: '490 SDM', boom: 221, boomGear: 'Chinook 160–226 / North 205–255' },
  { size: 9.0, name: '9.0 Sailworks Retro', luff: 515, mast: '490 SDM', boom: 227, boomGear: 'North 205–255 / LT 180–240' },
  { size: 12.0, name: '12.0 Warp Formula', luff: null, mast: '550 SDM', boom: null, boomGear: 'Carbon Race 245+' },
];

export const QUIVER_BOARDS = [
  { name: 'Starboard Kode 98L', volume: 98, role: 'High-wind bump & jump' },
  { name: 'Dragonfly 115L', volume: 115, role: 'Powered freeride' },
  { name: 'Fanatic Bee 125L', volume: 125, role: 'Medium-wind freeride (24 lb)' },
  { name: 'Fanatic Shark 130L', volume: 130, role: 'All-around lake freeride' },
  { name: 'JP Xcite Ride 145L', volume: 145, role: 'Light-wind freeride (20 lb)' },
  { name: 'Mistral Vfree 150L', volume: 150, role: 'Light-wind big-sail freeride' },
  { name: 'Formula Board', volume: 160, role: 'Ultra-lightwind 9.0–12.0 planing' },
  { name: 'Windsurfer LT', volume: 229, role: 'Sub-planing / longboard cruise' },
  { name: 'Goya Surf Trainer 190L', volume: 190, role: 'Cruising / lightwind' },
  { name: 'Bic Lambada 205L', volume: 205, role: 'Cruising / lightwind' },
];

export function formatSailSpec(sail) {
  if (!sail) return '';
  const parts = [];
  if (sail.luff) parts.push(`Luff ${sail.luff}`);
  if (sail.mast) parts.push(`Mast ${sail.mast}`);
  if (sail.boom) parts.push(`Boom ${sail.boom}`);
  else if (sail.boomGear) parts.push(sail.boomGear);
  return parts.join(' · ');
}

function findSail(name) {
  return QUIVER_SAILS.find((s) => s.name === name) || null;
}

export const MPH_TO_KT = 0.86897624;
export const KT_TO_MPH = 1.15077945;

const COMPASS_16 = [
  'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
  'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW',
];

export function mphToKt(mph) {
  if (mph === null || mph === undefined || Number.isNaN(Number(mph))) return null;
  return Number(mph) * MPH_TO_KT;
}

export function formatSpeed(mph, unit = 'mph', decimals = 0) {
  if (mph === null || mph === undefined || Number.isNaN(Number(mph))) return '—';
  const val = unit === 'kt' ? mphToKt(mph) : Number(mph);
  return decimals > 0 ? val.toFixed(decimals) : String(Math.round(val));
}

export function formatUnitLabel(unit = 'mph') {
  return unit === 'kt' ? 'kt' : 'mph';
}

export function degToCardinal(deg) {
  if (deg === null || deg === undefined || Number.isNaN(Number(deg))) return '—';
  const norm = ((Number(deg) % 360) + 360) % 360;
  return COMPASS_16[Math.round(norm / 22.5) % 16];
}

/**
 * Arrow rotation CSS degrees: meteorological wind direction is FROM which wind blows.
 * An SVG arrow pointing UP (0 deg) rotated by (deg + 180) points in the direction wind is GOING.
 */
export function windFlowRotationDeg(fromDeg) {
  if (fromDeg === null || fromDeg === undefined || Number.isNaN(Number(fromDeg))) return 0;
  return (((Number(fromDeg) + 180) % 360) + 360) % 360;
}

/**
 * Compute effective wind speed blending sustained + gust energy for gear selection.
 */
export function computeEffectiveWindMph(windMph, gustMph = null) {
  if (windMph === null || windMph === undefined || Number.isNaN(Number(windMph))) {
    return gustMph !== null && gustMph !== undefined ? Number(gustMph) * 0.8 : null;
  }
  const w = Number(windMph);
  const g = gustMph !== null && gustMph !== undefined && !Number.isNaN(Number(gustMph))
    ? Number(gustMph)
    : w;
  if (g > w) {
    return Math.round((w + 0.30 * (g - w)) * 10) / 10;
  }
  return Math.round(w * 10) / 10;
}

/**
 * Wind tier & color class anchored to the 8 mph foiling baseline.
 */
export function classifyWindTier(windMph, gustMph = null) {
  const eff = computeEffectiveWindMph(windMph, gustMph);
  if (eff === null) {
    return {
      tier: 'unknown',
      label: 'No Live Wind',
      shortLabel: 'No Data',
      foilable: false,
      colorVar: 'var(--wind-calm)',
    };
  }
  const w = Number(windMph ?? eff);
  const g = Number(gustMph ?? w);

  if (eff < 7.5 && g < 9.5) {
    return {
      tier: 'calm',
      label: 'Below 8 mph Baseline',
      shortLabel: 'Too Light',
      foilable: false,
      colorVar: 'var(--wind-calm)',
    };
  }
  if (w < 8 && (eff >= 7.5 || g >= 9.5)) {
    return {
      tier: 'marginal',
      label: 'Marginal — Gust-Powered',
      shortLabel: 'Marginal',
      foilable: true,
      colorVar: 'var(--wind-baseline)',
    };
  }
  if (eff < 11.5) {
    return {
      tier: 'baseline',
      label: 'Foilable Now (8+ mph)',
      shortLabel: 'Foilable',
      foilable: true,
      colorVar: 'var(--wind-baseline)',
    };
  }
  if (eff < 16) {
    return {
      tier: 'prime',
      label: 'Prime Powered Foiling',
      shortLabel: 'Prime',
      foilable: true,
      colorVar: 'var(--wind-prime)',
    };
  }
  if (eff < 22) {
    return {
      tier: 'lit',
      label: 'Lit — High Power',
      shortLabel: 'Lit',
      foilable: true,
      colorVar: 'var(--wind-lit)',
    };
  }
  return {
    tier: 'storm',
    label: 'Nuking / Storm Wind',
    shortLabel: 'Nuking',
    foilable: true,
    colorVar: 'var(--wind-storm)',
  };
}

/**
 * Exact Quiver Sail, Rigging & Board Recommender calibrated for:
 * - Thomas's personal windsurfing quiver (3.2 Northwave -> 12.0 Warp Formula)
 * - 185 lb rider, 8 mph foiling baseline, prefers slightly larger / powered-up sails
 */
export function recommendGear(windMph, gustMph = null) {
  const eff = computeEffectiveWindMph(windMph, gustMph);
  const w = windMph !== null && windMph !== undefined ? Number(windMph) : eff;
  const g = gustMph !== null && gustMph !== undefined ? Number(gustMph) : w;
  const spread = g !== null && w !== null ? Math.max(0, Math.round((g - w) * 10) / 10) : 0;

  if (eff === null) {
    return {
      foilable: false,
      effectiveMph: null,
      windfoilSail: '—',
      windfoilSpec: '',
      windsurfFin: '—',
      windsurfSpec: '',
      boardPick: '—',
      wingSize: '—',
      riggingNote: 'Waiting for live on-lake sensor data.',
      gustSpreadMph: 0,
    };
  }

  let rec;
  if (eff < 7.5 && g < 9.5) {
    const finSail = findSail('12.0 Warp Formula');
    rec = {
      foilable: false,
      windfoilSail: 'Wait (< 8 mph)',
      windfoilSpec: 'Watch for 8+ mph fill-in',
      windsurfFin: 'Windsurfer LT',
      windsurfSpec: 'Or Formula + 12.0 Warp in gusts',
      boardPick: 'Windsurfer LT / Formula',
      wingSize: 'Wait (< 8 mph)',
      riggingNote: `Below your 8 mph foiling baseline. Longboard cruise on the Windsurfer LT, or wait for gusts. (${formatSailSpec(finSail)})`,
    };
  } else if (eff < 10.0) {
    const foilSail = findSail('8.0 Maui');
    const finSail = findSail('12.0 Warp Formula');
    rec = {
      foilable: true,
      windfoilSail: foilSail.name,
      windfoilSpec: `${formatSailSpec(foilSail)} · alt: 7.0 Sailworks`,
      windsurfFin: '12.0 Warp / 9.0 Retro',
      windsurfSpec: `Formula · ${formatSailSpec(finSail)}`,
      boardPick: 'Formula / JP Xcite 145L',
      wingSize: '7.0 – 8.0 m²',
      riggingNote: 'Light-wind 8 mph baseline: rig the 8.0 Maui on foil for powered early lift at 185 lbs, or Formula + 12.0 Warp / 9.0 Retro on fin.',
    };
  } else if (eff < 13.0) {
    const foilSail = findSail('7.0 Sailworks');
    const finSail = findSail('8.5 Sailworks Retro');
    rec = {
      foilable: true,
      windfoilSail: foilSail.name,
      windfoilSpec: `${formatSailSpec(foilSail)} · alt: 8.0 Maui`,
      windsurfFin: finSail.name,
      windsurfSpec: `${formatSailSpec(finSail)} · alt: 8.5 Goya Mark`,
      boardPick: 'JP Xcite 145L / Vfree 150L',
      wingSize: '6.0 – 6.8 m²',
      riggingNote: 'Powered foiling on the 7.0 Sailworks (460 SDM, Chinook 160–226). For fin planing, rig 8.5 Retro or 9.0 Retro on JP 145L / Formula.',
    };
  } else if (eff < 16.0) {
    const foilSail = findSail('6.3 Goya');
    const finSail = findSail('8.0 Maui');
    rec = {
      foilable: true,
      windfoilSail: foilSail.name,
      windfoilSpec: `${formatSailSpec(foilSail)} · alt: 7.0 Sailworks`,
      windsurfFin: finSail.name,
      windsurfSpec: `${formatSailSpec(finSail)} · alt: 8.5 Goya Mark`,
      boardPick: 'JP Xcite 145L / Shark 130L',
      wingSize: '5.5 – 6.0 m²',
      riggingNote: 'Sweet-spot powered Lake WA session: 6.3 Goya (430 RDM, skinny boom) on foil, or powered fin blasting with the 8.0 Maui on JP 145L / Shark 130L.',
    };
  } else if (eff < 19.5) {
    const foilSail = findSail('5.9 Ezzy');
    const finSail = findSail('7.0 Sailworks');
    rec = {
      foilable: true,
      windfoilSail: foilSail.name,
      windfoilSpec: `${formatSailSpec(foilSail)} · alt: 5.6 Syncro`,
      windsurfFin: finSail.name,
      windsurfSpec: `${formatSailSpec(finSail)} · alt: 6.3 Goya`,
      boardPick: 'Shark 130L / Bee 125L',
      wingSize: '4.8 – 5.5 m²',
      riggingNote: 'Lit powered session: 5.9 Ezzy or 5.6 Syncro on foil (430 RDM), or 7.0 Sailworks on Shark 130L / Bee 125L.',
    };
  } else if (eff < 23.5) {
    const foilSail = findSail('5.0 Sailworks Retro');
    const finSail = findSail('6.3 Goya');
    rec = {
      foilable: true,
      windfoilSail: foilSail.name,
      windfoilSpec: `${formatSailSpec(foilSail)} · alt: 5.2 Aerotech`,
      windsurfFin: finSail.name,
      windsurfSpec: `${formatSailSpec(finSail)} · alt: 5.9 Ezzy`,
      boardPick: 'Dragonfly 115L / Bee 125L',
      wingSize: '4.2 – 4.8 m²',
      riggingNote: 'High-power Lake WA chop: 5.0 Retro / 5.2 Aerotech on foil, or 6.3 Goya / 5.9 Ezzy on the Dragonfly 115L.',
    };
  } else if (eff < 28.0) {
    const foilSail = findSail('4.7 Neil Pryde');
    const finSail = findSail('5.6 Sailworks Syncro');
    rec = {
      foilable: true,
      windfoilSail: foilSail.name,
      windfoilSpec: `${formatSailSpec(foilSail)} · alt: 4.7 Northwave`,
      windsurfFin: finSail.name,
      windsurfSpec: `${formatSailSpec(finSail)} · alt: 5.2 Aerotech`,
      boardPick: 'Starboard Kode 98L / Dragonfly 115L',
      wingSize: '3.8 – 4.2 m²',
      riggingNote: 'Strong gusty bump & jump: 4.7 Neil Pryde / Northwave on foil, or 5.6 Syncro / 5.2 Aerotech on the Starboard Kode 98L.',
    };
  } else {
    const foilSail = findSail('4.2 Vfree');
    const finSail = findSail('4.7 Neil Pryde');
    rec = {
      foilable: true,
      windfoilSail: foilSail.name,
      windfoilSpec: `${formatSailSpec(foilSail)} · alt: 3.7 Northwave`,
      windsurfFin: finSail.name,
      windsurfSpec: `${formatSailSpec(finSail)} · alt: 4.2 Vfree`,
      boardPick: 'Starboard Kode 98L',
      wingSize: '3.5 – 3.8 m²',
      riggingNote: 'Nuking Lake WA storm wind & steep fetch chop: 4.2 Vfree / 3.7 Northwave on foil, or 4.7 / 4.2 on Starboard Kode 98L.',
    };
  }

  let gustNote = '';
  if (spread >= 7) {
    gustNote = ` Gusty (+${Math.round(spread)} mph spread): rig to fly lulls, ease out in puffs.`;
  } else if (spread >= 4) {
    gustNote = ` Moderate puffs (+${Math.round(spread)} mph spread).`;
  }

  return {
    ...rec,
    effectiveMph: eff,
    gustSpreadMph: spread,
    riggingNote: `${rec.riggingNote}${gustNote}`,
  };
}

/**
 * Lake Washington Launch Advisor based on wind direction (degrees FROM).
 */
export function recommendLaunch(dirDeg) {
  if (dirDeg === null || dirDeg === undefined || Number.isNaN(Number(dirDeg))) {
    return {
      fetchLabel: 'Variable / Unknown Direction',
      primaryLaunches: ['Magnuson Park', 'Kirkland Marina'],
      note: 'Check live webcams for wind lines and whitecaps across the lake.',
    };
  }
  const d = ((Number(dirDeg) % 360) + 360) % 360;
  if (d >= 135 && d <= 235) {
    return {
      fetchLabel: 'Southerly Fetch (Long N–S Run)',
      primaryLaunches: ['Magnuson South Point', 'Newcastle Beach', 'Kirkland Marina'],
      note: 'Classic Seattle S/SW wind. Magnuson South Point gets clean exposure; Sail Sand Point bay is shadowed in strong Southerlies.',
    };
  }
  if (d >= 315 || d <= 45) {
    return {
      fetchLabel: 'Northerly Fetch (Clean Down-Lake)',
      primaryLaunches: ['Sail Sand Point', 'Waverly Park', 'O.O. Denny'],
      note: 'Clean Northerly funnel down Lake Washington. Sail Sand Point & Eastside Kirkland launches work great.',
    };
  }
  if (d > 235 && d < 315) {
    return {
      fetchLabel: 'Cross-Lake Westerly',
      primaryLaunches: ['Kirkland Marina', 'Waverly Park', 'Newcastle Beach'],
      note: 'Puffy off Seattle hills on the west shore — Eastside launches catch steadier cross-lake wind.',
    };
  }
  return {
    fetchLabel: 'Cross-Lake Easterly',
    primaryLaunches: ['Sail Sand Point', 'Magnuson South Point', 'Matthews Beach'],
    note: 'Offshore on the Eastside — West shore parks (Magnuson / Sand Point) get the cleanest fetch.',
  };
}

/**
 * Wetsuit recommendation based on King County Buoy surface water temp (°F).
 */
export function recommendWetsuit(waterTempF) {
  if (waterTempF === null || waterTempF === undefined || Number.isNaN(Number(waterTempF))) {
    return null;
  }
  const t = Number(waterTempF);
  if (t < 48) return `${Math.round(t)}°F water · 5/4 hooded + booties & gloves`;
  if (t < 55) return `${Math.round(t)}°F water · 5/4 or 4/3 + booties`;
  if (t < 62) return `${Math.round(t)}°F water · 4/3 fullsuit`;
  if (t < 68) return `${Math.round(t)}°F water · 3/2 fullsuit`;
  return `${Math.round(t)}°F water · Shorty / springsuit or boardshorts`;
}

/**
 * Choose the best primary live wind reading for Lake Washington from available stations.
 * Prioritizes on-water / shoreline sensors: Buoy -> Sail Sand Point -> SR-520/I-90 Bridge -> KRNT.
 */
export function selectPrimaryReading({ buoy, ssp, wsdotStations = [], areaStations = [] }) {
  const candidates = [];

  if (buoy?.ok && buoy.latest?.windMph != null) {
    candidates.push({
      priority: 1,
      name: 'Lake WA Buoy (Mid-Lake)',
      shortName: 'Lake Buoy',
      windMph: buoy.latest.windMph,
      gustMph: buoy.latest.gustMph ?? null,
      dirDeg: buoy.latest.dirDeg ?? null,
      dirCardinal: buoy.latest.dirCardinal || degToCardinal(buoy.latest.dirDeg),
      airTempF: buoy.latest.airTempF ?? null,
      waterTempF: buoy.waterTempF ?? null,
      timestamp: buoy.latest.time || buoy.fetchedAt,
    });
  }

  if (ssp?.ok && ssp.windMph != null) {
    candidates.push({
      priority: 2,
      name: 'Sail Sand Point',
      shortName: 'Sail Sand Point',
      windMph: ssp.windMph,
      gustMph: ssp.gustMph ?? null,
      dirDeg: ssp.dirDeg ?? null,
      dirCardinal: ssp.dirCardinal || degToCardinal(ssp.dirDeg),
      airTempF: ssp.airTempF ?? null,
      waterTempF: buoy?.waterTempF ?? null,
      timestamp: ssp.fetchedAt,
    });
  }

  const bridge = wsdotStations.find((s) => s.isBridge && s.windMph != null);
  if (bridge) {
    candidates.push({
      priority: 3,
      name: bridge.name,
      shortName: 'Bridge Sensor',
      windMph: bridge.windMph,
      gustMph: bridge.gustMph ?? null,
      dirDeg: bridge.dirDeg ?? null,
      dirCardinal: bridge.dirCardinal || degToCardinal(bridge.dirDeg),
      airTempF: bridge.airTempF ?? null,
      waterTempF: buoy?.waterTempF ?? null,
      timestamp: bridge.timestamp,
    });
  }

  const renton = areaStations.find((s) => s.id === 'KRNT' && s.windMph != null) ||
    areaStations.find((s) => s.windMph != null);
  if (renton) {
    candidates.push({
      priority: 4,
      name: renton.name,
      shortName: renton.id,
      windMph: renton.windMph,
      gustMph: renton.gustMph ?? null,
      dirDeg: renton.dirDeg ?? null,
      dirCardinal: renton.dirCardinal || degToCardinal(renton.dirDeg),
      airTempF: renton.airTempF ?? null,
      waterTempF: buoy?.waterTempF ?? null,
      timestamp: renton.timestamp,
    });
  }

  candidates.sort((a, b) => a.priority - b.priority);
  return candidates[0] || null;
}

/**
 * Scan multi-model forecast consensus for upcoming foilable windows (>= 8 mph baseline).
 */
export function findFoilingWindows(models = [], maxHoursAhead = 48) {
  if (!models.length) return [];
  const baseModel = models.find((m) => m.points?.length > 0);
  if (!baseModel) return [];

  const now = Date.now();
  const byTime = new Map();

  for (const model of models) {
    for (const pt of model.points || []) {
      const ts = Date.parse(pt.time);
      if (Number.isNaN(ts)) continue;
      if (ts < now - 3600_000 || ts > now + maxHoursAhead * 3600_000) continue;
      if (!byTime.has(pt.time)) {
        byTime.set(pt.time, { time: pt.time, ts, winds: [], gusts: [], dirs: [] });
      }
      const bucket = byTime.get(pt.time);
      if (pt.windMph != null) bucket.winds.push(pt.windMph);
      if (pt.gustMph != null) bucket.gusts.push(pt.gustMph);
      if (pt.dirDeg != null) bucket.dirs.push(pt.dirDeg);
    }
  }

  const timeline = [...byTime.values()]
    .sort((a, b) => a.ts - b.ts)
    .map((b) => {
      const avgWind = b.winds.length ? b.winds.reduce((s, v) => s + v, 0) / b.winds.length : 0;
      const maxWind = b.winds.length ? Math.max(...b.winds) : 0;
      const avgGust = b.gusts.length ? b.gusts.reduce((s, v) => s + v, 0) / b.gusts.length : avgWind;
      let dirDeg = null;
      if (b.dirs.length) {
        const sinSum = b.dirs.reduce((s, d) => s + Math.sin((d * Math.PI) / 180), 0);
        const cosSum = b.dirs.reduce((s, d) => s + Math.cos((d * Math.PI) / 180), 0);
        dirDeg = ((Math.atan2(sinSum, cosSum) * 180) / Math.PI + 360) % 360;
      }
      const eff = computeEffectiveWindMph(avgWind, avgGust);
      const isFoilable = eff >= RIDER_PROFILE.foilingBaselineMph || maxWind >= 9;
      return {
        time: b.time,
        ts: b.ts,
        avgWind: Math.round(avgWind * 10) / 10,
        maxWind: Math.round(maxWind * 10) / 10,
        avgGust: Math.round(avgGust * 10) / 10,
        dirDeg,
        isFoilable,
      };
    });

  const windows = [];
  let current = null;
  for (const pt of timeline) {
    if (pt.isFoilable) {
      if (!current) {
        current = {
          start: pt.time,
          end: pt.time,
          peakTime: pt.time,
          peakWindMph: pt.avgWind,
          peakGustMph: pt.avgGust,
          dominantDirDeg: pt.dirDeg,
          hours: 1,
        };
      } else {
        current.end = pt.time;
        current.hours += 1;
        if (pt.avgWind > current.peakWindMph) {
          current.peakTime = pt.time;
          current.peakWindMph = pt.avgWind;
          current.peakGustMph = pt.avgGust;
          current.dominantDirDeg = pt.dirDeg;
        }
      }
    } else if (current) {
      windows.push(current);
      current = null;
    }
  }
  if (current) windows.push(current);

  return windows.slice(0, 4);
}
