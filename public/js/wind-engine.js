/**
 * Lake Washington Wind & Gear Engine
 * Tuned for: 185 lb rider, 8 mph wingfoiling baseline, prefers slightly larger / powered-up wings & sails,
 * matched directly to Thomas's personal wingfoil (5m, 6m, 8m) & windsurfing quiver.
 */

export const RIDER_PROFILE = {
  weightLbs: 185,
  foilingBaselineMph: 8,
  style: 'Powered-up (slightly larger wings & sails)',
};

export const QUIVER_WINGS = [
  { id: 'wing-5m', size: 5.0, name: '5m Wing', windRangeMph: '18+ mph', role: 'Lit & high-wind Lake WA wingfoiling', comparableSailMin: 4.7, comparableSailMax: 6.3 },
  { id: 'wing-6m', size: 6.0, name: '6m Wing', windRangeMph: '12–18 mph', role: 'Daily-driver powered wing', comparableSailMin: 6.3, comparableSailMax: 8.5 },
  { id: 'wing-8m', size: 8.0, name: '8m Wing', windRangeMph: '8–12 mph', role: 'Light-wind 8 mph baseline lift', comparableSailMin: 8.5, comparableSailMax: 12.0 },
];

export const QUIVER_MASTS = [
  { id: '400-rdm', name: '400 RDM', lengthCm: 400, diameter: 'RDM', notes: 'Small / high-wind sails (3.2–5.2)' },
  { id: '430-rdm', name: '430 RDM', lengthCm: 430, diameter: 'RDM', notes: 'IMCS 21 · daily Lake WA RDM sails (4.7–6.3)' },
  { id: '460-sdm', name: '460 SDM', lengthCm: 460, diameter: 'SDM', notes: 'Powered freeride sails (7.0–8.0)' },
  { id: '490-sdm', name: '490 SDM', lengthCm: 490, diameter: 'SDM', notes: 'Light-wind big freeride sails (8.5–9.0)' },
  { id: '550-sdm', name: '550 SDM', lengthCm: 550, diameter: 'SDM', notes: 'Ultra-lightwind Formula sail (12.0)' },
];

export const QUIVER_BOOMS = [
  { id: 'carbon-130-180', name: 'Carbon 130–180', minCm: 130, maxCm: 180, notes: 'Small sails (3.2–4.2)' },
  { id: 'skinny-150-200', name: 'Skinny 150–200', minCm: 150, maxCm: 200, notes: 'Daily RDM quiver (4.2–6.3)' },
  { id: 'chinook-160-226', name: 'Chinook Carbon 160–226', minCm: 160, maxCm: 226, notes: 'Mid-to-large freeride (6.3–8.5)' },
  { id: 'north-205-255', name: 'North 205–255', minCm: 205, maxCm: 255, notes: 'Big freeride sails (8.5–9.0)' },
  { id: 'lt-180-240', name: 'LT 180–240', minCm: 180, maxCm: 240, notes: 'Windsurfer LT & 9.0 Retro' },
  { id: 'carbon-race-245', name: 'Carbon Race 245+', minCm: 245, maxCm: 295, notes: 'Formula 12.0 race boom' },
];

export const QUIVER_SAILS = [
  { id: '3.2-northwave', size: 3.2, name: '3.2 Northwave', luff: null, mast: '400 RDM', mastIds: ['400-rdm'], boom: null, boomGear: 'Carbon 130–180', boomIds: ['carbon-130-180'], windRangeMph: '32+ mph' },
  { id: '3.7-northwave', size: 3.7, name: '3.7 Northwave', luff: null, mast: '400 RDM', mastIds: ['400-rdm'], boom: null, boomGear: 'Carbon 130–180', boomIds: ['carbon-130-180'], windRangeMph: '29–36 mph' },
  { id: '4.2-vfree', size: 4.2, name: '4.2 Vfree', luff: 391, mast: '400 RDM', mastIds: ['400-rdm'], boom: 151, boomGear: 'Carbon 130–180 / Skinny 150–200', boomIds: ['carbon-130-180', 'skinny-150-200'], windRangeMph: '26–33 mph' },
  { id: '4.7-northwave', size: 4.7, name: '4.7 Northwave', luff: null, mast: '400 RDM', mastIds: ['400-rdm'], boom: null, boomGear: 'Skinny 150–200', boomIds: ['skinny-150-200'], windRangeMph: '24–30 mph' },
  { id: '4.7-neil-pryde', size: 4.7, name: '4.7 Neil Pryde', luff: 415, mast: '430 RDM (IMCS 21)', mastIds: ['430-rdm'], boom: 163, boomGear: 'Skinny 150–200', boomIds: ['skinny-150-200'], windRangeMph: '24–30 mph' },
  { id: '5.0-sailworks-retro', size: 5.0, name: '5.0 Sailworks Retro', luff: 429, mast: '400 / 430 RDM', mastIds: ['400-rdm', '430-rdm'], boom: 170, boomGear: 'Skinny 150–200', boomIds: ['skinny-150-200'], windRangeMph: '22–28 mph' },
  { id: '5.2-aerotech', size: 5.2, name: '5.2 Aerotech', luff: 420, mast: '400 RDM', mastIds: ['400-rdm'], boom: 167, boomGear: 'Skinny 150–200', boomIds: ['skinny-150-200'], windRangeMph: '21–27 mph' },
  { id: '5.6-sailworks-syncro', size: 5.6, name: '5.6 Sailworks Syncro', luff: 451, mast: '430 RDM', mastIds: ['430-rdm'], boom: 182, boomGear: 'Skinny 150–200', boomIds: ['skinny-150-200'], windRangeMph: '19–26 mph' },
  { id: '5.9-ezzy', size: 5.9, name: '5.9 Ezzy', luff: 460, mast: '430 RDM', mastIds: ['430-rdm'], boom: 184, boomGear: 'Skinny 150–200', boomIds: ['skinny-150-200'], windRangeMph: '18–24 mph' },
  { id: '6.3-goya', size: 6.3, name: '6.3 Goya', luff: 457, mast: '430 RDM', mastIds: ['430-rdm'], boom: 179, boomGear: 'Skinny 150–200 / Chinook 160–226', boomIds: ['skinny-150-200', 'chinook-160-226'], windRangeMph: '16–22 mph' },
  { id: '7.0-sailworks', size: 7.0, name: '7.0 Sailworks', luff: 484, mast: '460 SDM', mastIds: ['460-sdm'], boom: 203, boomGear: 'Chinook Carbon 160–226', boomIds: ['chinook-160-226'], windRangeMph: '14–20 mph' },
  { id: '8.0-maui', size: 8.0, name: '8.0 Maui', luff: 487, mast: '460 SDM', mastIds: ['460-sdm'], boom: 208, boomGear: 'Chinook Carbon 160–226', boomIds: ['chinook-160-226'], windRangeMph: '12–17 mph' },
  { id: '8.5-goya-mark', size: 8.5, name: '8.5 Goya Mark', luff: null, mast: '490 SDM', mastIds: ['490-sdm'], boom: null, boomGear: 'Chinook Carbon 160–226', boomIds: ['chinook-160-226'], windRangeMph: '11–16 mph' },
  { id: '8.5-sailworks-retro', size: 8.5, name: '8.5 Sailworks Retro', luff: 511, mast: '490 SDM', mastIds: ['490-sdm'], boom: 221, boomGear: 'Chinook 160–226 / North 205–255', boomIds: ['chinook-160-226', 'north-205-255'], windRangeMph: '10–15 mph' },
  { id: '9.0-sailworks-retro', size: 9.0, name: '9.0 Sailworks Retro', luff: 515, mast: '490 SDM', mastIds: ['490-sdm'], boom: 227, boomGear: 'North 205–255 / LT 180–240', boomIds: ['north-205-255', 'lt-180-240'], windRangeMph: '9–14 mph' },
  { id: '12.0-warp-formula', size: 12.0, name: '12.0 Warp Formula', luff: null, mast: '550 SDM', mastIds: ['550-sdm'], boom: null, boomGear: 'Carbon Race 245+', boomIds: ['carbon-race-245'], windRangeMph: '7–12 mph' },
];

export const QUIVER_BOARDS = [
  { id: 'dragonfly-115', name: 'Dragonfly 115L', volume: 115, discipline: 'wingfoil', role: 'Wingfoil · powered & daily driver', wingIds: ['wing-5m', 'wing-6m', 'wing-8m'], idealWingIds: ['wing-5m', 'wing-6m'] },
  { id: 'bee-125', name: 'Fanatic Bee 125L', volume: 125, discipline: 'wingfoil', role: 'Wingfoil · light-to-medium wind (24 lb)', wingIds: ['wing-5m', 'wing-6m', 'wing-8m'], idealWingIds: ['wing-6m', 'wing-8m'] },
  { id: 'kode-98', name: 'Starboard Kode 98L', volume: 98, discipline: 'windsurf', role: 'High-wind bump & jump', minSail: 3.2, maxSail: 6.3, idealMinSail: 4.2, idealMaxSail: 5.9 },
  { id: 'shark-130', name: 'Fanatic Shark 130L', volume: 130, discipline: 'windsurf', role: 'All-around lake freeride', minSail: 5.6, maxSail: 8.5, idealMinSail: 6.3, idealMaxSail: 8.0 },
  { id: 'xcite-145', name: 'JP Xcite Ride 145L', volume: 145, discipline: 'windsurf', role: 'Light-wind freeride (20 lb)', minSail: 6.3, maxSail: 9.0, idealMinSail: 7.0, idealMaxSail: 8.5 },
  { id: 'vfree-150', name: 'Mistral Vfree 150L', volume: 150, discipline: 'windsurf', role: 'Light-wind big-sail freeride', minSail: 7.0, maxSail: 9.0, idealMinSail: 7.5, idealMaxSail: 9.0 },
  { id: 'formula-160', name: 'Formula Board', volume: 160, discipline: 'windsurf', role: 'Ultra-lightwind 9.0–12.0 planing', minSail: 8.5, maxSail: 12.0, idealMinSail: 9.0, idealMaxSail: 12.0 },
  { id: 'windsurfer-lt', name: 'Windsurfer LT', volume: 229, discipline: 'windsurf', role: 'Sub-planing / longboard cruise', minSail: 4.2, maxSail: 9.0, idealMinSail: 5.0, idealMaxSail: 7.0 },
  { id: 'surf-trainer-190', name: 'Goya Surf Trainer 190L', volume: 190, discipline: 'windsurf', role: 'Cruising / lightwind', minSail: 3.2, maxSail: 7.0, idealMinSail: 3.7, idealMaxSail: 5.9 },
  { id: 'lambada-205', name: 'Bic Lambada 205L', volume: 205, discipline: 'windsurf', role: 'Cruising / lightwind', minSail: 3.2, maxSail: 7.0, idealMinSail: 3.7, idealMaxSail: 5.9 },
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
export const MPH_TO_KPH = 1.609344;

const COMPASS_16 = [
  'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
  'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW',
];

export function mphToKt(mph) {
  if (mph === null || mph === undefined || Number.isNaN(Number(mph))) return null;
  return Number(mph) * MPH_TO_KT;
}

export function mphToKph(mph) {
  if (mph === null || mph === undefined || Number.isNaN(Number(mph))) return null;
  return Number(mph) * MPH_TO_KPH;
}

export function formatSpeed(mph, unit = 'mph', decimals = 0) {
  if (mph === null || mph === undefined || Number.isNaN(Number(mph))) return '—';
  let val = Number(mph);
  if (unit === 'kt') val = mphToKt(mph);
  else if (unit === 'kph') val = mphToKph(mph);
  return decimals > 0 ? val.toFixed(decimals) : String(Math.round(val));
}

export function formatUnitLabel(unit = 'mph') {
  if (unit === 'kt') return 'kt';
  if (unit === 'kph') return 'kph';
  return 'mph';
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
 * Wind tier & color class anchored to the 8 mph wingfoiling baseline.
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
      label: 'Wingable Now (8+ mph)',
      shortLabel: 'Foilable',
      foilable: true,
      colorVar: 'var(--wind-baseline)',
    };
  }
  if (eff < 16) {
    return {
      tier: 'prime',
      label: 'Prime Wing & Windsurf',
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
 * Exact Quiver Wing & Windsurf Recommender calibrated for:
 * - Thomas's wingfoil quiver: 5m, 6m, 8m wings
 * - Thomas's windsurfing quiver: 3.2 Northwave -> 12.0 Warp Formula + 10 boards
 * - 185 lb rider, 8 mph wingfoiling baseline, prefers slightly larger / powered-up gear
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
      wingSize: '—',
      wingSpec: '',
      wingBoardPick: '—',
      windsurfSail: '—',
      windsurfSpec: '',
      boardPick: '—',
      riggingNote: 'Waiting for live on-lake sensor data.',
      gustSpreadMph: 0,
    };
  }

  let rec;
  if (eff < 7.5 && g < 9.5) {
    const finSail = findSail('12.0 Warp Formula');
    rec = {
      foilable: false,
      wingSize: 'Wait (< 8 mph)',
      wingSpec: '8m Wing ready at 8+ mph',
      wingBoardPick: 'Fanatic Bee 125L',
      windsurfSail: 'Windsurfer LT',
      windsurfSpec: `Longboard cruise · or 12.0 Warp in gusts (${formatSailSpec(finSail)})`,
      boardPick: 'Windsurfer LT / Formula',
      riggingNote: 'Below your 8 mph winging baseline. Longboard cruise on the Windsurfer LT, or wait for 8+ mph gusts to pump the 8m Wing on the Fanatic Bee 125L.',
    };
  } else if (eff < 10.5) {
    const finSail = findSail('12.0 Warp Formula');
    rec = {
      foilable: true,
      wingSize: '8m Wing',
      wingSpec: '8–12 mph · light-wind lift',
      wingBoardPick: 'Fanatic Bee 125L',
      windsurfSail: '12.0 Warp / 9.0 Retro',
      windsurfSpec: `${formatSailSpec(finSail)} · alt: 9.0 Retro (Luff 515)`,
      boardPick: 'Formula Board / Windsurfer LT',
      riggingNote: 'Light-wind 8 mph baseline: pump up onto foil with the 8m Wing + Fanatic Bee 125L, or break out the Formula + 12.0 Warp / 9.0 Retro for windsurfing.',
    };
  } else if (eff < 13.0) {
    const finSail = findSail('8.5 Sailworks Retro');
    rec = {
      foilable: true,
      wingSize: '8m Wing',
      wingSpec: 'Powered light-wind · alt: 6m in puffs',
      wingBoardPick: 'Fanatic Bee 125L / Dragonfly 115L',
      windsurfSail: finSail.name,
      windsurfSpec: `${formatSailSpec(finSail)} · alt: 9.0 Retro / 8.5 Goya`,
      boardPick: 'JP Xcite 145L / Vfree 150L',
      riggingNote: 'Powered 8m Wing session on Bee 125L / Dragonfly 115L (or 6m in puffs), or planing windsurf on the 8.5 Retro / 9.0 Retro with JP 145L or Formula.',
    };
  } else if (eff < 16.5) {
    const finSail = findSail('8.0 Maui');
    rec = {
      foilable: true,
      wingSize: '6m Wing',
      wingSpec: '12–18 mph · powered sweet spot',
      wingBoardPick: 'Dragonfly 115L / Fanatic Bee 125L',
      windsurfSail: finSail.name,
      windsurfSpec: `${formatSailSpec(finSail)} · alt: 8.5 Goya Mark`,
      boardPick: 'JP Xcite 145L / Shark 130L',
      riggingNote: 'Sweet-spot Lake WA conditions: 6m Wing on Dragonfly 115L / Bee 125L, or blasting windsurf with the 8.0 Maui (460 SDM) on JP 145L / Shark 130L.',
    };
  } else if (eff < 20.0) {
    const finSail = findSail('7.0 Sailworks');
    rec = {
      foilable: true,
      wingSize: '6m Wing',
      wingSpec: 'Lit powered · alt: 5m in gusts',
      wingBoardPick: 'Dragonfly 115L',
      windsurfSail: finSail.name,
      windsurfSpec: `${formatSailSpec(finSail)} · alt: 6.3 Goya`,
      boardPick: 'Shark 130L / JP Xcite 145L',
      riggingNote: 'Lit Lake WA session: 6m Wing (or 5m in big gusts) on the Dragonfly 115L; windsurf with the 7.0 Sailworks on Shark 130L / JP Xcite 145L.',
    };
  } else if (eff < 24.0) {
    const finSail = findSail('6.3 Goya');
    rec = {
      foilable: true,
      wingSize: '5m Wing',
      wingSpec: '18+ mph · high-power chop',
      wingBoardPick: 'Dragonfly 115L',
      windsurfSail: finSail.name,
      windsurfSpec: `${formatSailSpec(finSail)} · alt: 5.9 Ezzy`,
      boardPick: 'Shark 130L / Starboard Kode 98L',
      riggingNote: 'High-power Lake WA chop: 5m Wing on Dragonfly 115L, or windsurf with the 6.3 Goya / 5.9 Ezzy (430 RDM) on Shark 130L or Starboard Kode 98L.',
    };
  } else if (eff < 28.0) {
    const finSail = findSail('5.6 Sailworks Syncro');
    rec = {
      foilable: true,
      wingSize: '5m Wing',
      wingSpec: 'Fully lit · watch gusts',
      wingBoardPick: 'Dragonfly 115L',
      windsurfSail: finSail.name,
      windsurfSpec: `${formatSailSpec(finSail)} · alt: 5.2 Aerotech`,
      boardPick: 'Starboard Kode 98L',
      riggingNote: 'Strong gusty bump & jump: 5m Wing + Dragonfly 115L fully lit, or windsurf with the 5.6 Syncro / 5.2 Aerotech on the Starboard Kode 98L.',
    };
  } else {
    const finSail = findSail('4.7 Neil Pryde');
    rec = {
      foilable: true,
      wingSize: '5m Wing (Top End)',
      wingSpec: 'Overpowered on 5m · steep fetch chop',
      wingBoardPick: 'Dragonfly 115L',
      windsurfSail: finSail.name,
      windsurfSpec: `${formatSailSpec(finSail)} · alt: 4.2 Vfree`,
      boardPick: 'Starboard Kode 98L',
      riggingNote: 'Nuking Lake WA storm wind: top end of the 5m Wing + Dragonfly 115L, or windsurf with the 4.7 Neil Pryde / 4.2 Vfree on Starboard Kode 98L.',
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
 * Prioritizes fresh on-water/shoreline sensors: Sail Sand Point (KWASEATT232) -> SR-520/I-90 Bridge -> Lake WA Buoy -> KRNT.
 * Non-stale readings are preferred over expired/stale readings so the hero card stays current.
 * If the primary sensor omits gusts, falls back to the highest-priority nearby sensor whose gusts >= primary wind.
 */
export function selectPrimaryReading({ buoy, ssp, wsdotStations = [], areaStations = [], nowMs = Date.now() }) {
  const candidates = [];

  if (ssp?.ok && ssp.windMph != null) {
    candidates.push({
      priority: 1,
      sourceType: 'ssp',
      name: 'Sail Sand Point',
      shortName: 'SSP',
      windMph: ssp.windMph,
      gustMph: ssp.gustMph ?? null,
      dirDeg: ssp.dirDeg ?? null,
      dirCardinal: ssp.dirCardinal || degToCardinal(ssp.dirDeg),
      airTempF: ssp.airTempF ?? null,
      waterTempF: buoy?.waterTempF ?? null,
      timestamp: ssp.timestamp || ssp.fetchedAt,
    });
  }

  const bridge = wsdotStations.find((s) => s.isBridge && s.windMph != null);
  if (bridge) {
    candidates.push({
      priority: 2,
      sourceType: 'wsdot',
      name: bridge.name,
      shortName: /520/i.test(bridge.name) ? 'SR-520' : /90/i.test(bridge.name) ? 'I-90' : 'Bridge',
      windMph: bridge.windMph,
      gustMph: bridge.gustMph ?? null,
      dirDeg: bridge.dirDeg ?? null,
      dirCardinal: bridge.dirCardinal || degToCardinal(bridge.dirDeg),
      airTempF: bridge.airTempF ?? null,
      waterTempF: buoy?.waterTempF ?? null,
      timestamp: bridge.timestamp,
    });
  }

  if (buoy?.ok && buoy.latest?.windMph != null) {
    candidates.push({
      priority: 3,
      sourceType: 'buoy',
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

  const renton = areaStations.find((s) => s.id === 'KRNT' && s.windMph != null) ||
    areaStations.find((s) => s.windMph != null);
  if (renton) {
    candidates.push({
      priority: 4,
      sourceType: renton.id === 'NOAA-9447130' ? 'coops' : 'nws',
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

  // Prefer fresh/non-stale readings first, then priority order (SSP -> Bridge -> Buoy -> NOAA)
  candidates.sort((a, b) => {
    const aStale = assessReadingFreshness(a.timestamp, a.sourceType, nowMs).isStale ? 1 : 0;
    const bStale = assessReadingFreshness(b.timestamp, b.sourceType, nowMs).isStale ? 1 : 0;
    if (aStale !== bStale) return aStale - bStale;
    return a.priority - b.priority;
  });
  const primary = candidates[0] || null;
  if (!primary) return null;

  // Fill in gusts from nearest nearby live sensor if primary omits gust data (never borrow a gust < sustained wind)
  if (primary.gustMph == null) {
    const gustPool = [
      ...candidates.slice(1).map((c) => ({ gustMph: c.gustMph, label: c.shortName })),
      ...wsdotStations.map((s) => ({
        gustMph: s.gustMph,
        label: /520/i.test(s.name) ? 'SR-520' : /90/i.test(s.name) ? 'I-90' : 'WSDOT',
      })),
      ...areaStations.map((s) => ({
        gustMph: s.gustMph,
        label: s.id === 'NOAA-9447130' ? 'Elliott Bay' : s.id,
      })),
    ];
    const donor = gustPool.find((g) => g.gustMph != null && g.gustMph >= primary.windMph);
    if (donor) {
      primary.gustMph = donor.gustMph;
      primary.gustSource = donor.label;
    }
  }

  return primary;
}

/**
 * Scan multi-model forecast consensus for upcoming wingable/foilable windows (>= 8 mph baseline).
 */
export function findFoilingWindows(models = [], maxHoursAhead = 48, maxWindows = 4) {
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

  return windows.slice(0, maxWindows);
}

/**
 * Windy-inspired continuous wind-speed color ramp (mph) for the 10-day consensus bar and vector map.
 */
export const WIND_COLOR_STOPS = [
  { mph: 0, r: 70, g: 105, b: 138 },   // Calm slate blue
  { mph: 5, r: 79, g: 132, b: 176 },   // Light cool blue
  { mph: 8, r: 44, g: 185, b: 204 },   // 8 mph foiling baseline cyan
  { mph: 12, r: 34, g: 204, b: 108 },  // Prime wing/windsurf emerald green
  { mph: 16, r: 136, g: 224, b: 42 },  // Strong lime
  { mph: 20, r: 234, g: 218, b: 28 },  // Lit yellow
  { mph: 25, r: 247, g: 148, b: 29 },  // High wind orange
  { mph: 30, r: 232, g: 68, b: 36 },   // Storm red-orange
  { mph: 40, r: 190, g: 34, b: 108 },  // Extreme magenta
];

function toHexByte(n) {
  return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
}

export function windSpeedToColor(mph) {
  if (mph === null || mph === undefined || Number.isNaN(Number(mph))) {
    return { r: 90, g: 112, b: 132, css: 'rgb(90, 112, 132)', hex: '#5a7084' };
  }
  const v = Math.max(0, Number(mph));
  const stops = WIND_COLOR_STOPS;
  if (v <= stops[0].mph) {
    const s = stops[0];
    return { r: s.r, g: s.g, b: s.b, css: `rgb(${s.r}, ${s.g}, ${s.b})`, hex: `#${toHexByte(s.r)}${toHexByte(s.g)}${toHexByte(s.b)}` };
  }
  const last = stops[stops.length - 1];
  if (v >= last.mph) {
    return { r: last.r, g: last.g, b: last.b, css: `rgb(${last.r}, ${last.g}, ${last.b})`, hex: `#${toHexByte(last.r)}${toHexByte(last.g)}${toHexByte(last.b)}` };
  }
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (v >= a.mph && v <= b.mph) {
      const t = (v - a.mph) / (b.mph - a.mph);
      const r = Math.round(a.r + (b.r - a.r) * t);
      const g = Math.round(a.g + (b.g - a.g) * t);
      const bl = Math.round(a.b + (b.b - a.b) * t);
      return {
        r,
        g,
        b: bl,
        css: `rgb(${r}, ${g}, ${bl})`,
        hex: `#${toHexByte(r)}${toHexByte(g)}${toHexByte(bl)}`,
      };
    }
  }
  return { r: last.r, g: last.g, b: last.b, css: `rgb(${last.r}, ${last.g}, ${last.b})`, hex: `#${toHexByte(last.r)}${toHexByte(last.g)}${toHexByte(last.b)}` };
}

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Build a multi-day (up to 10-day / 240h) hourly consensus timeline and per-day summary strip
 * across all enabled forecast models (gracefully blending 48h high-res + 10-day global models).
 */
export function buildConsensusHorizon(models = [], nowMs = Date.now(), maxHours = 240) {
  const activeModels = (models || []).filter((m) => Array.isArray(m.points) && m.points.length > 0);
  if (!activeModels.length) {
    return { hours: [], days: [], totalHours: 0 };
  }

  const minTs = nowMs - 3600_000;
  const maxTs = nowMs + maxHours * 3600_000;
  const byTime = new Map();

  for (const model of activeModels) {
    for (const pt of model.points) {
      if (!pt || !pt.time) continue;
      const ts = Date.parse(pt.time);
      if (Number.isNaN(ts) || ts < minTs || ts > maxTs) continue;
      if (pt.windMph == null && pt.gustMph == null) continue;
      if (!byTime.has(pt.time)) {
        byTime.set(pt.time, { time: pt.time, ts, winds: [], gusts: [], dirs: [] });
      }
      const b = byTime.get(pt.time);
      if (pt.windMph != null) b.winds.push(Number(pt.windMph));
      if (pt.gustMph != null) b.gusts.push(Number(pt.gustMph));
      if (pt.dirDeg != null) b.dirs.push(Number(pt.dirDeg));
    }
  }

  const hours = [...byTime.values()]
    .sort((a, b) => a.ts - b.ts)
    .slice(0, maxHours)
    .map((b) => {
      const avgWindMph = b.winds.length
        ? Math.round((b.winds.reduce((s, v) => s + v, 0) / b.winds.length) * 10) / 10
        : null;
      const maxWindMph = b.winds.length ? Math.round(Math.max(...b.winds) * 10) / 10 : null;
      const avgGustMph = b.gusts.length
        ? Math.round((b.gusts.reduce((s, v) => s + v, 0) / b.gusts.length) * 10) / 10
        : avgWindMph;
      let dirDeg = null;
      if (b.dirs.length) {
        const sinSum = b.dirs.reduce((s, d) => s + Math.sin((d * Math.PI) / 180), 0);
        const cosSum = b.dirs.reduce((s, d) => s + Math.cos((d * Math.PI) / 180), 0);
        dirDeg = ((Math.atan2(sinSum, cosSum) * 180) / Math.PI + 360) % 360;
      }
      const effMph = computeEffectiveWindMph(avgWindMph, avgGustMph);
      const tier = classifyWindTier(avgWindMph, avgGustMph);
      const color = windSpeedToColor(effMph ?? avgWindMph);
      const dateMatch = String(b.time).match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):/);
      const dateKey = dateMatch ? dateMatch[1] : new Date(b.ts).toISOString().slice(0, 10);
      const hourOfDay = dateMatch ? Number(dateMatch[2]) : new Date(b.ts).getHours();

      return {
        time: b.time,
        ts: b.ts,
        dateKey,
        hourOfDay,
        avgWindMph,
        maxWindMph,
        avgGustMph,
        effMph,
        dirDeg,
        dirCardinal: degToCardinal(dirDeg),
        tier,
        colorHex: color.hex,
        colorCss: color.css,
        modelCount: b.winds.length,
      };
    });

  const days = [];
  const dayMap = new Map();
  for (let i = 0; i < hours.length; i++) {
    const h = hours[i];
    let day = dayMap.get(h.dateKey);
    if (!day) {
      const m = h.dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const dObj = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(h.ts);
      day = {
        dateKey: h.dateKey,
        weekdayShort: WEEKDAYS_SHORT[dObj.getDay()],
        monthShort: MONTHS_SHORT[dObj.getMonth()],
        dayNum: dObj.getDate(),
        startIdx: i,
        endIdx: i,
        peakIdx: i,
        peakWindMph: h.avgWindMph ?? 0,
        peakGustMph: h.avgGustMph ?? 0,
        peakEffMph: h.effMph ?? 0,
        foilableHours: 0,
      };
      dayMap.set(h.dateKey, day);
      days.push(day);
    }
    day.endIdx = i;
    if (h.tier.foilable) day.foilableHours += 1;
    if ((h.effMph ?? 0) > day.peakEffMph) {
      day.peakEffMph = h.effMph ?? 0;
      day.peakWindMph = h.avgWindMph ?? 0;
      day.peakGustMph = h.avgGustMph ?? 0;
      day.peakIdx = i;
    }
  }

  for (const day of days) {
    day.peakTier = classifyWindTier(day.peakWindMph, day.peakGustMph);
    day.isFoilable = day.foilableHours >= 2 || day.peakTier.foilable;
  }

  return {
    hours,
    days,
    totalHours: hours.length,
  };
}

function parseLocalDecimalHour(iso) {
  const m = String(iso || '').match(/T(\d{2}):(\d{2})/);
  if (!m) return null;
  return Number(m[1]) + Number(m[2]) / 60;
}

/**
 * Classify hourly forecast timestamps into daylight vs. nighttime hours and contiguous
 * fractional spans using daily sunrise/sunset metadata (falling back to 07:00–17:30).
 */
export function classifyDaylightHours(times = [], daily = []) {
  if (!Array.isArray(times) || !times.length) {
    return { hours: [], spans: [] };
  }
  const sunByDate = new Map();
  for (const d of daily || []) {
    if (!d?.date) continue;
    const sr = parseLocalDecimalHour(d.sunrise);
    const ss = parseLocalDecimalHour(d.sunset);
    if (sr != null && ss != null && ss > sr) {
      sunByDate.set(d.date, { sunriseHr: sr, sunsetHr: ss });
    }
  }

  const hours = times.map((t, idx) => {
    const m = String(t || '').match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
    const dateKey = m ? m[1] : '';
    const hr = m ? Number(m[2]) + Number(m[3]) / 60 : 12;
    const sun = sunByDate.get(dateKey) || { sunriseHr: 7.0, sunsetHr: 17.5 };
    const isDay = hr + 0.5 >= sun.sunriseHr && hr + 0.5 < sun.sunsetHr;
    return {
      idx,
      time: t,
      dateKey,
      hr,
      sunriseHr: sun.sunriseHr,
      sunsetHr: sun.sunsetHr,
      isDay,
    };
  });

  const n = hours.length;
  const denom = Math.max(1, n - 1);
  // Compute exact fractional boundary positions along [0..1] for crisp sunrise/sunset transitions
  const spans = [];
  let cur = null;
  for (let i = 0; i < n; i++) {
    const h = hours[i];
    if (!cur) {
      cur = { isDay: h.isDay, startIdx: i, endIdx: i, startFrac: 0, endFrac: 0 };
    } else if (h.isDay === cur.isDay) {
      cur.endIdx = i;
    } else {
      // Exact transition between hour i-1 and i using sunrise or sunset decimal hour
      const prev = hours[i - 1];
      const boundaryHr = h.isDay ? h.sunriseHr : prev.sunsetHr;
      let offset = boundaryHr - prev.hr;
      if (!Number.isFinite(offset) || offset < 0 || offset > 1.2) offset = 0.5;
      offset = Math.max(0, Math.min(1, offset));
      const boundaryFrac = Math.max(0, Math.min(1, (i - 1 + offset) / denom));
      cur.endFrac = boundaryFrac;
      spans.push(cur);
      cur = { isDay: h.isDay, startIdx: i, endIdx: i, startFrac: boundaryFrac, endFrac: 1 };
    }
  }
  if (cur) {
    cur.endFrac = 1;
    spans.push(cur);
  }

  return { hours, spans };
}

/**
 * Typical observation validity windows (minutes) by station feed cadence.
 */
export const READING_VALIDITY_MINUTES = {
  buoy: 20,
  ssp: 15,
  wsdot: 20,
  coops: 15,
  nws: 60,
  default: 20,
};

function formatDurationMinutes(mins) {
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

/**
 * Assess how stale a live wind reading is and how much of its validity window remains.
 */
export function assessReadingFreshness(timestamp, sourceType = 'default', nowMs = Date.now()) {
  const validForMinutes = READING_VALIDITY_MINUTES[sourceType] ?? READING_VALIDITY_MINUTES.default;
  const obsMs = timestamp ? Date.parse(timestamp) : NaN;
  if (Number.isNaN(obsMs)) {
    return {
      status: 'unknown',
      isStale: false,
      ageMinutes: null,
      validForMinutes,
      remainingMinutes: null,
      ageText: 'Age unknown',
      validityText: `Typical window: ${validForMinutes}m`,
      summary: `Observation time unavailable · Typical window ${validForMinutes}m`,
    };
  }

  const ageMinutes = Math.max(0, Math.round((nowMs - obsMs) / 60_000));
  const remainingMinutes = Math.max(0, validForMinutes - ageMinutes);
  const isStale = ageMinutes > validForMinutes;
  const status = isStale
    ? 'stale'
    : ageMinutes > Math.floor(validForMinutes * 0.65)
      ? 'aging'
      : 'fresh';

  const ageText = ageMinutes < 1 ? 'Just now' : `${formatDurationMinutes(ageMinutes)} old`;
  const validityText = isStale
    ? `Expired (${formatDurationMinutes(ageMinutes - validForMinutes)} past ${validForMinutes}m window)`
    : remainingMinutes === 0
      ? `Refresh due now (${validForMinutes}m window)`
      : `Valid ~${formatDurationMinutes(remainingMinutes)} more (${validForMinutes}m window)`;

  return {
    status,
    isStale,
    ageMinutes,
    validForMinutes,
    remainingMinutes,
    ageText,
    validityText,
    summary: `${ageText} · ${validityText}`,
  };
}

/**
 * Build a concise next-3-hour multi-model consensus summary for the Now tab.
 */
export function summarizeNext3Hours(models = [], nowMs = Date.now()) {
  if (!models || !models.length) return null;
  const byTime = new Map();

  for (const model of models) {
    for (const pt of model.points || []) {
      const ts = Date.parse(pt.time);
      if (Number.isNaN(ts)) continue;
      if (ts < nowMs - 1800_000) continue;
      if (!byTime.has(pt.time)) {
        byTime.set(pt.time, { time: pt.time, ts, winds: [], gusts: [], dirs: [] });
      }
      const bucket = byTime.get(pt.time);
      if (pt.windMph != null) bucket.winds.push(pt.windMph);
      if (pt.gustMph != null) bucket.gusts.push(pt.gustMph);
      if (pt.dirDeg != null) bucket.dirs.push(pt.dirDeg);
    }
  }

  const hours = [...byTime.values()]
    .sort((a, b) => a.ts - b.ts)
    .slice(0, 3)
    .map((b) => {
      const avgWindMph = b.winds.length
        ? Math.round((b.winds.reduce((s, v) => s + v, 0) / b.winds.length) * 10) / 10
        : null;
      const avgGustMph = b.gusts.length
        ? Math.round((b.gusts.reduce((s, v) => s + v, 0) / b.gusts.length) * 10) / 10
        : avgWindMph;
      let dirDeg = null;
      if (b.dirs.length) {
        const sinSum = b.dirs.reduce((s, d) => s + Math.sin((d * Math.PI) / 180), 0);
        const cosSum = b.dirs.reduce((s, d) => s + Math.cos((d * Math.PI) / 180), 0);
        dirDeg = ((Math.atan2(sinSum, cosSum) * 180) / Math.PI + 360) % 360;
      }
      const tier = classifyWindTier(avgWindMph, avgGustMph);
      return {
        time: b.time,
        ts: b.ts,
        avgWindMph,
        avgGustMph,
        dirDeg,
        dirCardinal: degToCardinal(dirDeg),
        tier,
      };
    });

  if (!hours.length) return null;

  const firstW = hours[0].avgWindMph ?? 0;
  const lastW = hours[hours.length - 1].avgWindMph ?? firstW;
  const delta = lastW - firstW;
  const trend = delta >= 1.5 ? 'Building' : delta <= -1.5 ? 'Easing' : 'Holding steady';
  const validWinds = hours.map((h) => h.avgWindMph).filter((v) => v != null);
  const validGusts = hours.map((h) => h.avgGustMph).filter((v) => v != null);

  return {
    hours,
    trend,
    minWindMph: validWinds.length ? Math.min(...validWinds) : null,
    maxWindMph: validWinds.length ? Math.max(...validWinds) : null,
    maxGustMph: validGusts.length ? Math.max(...validGusts) : null,
    dominantCardinal: hours[Math.floor(hours.length / 2)].dirCardinal,
  };
}

export const CAM_STALE_MS = 5 * 60 * 1000;

/**
 * Classify webcam image freshness; images strictly older than 5 minutes are flagged stale (red).
 */
export function classifyCamFreshness(fetchedAtMs, nowMs = Date.now()) {
  if (fetchedAtMs === null || fetchedAtMs === undefined || Number.isNaN(Number(fetchedAtMs))) {
    return {
      status: 'pending',
      isStale: false,
      ageMs: null,
      ageMinutes: null,
      ageText: 'Loading…',
    };
  }
  const ageMs = Math.max(0, Number(nowMs) - Number(fetchedAtMs));
  const isStale = ageMs > CAM_STALE_MS;
  const ageMinutes = Math.floor(ageMs / 60_000);
  const ageText = ageMinutes < 1 ? 'just now' : `${ageMinutes}m ago`;
  return {
    status: isStale ? 'stale' : 'fresh',
    isStale,
    ageMs,
    ageMinutes,
    ageText,
  };
}

function uniqueById(list) {
  const seen = new Set();
  return list.filter((item) => {
    if (!item || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

function matchBoardsForSailSize(size) {
  const matched = QUIVER_BOARDS.filter(
    (b) => b.discipline === 'windsurf' && size >= b.minSail && size <= b.maxSail
  ).map((b) => {
    const isIdeal = size >= b.idealMinSail && size <= b.idealMaxSail;
    return {
      id: b.id,
      name: b.name,
      detail: `${b.volume}L · ${b.role}`,
      badge: isIdeal ? 'Ideal' : 'Compatible',
      isIdeal,
    };
  });
  matched.sort((a, b) => Number(b.isIdeal) - Number(a.isIdeal));
  return matched;
}

function matchWingfoilBoardsForWing(wingId) {
  const matched = QUIVER_BOARDS.filter(
    (b) => b.discipline === 'wingfoil' && (b.wingIds || []).includes(wingId)
  ).map((b) => {
    const isIdeal = (b.idealWingIds || []).includes(wingId);
    return {
      id: b.id,
      name: b.name,
      detail: `${b.volume}L · ${b.role}`,
      badge: isIdeal ? 'Ideal' : 'Compatible',
      isIdeal,
    };
  });
  matched.sort((a, b) => Number(b.isIdeal) - Number(a.isIdeal));
  return matched;
}

/**
 * Find compatible gear across Thomas's quiver for any selected sail, board, mast, boom, or wing.
 */
export function findMatchingGear(category, itemId) {
  if (category === 'sail') {
    const sail = QUIVER_SAILS.find((s) => s.id === itemId || s.name === itemId) || QUIVER_SAILS[0];
    const masts = QUIVER_MASTS.filter((m) => sail.mastIds.includes(m.id)).map((m) => ({
      id: m.id,
      name: m.name,
      detail: m.notes,
      badge: m.diameter,
    }));
    const booms = QUIVER_BOOMS.filter((b) => sail.boomIds.includes(b.id)).map((b) => ({
      id: b.id,
      name: b.name,
      detail: `${b.minCm}–${b.maxCm} cm · ${b.notes}`,
      badge: sail.boom ? `Set ${sail.boom} cm` : 'Fits',
    }));
    const boards = matchBoardsForSailSize(sail.size);
    return {
      category: 'sail',
      selected: {
        id: sail.id,
        name: sail.name,
        subtitle: `${formatSailSpec(sail) || sail.mast} · Wind ~${sail.windRangeMph}`,
      },
      groups: [
        { title: 'Compatible Masts', category: 'mast', items: masts },
        { title: 'Compatible Booms', category: 'boom', items: booms },
        { title: 'Recommended Boards', category: 'board', items: boards },
      ],
    };
  }

  if (category === 'mast') {
    const mast = QUIVER_MASTS.find((m) => m.id === itemId || m.name === itemId) || QUIVER_MASTS[0];
    const sails = QUIVER_SAILS.filter((s) => s.mastIds.includes(mast.id));
    const booms = uniqueById(
      sails.flatMap((s) => QUIVER_BOOMS.filter((b) => s.boomIds.includes(b.id)))
    ).map((b) => ({
      id: b.id,
      name: b.name,
      detail: `${b.minCm}–${b.maxCm} cm · ${b.notes}`,
      badge: 'Fits sails',
    }));
    const boards = uniqueById(sails.flatMap((s) => matchBoardsForSailSize(s.size)));
    return {
      category: 'mast',
      selected: {
        id: mast.id,
        name: mast.name,
        subtitle: `${mast.lengthCm} cm ${mast.diameter} · ${mast.notes}`,
      },
      groups: [
        {
          title: `Compatible Sails (${sails.length})`,
          category: 'sail',
          items: sails.map((s) => ({
            id: s.id,
            name: s.name,
            detail: `${s.luff ? `Luff ${s.luff} · ` : ''}${s.boom ? `Boom ${s.boom} · ` : ''}~${s.windRangeMph}`,
            badge: `${s.size} m²`,
          })),
        },
        { title: 'Matching Booms', category: 'boom', items: booms },
        { title: 'Recommended Boards', category: 'board', items: boards },
      ],
    };
  }

  if (category === 'boom') {
    const boom = QUIVER_BOOMS.find((b) => b.id === itemId || b.name === itemId) || QUIVER_BOOMS[0];
    const sails = QUIVER_SAILS.filter((s) => s.boomIds.includes(boom.id));
    const masts = uniqueById(
      sails.flatMap((s) => QUIVER_MASTS.filter((m) => s.mastIds.includes(m.id)))
    ).map((m) => ({
      id: m.id,
      name: m.name,
      detail: m.notes,
      badge: m.diameter,
    }));
    const boards = uniqueById(sails.flatMap((s) => matchBoardsForSailSize(s.size)));
    return {
      category: 'boom',
      selected: {
        id: boom.id,
        name: boom.name,
        subtitle: `${boom.minCm}–${boom.maxCm} cm · ${boom.notes}`,
      },
      groups: [
        {
          title: `Compatible Sails (${sails.length})`,
          category: 'sail',
          items: sails.map((s) => ({
            id: s.id,
            name: s.name,
            detail: `${s.boom ? `Boom ${s.boom} cm · ` : ''}Mast ${s.mast}`,
            badge: `${s.size} m²`,
          })),
        },
        { title: 'Required Masts', category: 'mast', items: masts },
        { title: 'Recommended Boards', category: 'board', items: boards },
      ],
    };
  }

  if (category === 'board') {
    const board = QUIVER_BOARDS.find((b) => b.id === itemId || b.name === itemId) || QUIVER_BOARDS[0];
    if (board.discipline === 'wingfoil') {
      const wings = QUIVER_WINGS.filter((w) => (board.wingIds || []).includes(w.id))
        .map((w) => ({
          id: w.id,
          name: w.name,
          detail: `${w.windRangeMph} · ${w.role}`,
          badge: (board.idealWingIds || []).includes(w.id) ? 'Ideal' : 'Compatible',
          isIdeal: (board.idealWingIds || []).includes(w.id),
        }))
        .sort((a, b) => Number(b.isIdeal) - Number(a.isIdeal));
      return {
        category: 'board',
        selected: {
          id: board.id,
          name: board.name,
          subtitle: `${board.volume}L Wingfoil Board · ${board.role} (Not for windsurfing)`,
        },
        groups: [
          {
            title: `Compatible Wings (${wings.length})`,
            category: 'wing',
            items: wings,
          },
        ],
      };
    }

    const sails = QUIVER_SAILS.filter((s) => s.size >= board.minSail && s.size <= board.maxSail)
      .map((s) => {
        const isIdeal = s.size >= board.idealMinSail && s.size <= board.idealMaxSail;
        return { sail: s, isIdeal };
      })
      .sort((a, b) => Number(b.isIdeal) - Number(a.isIdeal));
    const masts = uniqueById(
      sails.flatMap(({ sail }) => QUIVER_MASTS.filter((m) => sail.mastIds.includes(m.id)))
    ).map((m) => ({
      id: m.id,
      name: m.name,
      detail: m.notes,
      badge: m.diameter,
    }));
    const booms = uniqueById(
      sails.flatMap(({ sail }) => QUIVER_BOOMS.filter((b) => sail.boomIds.includes(b.id)))
    ).map((b) => ({
      id: b.id,
      name: b.name,
      detail: `${b.minCm}–${b.maxCm} cm · ${b.notes}`,
      badge: 'Fits',
    }));
    return {
      category: 'board',
      selected: {
        id: board.id,
        name: board.name,
        subtitle: `${board.volume}L Windsurf Board · ${board.role} · Ideal sails ${board.idealMinSail}–${board.idealMaxSail} m²`,
      },
      groups: [
        {
          title: `Recommended Sails (${sails.length})`,
          category: 'sail',
          items: sails.map(({ sail, isIdeal }) => ({
            id: sail.id,
            name: sail.name,
            detail: `${formatSailSpec(sail)} · ~${sail.windRangeMph}`,
            badge: isIdeal ? 'Ideal' : 'Compatible',
          })),
        },
        { title: 'Matching Masts', category: 'mast', items: masts },
        { title: 'Matching Booms', category: 'boom', items: booms },
      ],
    };
  }

  // Wing category
  const wing = QUIVER_WINGS.find((w) => w.id === itemId || w.name === itemId) || QUIVER_WINGS[1];
  const wingBoards = matchWingfoilBoardsForWing(wing.id);
  const compSails = QUIVER_SAILS.filter(
    (s) => s.size >= wing.comparableSailMin && s.size <= wing.comparableSailMax
  );
  const compBoards = uniqueById(compSails.flatMap((s) => matchBoardsForSailSize(s.size)));
  return {
    category: 'wing',
    selected: {
      id: wing.id,
      name: wing.name,
      subtitle: `${wing.windRangeMph} · ${wing.role}`,
    },
    groups: [
      {
        title: 'Compatible Wingfoil Boards',
        category: 'board',
        items: wingBoards,
      },
      {
        title: 'Equivalent Windsurf Sails (Same Wind Range)',
        category: 'sail',
        items: compSails.map((s) => ({
          id: s.id,
          name: s.name,
          detail: `${formatSailSpec(s)} · ~${s.windRangeMph}`,
          badge: `${s.size} m²`,
        })),
      },
      {
        title: 'Equivalent Windsurf Boards',
        category: 'board',
        items: compBoards,
      },
    ],
  };
}

export const HISTORY_STATION_COLORS = {
  'kc-buoy': '#0c7c92',
  ssp: '#0f9d8a',
  KRNT: '#d97706',
  'NOAA-9447130': '#2563eb',
  KBFI: '#7c3aed',
  KSEA: '#db2777',
  KPAE: '#64748b',
  'WSDOT-520': '#059669',
  'WSDOT-I90': '#ea580c',
};

const CORE_HISTORY_KEYS = new Set(['kc-buoy', 'ssp', 'KRNT', 'NOAA-9447130']);

function normalizeHistoryPoints(rawPoints = [], minTs, maxTs) {
  const out = [];
  for (const pt of rawPoints || []) {
    if (!pt || !pt.time) continue;
    const ts = Date.parse(pt.time);
    if (Number.isNaN(ts)) continue;
    if (ts < minTs || ts > maxTs) continue;
    if (pt.windMph == null && pt.airTempF == null) continue;
    out.push({
      ts,
      time: pt.time,
      windMph: pt.windMph ?? null,
      gustMph: pt.gustMph ?? null,
      dirDeg: pt.dirDeg ?? null,
      dirCardinal: pt.dirCardinal || degToCardinal(pt.dirDeg),
      airTempF: pt.airTempF ?? null,
    });
  }
  out.sort((a, b) => a.ts - b.ts);
  return out;
}

/**
 * Build aligned multi-station historical series (Buoy, SSP, NOAA/NWS, CO-OPS, and recorded bridge history)
 * filtered to the requested lookback window (e.g., 6h, 12h, 24h).
 */
export function buildHistoricalStationSeries({
  buoy,
  ssp,
  wsdotStations = [],
  areaStations = [],
  hoursBack = 12,
  nowMs = Date.now(),
}) {
  const minTs = nowMs - hoursBack * 3600_000;
  const maxTs = nowMs + 10 * 60_000;
  const candidates = [];

  if (buoy?.ok && Array.isArray(buoy.history24h)) {
    const pts = normalizeHistoryPoints(buoy.history24h, minTs, maxTs);
    if (pts.length >= 2) {
      candidates.push({
        key: 'kc-buoy',
        name: 'Lake WA Buoy',
        shortName: 'Buoy',
        color: HISTORY_STATION_COLORS['kc-buoy'],
        defaultVisible: true,
        points: pts,
      });
    }
  }

  if (ssp?.ok && Array.isArray(ssp.history)) {
    const pts = normalizeHistoryPoints(ssp.history, minTs, maxTs);
    if (pts.length >= 2) {
      candidates.push({
        key: 'ssp',
        name: 'Sail Sand Point',
        shortName: 'SSP',
        color: HISTORY_STATION_COLORS.ssp,
        defaultVisible: true,
        points: pts,
      });
    }
  }

  const shortNames = {
    KRNT: 'Renton (KRNT)',
    'NOAA-9447130': 'Elliott Bay',
    KBFI: 'Boeing Field',
    KSEA: 'Sea-Tac',
    KPAE: 'Paine Field',
  };

  for (const s of areaStations || []) {
    if (!Array.isArray(s.history)) continue;
    const pts = normalizeHistoryPoints(s.history, minTs, maxTs);
    if (pts.length < 2) continue;
    const key = s.id || s.name;
    candidates.push({
      key,
      name: s.name,
      shortName: shortNames[key] || s.id || s.name,
      color: HISTORY_STATION_COLORS[key] || '#475569',
      defaultVisible: CORE_HISTORY_KEYS.has(key),
      points: pts,
    });
  }

  for (const s of wsdotStations || []) {
    if (!s.isBridge || !Array.isArray(s.history)) continue;
    const pts = normalizeHistoryPoints(s.history, minTs, maxTs);
    if (pts.length < 2) continue;
    const key = s.id || s.name;
    candidates.push({
      key,
      name: s.name,
      shortName: /520/i.test(s.name) ? 'SR-520' : /90/i.test(s.name) ? 'I-90' : s.name,
      color: HISTORY_STATION_COLORS[key] || '#059669',
      defaultVisible: false,
      points: pts,
    });
  }

  // Order core stations first (Buoy, SSP, Renton, Elliott Bay), then perimeter stations
  const order = ['kc-buoy', 'ssp', 'KRNT', 'NOAA-9447130', 'WSDOT-520', 'WSDOT-I90', 'KBFI', 'KSEA', 'KPAE'];
  candidates.sort((a, b) => {
    const ia = order.indexOf(a.key);
    const ib = order.indexOf(b.key);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

  return {
    series: candidates,
    minTs,
    maxTs: nowMs,
    hoursBack,
  };
}

/**
 * Find the closest historical point to targetTs within maxGapMs (used for interactive chart scrubbing).
 */
export function findClosestHistoryPoint(points = [], targetTs, maxGapMs = 50 * 60_000) {
  if (!points || !points.length || targetTs == null) return null;
  let best = null;
  let bestDiff = Infinity;
  for (const pt of points) {
    const diff = Math.abs(pt.ts - targetTs);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = pt;
    }
  }
  return bestDiff <= maxGapMs ? best : null;
}

export const LIVE_CACHE_TTL_MS = 30 * 60 * 1000;
export const LIVE_CACHE_VERSION = 1;

/**
 * Serialize live feed data for short-TTL client-side caching (instant first paint while refreshing).
 */
export function buildFeedCachePayload({ data, spot = 'central', savedAtMs = Date.now() }) {
  return JSON.stringify({
    version: LIVE_CACHE_VERSION,
    savedAtMs,
    spot,
    data: {
      buoy: data?.buoy?.ok ? data.buoy : null,
      ssp: data?.ssp?.ok ? data.ssp : null,
      wsdot: data?.wsdot?.ok ? data.wsdot : null,
      stations: data?.stations?.ok ? data.stations : null,
      forecast: data?.forecast?.ok ? data.forecast : null,
      windField: data?.windField?.ok ? data.windField : null,
    },
  });
}

/**
 * Parse and validate cached live feed data; returns null if missing, corrupt, or older than 30 minutes.
 */
export function readFreshFeedCache(rawJson, spot = 'central', nowMs = Date.now(), ttlMs = LIVE_CACHE_TTL_MS) {
  if (!rawJson || typeof rawJson !== 'string') return null;
  let parsed;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return null;
  }
  if (!parsed || parsed.version !== LIVE_CACHE_VERSION || !parsed.data) return null;
  const savedAtMs = Number(parsed.savedAtMs);
  if (!Number.isFinite(savedAtMs)) return null;

  const ageMs = Math.max(0, nowMs - savedAtMs);
  if (ageMs > ttlMs) return null;

  const d = parsed.data;
  const forecastMatchesSpot = parsed.spot === spot;
  const data = {
    buoy: d.buoy?.ok ? d.buoy : null,
    ssp: d.ssp?.ok ? d.ssp : null,
    wsdot: d.wsdot?.ok ? d.wsdot : null,
    stations: d.stations?.ok ? d.stations : null,
    forecast: forecastMatchesSpot && d.forecast?.ok ? d.forecast : null,
    windField: d.windField?.ok ? d.windField : null,
  };
  const hasAny = Boolean(data.buoy || data.ssp || data.wsdot || data.stations || data.forecast || data.windField);
  if (!hasAny) return null;

  return {
    data,
    savedAtMs,
    ageMs,
    ageMinutes: Math.floor(ageMs / 60_000),
  };
}

/* ==========================================================================
   Spatial Wind Vector Field & Past + Live + Forecast Map Timeline Engine
   ========================================================================== */

const LAKE_WA_COS_LAT = Math.cos((47.62 * Math.PI) / 180);

/**
 * Convert meteorological wind speed (mph) and direction FROM (deg) into downwind geographic (u=East, v=North) components.
 */
export function windToUV(windMph, dirDeg) {
  if (windMph == null || Number.isNaN(Number(windMph))) return { u: 0, v: 0 };
  const spd = Math.max(0, Number(windMph));
  if (dirDeg == null || Number.isNaN(Number(dirDeg))) return { u: 0, v: spd };
  const rad = (Number(dirDeg) * Math.PI) / 180;
  return {
    u: -spd * Math.sin(rad),
    v: -spd * Math.cos(rad),
  };
}

/**
 * Convert downwind geographic vector (u=East, v=North) back to meteorological { windMph, dirDeg }.
 */
export function uvToWind(u, v) {
  const windMph = Math.hypot(u, v);
  if (windMph < 1e-6) return { windMph: 0, dirDeg: null };
  const dirDeg = ((Math.atan2(-u, -v) * 180) / Math.PI + 360) % 360;
  return {
    windMph: Math.round(windMph * 10) / 10,
    dirDeg: Math.round(dirDeg) % 360,
  };
}

/**
 * Interpolate a smooth 2D wind vector field at (lat, lon) via isotropic Inverse Distance Weighting in (u, v) space.
 * Avoids 0°/360° direction wraparound discontinuities and matches exact values at station coordinates.
 */
export function sampleWindField(points = [], lat, lon, power = 2) {
  const valid = (points || []).filter(
    (p) => p && p.lat != null && p.lon != null && p.windMph != null && !Number.isNaN(Number(p.windMph))
  );
  if (!valid.length) {
    return { windMph: 0, gustMph: 0, dirDeg: null, u: 0, v: 0 };
  }

  let wSum = 0;
  let uSum = 0;
  let vSum = 0;
  let spdSum = 0;
  let gustSum = 0;
  let gustW = 0;

  for (const p of valid) {
    const dLat = lat - p.lat;
    const dLon = (lon - p.lon) * LAKE_WA_COS_LAT;
    const distSq = dLat * dLat + dLon * dLon;
    const vec = windToUV(p.windMph, p.dirDeg);
    if (distSq < 1e-10) {
      return {
        windMph: Math.round(Number(p.windMph) * 10) / 10,
        gustMph: p.gustMph != null ? Math.round(Number(p.gustMph) * 10) / 10 : Math.round(Number(p.windMph) * 10) / 10,
        dirDeg: p.dirDeg != null ? Math.round(((Number(p.dirDeg) % 360) + 360) % 360) : null,
        u: vec.u,
        v: vec.v,
      };
    }
    const dist = Math.sqrt(distSq);
    const weight = 1 / Math.pow(dist, power);
    wSum += weight;
    uSum += vec.u * weight;
    vSum += vec.v * weight;
    spdSum += Number(p.windMph) * weight;
    if (p.gustMph != null && !Number.isNaN(Number(p.gustMph))) {
      gustSum += Number(p.gustMph) * weight;
      gustW += weight;
    }
  }

  const u = uSum / wSum;
  const v = vSum / wSum;
  const vecWind = uvToWind(u, v);
  // Preserve scalar energy slightly if opposing directions cancel, while keeping vector direction authentic
  const scalarSpd = spdSum / wSum;
  const blendedSpd = Math.round((vecWind.windMph * 0.7 + scalarSpd * 0.3) * 10) / 10;
  const dirDeg = vecWind.dirDeg;
  const norm = windToUV(blendedSpd, dirDeg);

  return {
    windMph: blendedSpd,
    gustMph: gustW > 0 ? Math.round((gustSum / gustW) * 10) / 10 : blendedSpd,
    dirDeg,
    u: norm.u,
    v: norm.v,
  };
}

const FORECAST_MAP_ANCHORS = [
  { key: 'ssp', name: 'Sail Sand Point (Magnuson)', lat: 47.6852, lon: -122.2533, onLake: true },
  { key: 'WSDOT-520', name: 'SR 520 Evergreen Point Floating Bridge', lat: 47.6401, lon: -122.257, onLake: true },
  { key: 'kc-buoy', name: 'Lake Washington Buoy', lat: 47.6295, lon: -122.2564, onLake: true },
  { key: 'WSDOT-I90', name: 'I-90 Homer M. Hadley Floating Bridge', lat: 47.5902, lon: -122.266, onLake: true },
  { key: 'NOAA-9447130', name: 'Seattle Waterfront (Elliott Bay)', lat: 47.6026, lon: -122.3393, onLake: false },
  { key: 'KRNT', name: 'Renton Municipal (South Lake WA)', lat: 47.4931, lon: -122.2157, onLake: true },
  { key: 'KBFI', name: 'Boeing Field (Seattle)', lat: 47.53, lon: -122.3019, onLake: false },
  { key: 'KSEA', name: 'Sea-Tac Airport', lat: 47.4489, lon: -122.3094, onLake: false },
];

function extractWindFieldAnchorsAt(windField, targetTs) {
  if (!windField?.ok || !Array.isArray(windField.times) || !Array.isArray(windField.nodes)) return [];
  let bestIdx = -1;
  let bestDiff = Infinity;
  for (let i = 0; i < windField.times.length; i++) {
    const ts = Date.parse(windField.times[i]);
    if (Number.isNaN(ts)) continue;
    const diff = Math.abs(ts - targetTs);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  if (bestIdx < 0 || bestDiff > 75 * 60_000) return [];
  const anchors = [];
  for (const node of windField.nodes) {
    const w = node.wind?.[bestIdx];
    const d = node.dir?.[bestIdx];
    if (w == null) continue;
    anchors.push({
      key: `wf-${node.id}`,
      name: node.name,
      lat: node.lat,
      lon: node.lon,
      windMph: w,
      gustMph: node.gust?.[bestIdx] ?? w,
      dirDeg: d ?? null,
    });
  }
  return anchors;
}

/**
 * Build a chronological Past (-6h) -> Live (0h) -> Forecast (+36h) sequence of spatial wind map frames.
 * Past hours use real historical station telemetry; Live uses current sensors; Forecast blends regional
 * wind-field spatial gradients with the selected forecast model (or multi-model consensus).
 */
export function buildWindMapTimeline({
  combinedStations = [],
  buoy = null,
  ssp = null,
  wsdot = null,
  stations = null,
  forecast = null,
  windField = null,
  modelKey = 'consensus',
  pastHours = 6,
  forecastHours = 36,
  nowMs = Date.now(),
}) {
  const frames = [];

  // Map station metadata -> normalized historical timeseries for past frame lookup
  const histSources = [];
  if (ssp?.ok && Array.isArray(ssp.history) && ssp.history.length) {
    histSources.push({
      key: 'ssp',
      name: 'Sail Sand Point (Magnuson)',
      lat: 47.6852,
      lon: -122.2533,
      onLake: true,
      url: ssp.sourceUrl || 'https://www.sailsandpoint.org/current-conditions/',
      points: normalizeHistoryPoints(ssp.history, nowMs - (pastHours + 2) * 3600_000, nowMs + 600_000),
    });
  }
  if (buoy?.ok && Array.isArray(buoy.history24h) && buoy.history24h.length) {
    histSources.push({
      key: 'kc-buoy',
      name: 'Lake Washington Buoy',
      lat: 47.6295,
      lon: -122.2564,
      onLake: true,
      url: buoy.sourceUrl || 'https://green2.kingcounty.gov/lake-buoy/default.aspx',
      points: normalizeHistoryPoints(buoy.history24h, nowMs - (pastHours + 2) * 3600_000, nowMs + 600_000),
    });
  }
  for (const s of stations?.stations || []) {
    if (!Array.isArray(s.history) || !s.history.length || s.lat == null || s.lon == null) continue;
    histSources.push({
      key: s.id || s.name,
      name: s.name,
      lat: s.lat,
      lon: s.lon,
      onLake: s.id === 'KRNT',
      url: s.sourceUrl || 'https://www.weather.gov/',
      points: normalizeHistoryPoints(s.history, nowMs - (pastHours + 2) * 3600_000, nowMs + 600_000),
    });
  }

  // Round base hour to top of current hour for clean hourly labels
  const topHourMs = Math.floor(nowMs / 3600_000) * 3600_000;

  // 1. PAST OBSERVED FRAMES (-pastHours .. -1h)
  for (let h = pastHours; h >= 1; h--) {
    const ts = topHourMs - h * 3600_000;
    const obsStations = [];
    for (const src of histSources) {
      const pt = findClosestHistoryPoint(src.points, ts, 45 * 60_000);
      if (!pt || pt.windMph == null) continue;
      obsStations.push({
        key: src.key,
        name: src.name,
        sub: 'Observed History',
        lat: src.lat,
        lon: src.lon,
        onLake: src.onLake,
        windMph: pt.windMph,
        gustMph: pt.gustMph,
        dirDeg: pt.dirDeg,
        dirCardinal: pt.dirCardinal || degToCardinal(pt.dirDeg),
        tempF: pt.airTempF,
        url: src.url,
      });
    }
    const wfAnchors = extractWindFieldAnchorsAt(windField, ts);
    const fieldPoints = obsStations.length >= 3 ? obsStations : [...obsStations, ...wfAnchors];
    if (!fieldPoints.length) continue;

    // Synthesize display pills if observed station count was sparse
    const displayStations = obsStations.length
      ? obsStations
      : FORECAST_MAP_ANCHORS.map((a) => {
          const s = sampleWindField(fieldPoints, a.lat, a.lon);
          return {
            ...a,
            sub: 'Reanalysis Past Field',
            windMph: s.windMph,
            gustMph: s.gustMph,
            dirDeg: s.dirDeg,
            dirCardinal: degToCardinal(s.dirDeg),
            tempF: null,
            url: '#',
          };
        });

    const lakeSample = sampleWindField(fieldPoints, 47.64, -122.25);
    frames.push({
      kind: 'past',
      offsetHours: -h,
      ts,
      time: new Date(ts).toISOString(),
      badge: `PAST · -${h}h Observed`,
      modelLabel: 'Observed Stations',
      stations: displayStations,
      fieldPoints,
      summaryWindMph: lakeSample.windMph,
      summaryGustMph: lakeSample.gustMph,
      summaryDirDeg: lakeSample.dirDeg,
    });
  }

  // 2. LIVE NOW FRAME (offsetHours = 0)
  const liveIndex = frames.length;
  const isShelteredRoadway = (s) => !s.onLake && /wsdot roadway/i.test(s.sub || '');
  const liveWithCoords = (combinedStations || []).filter((s) => s.lat != null && s.lon != null && s.windMph != null);
  const exposedLive = liveWithCoords.filter((s) => !isShelteredRoadway(s));
  const liveWf = extractWindFieldAnchorsAt(windField, nowMs);
  // Prefer exposed on-lake/shoreline/airport stations for vector field so sheltered 0 mph highway sensors don't dampen the lake flow
  const liveFieldPoints = exposedLive.length >= 2 ? exposedLive : liveWithCoords.length ? liveWithCoords : liveWf;
  const liveDisplayStations = exposedLive.length >= 4 ? exposedLive : combinedStations;
  const liveLake = sampleWindField(liveFieldPoints, 47.64, -122.25);

  frames.push({
    kind: 'live',
    offsetHours: 0,
    ts: nowMs,
    time: new Date(nowMs).toISOString(),
    badge: 'LIVE NOW',
    modelLabel: 'Live Sensors',
    stations: liveDisplayStations,
    fieldPoints: liveFieldPoints,
    summaryWindMph: liveLake.windMph,
    summaryGustMph: liveLake.gustMph,
    summaryDirDeg: liveLake.dirDeg,
  });

  // 3. FORECAST FRAMES (+1h .. +forecastHours)
  const allModels = forecast?.models || [];
  const chosenModels =
    modelKey && modelKey !== 'consensus'
      ? allModels.filter((m) => m.key === modelKey)
      : allModels;
  const activeModels = chosenModels.length ? chosenModels : allModels;
  const modelLabel =
    modelKey && modelKey !== 'consensus' && activeModels[0]
      ? activeModels[0].shortName || activeModels[0].name
      : 'Consensus';

  const horizon = buildConsensusHorizon(activeModels, nowMs, forecastHours + 2);
  const futureHours = horizon.hours.filter((h) => h.ts > nowMs + 15 * 60_000).slice(0, forecastHours);

  for (let i = 0; i < futureHours.length; i++) {
    const fh = futureHours[i];
    const wfAnchors = extractWindFieldAnchorsAt(windField, fh.ts);

    let fieldPoints = [];
    if (wfAnchors.length >= 3) {
      // Scale spatial wind-field pattern so Mid-Lake matches the chosen forecast model / consensus
      const wfMid = sampleWindField(wfAnchors, 47.646, -122.246);
      const targetSpd = fh.avgWindMph ?? wfMid.windMph;
      const ratio = wfMid.windMph > 0.8 ? Math.max(0.45, Math.min(2.2, targetSpd / wfMid.windMph)) : 1;
      const dirDelta =
        fh.dirDeg != null && wfMid.dirDeg != null
          ? ((((fh.dirDeg - wfMid.dirDeg) % 360) + 540) % 360) - 180
          : 0;

      fieldPoints = wfAnchors.map((a) => ({
        ...a,
        windMph: Math.max(0.5, Math.round(a.windMph * ratio * 10) / 10),
        gustMph: Math.max(0.5, Math.round((a.gustMph ?? a.windMph) * ratio * 10) / 10),
        dirDeg: a.dirDeg != null ? Math.round(((a.dirDeg + dirDelta) % 360 + 360) % 360) : fh.dirDeg,
      }));
    } else {
      // Fallback spatial corridor if /api/wind-field hasn't loaded yet: Puget Sound +12%, Mid-Lake 100%, Eastside -14%
      const w = fh.avgWindMph ?? 0;
      const g = fh.avgGustMph ?? w;
      const d = fh.dirDeg;
      fieldPoints = [
        { key: 'wf-sound', name: 'Puget Sound', lat: 47.605, lon: -122.368, windMph: Math.round(w * 1.12 * 10) / 10, gustMph: Math.round(g * 1.12 * 10) / 10, dirDeg: d },
        { key: 'wf-north', name: 'North Lake', lat: 47.685, lon: -122.253, windMph: Math.round(w * 0.96 * 10) / 10, gustMph: Math.round(g * 0.96 * 10) / 10, dirDeg: d },
        { key: 'wf-mid', name: 'Mid-Lake', lat: 47.640, lon: -122.246, windMph: w, gustMph: g, dirDeg: d },
        { key: 'wf-south', name: 'South Lake', lat: 47.515, lon: -122.215, windMph: Math.round(w * 1.03 * 10) / 10, gustMph: Math.round(g * 1.03 * 10) / 10, dirDeg: d },
        { key: 'wf-east', name: 'Eastside', lat: 47.620, lon: -122.175, windMph: Math.round(w * 0.84 * 10) / 10, gustMph: Math.round(g * 0.86 * 10) / 10, dirDeg: d },
      ];
    }

    const predStations = FORECAST_MAP_ANCHORS.map((anchor) => {
      const s = sampleWindField(fieldPoints, anchor.lat, anchor.lon);
      return {
        ...anchor,
        sub: `Forecast (${modelLabel})`,
        windMph: s.windMph,
        gustMph: s.gustMph,
        dirDeg: s.dirDeg,
        dirCardinal: degToCardinal(s.dirDeg),
        tempF: null,
        url: 'https://open-meteo.com/',
      };
    });

    const offsetHours = Math.max(1, Math.round((fh.ts - nowMs) / 3600_000));
    frames.push({
      kind: 'forecast',
      offsetHours,
      ts: fh.ts,
      time: fh.time,
      badge: `FORECAST · +${offsetHours}h (${modelLabel})`,
      modelLabel,
      stations: predStations,
      fieldPoints,
      summaryWindMph: fh.avgWindMph ?? 0,
      summaryGustMph: fh.avgGustMph ?? fh.avgWindMph ?? 0,
      summaryDirDeg: fh.dirDeg,
    });
  }

  return { frames, liveIndex };
}
