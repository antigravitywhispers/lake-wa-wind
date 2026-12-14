import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mphToKt,
  formatSpeed,
  degToCardinal,
  classifyWindTier,
  recommendGear,
  recommendLaunch,
  recommendWetsuit,
  findFoilingWindows,
  QUIVER_SAILS,
  QUIVER_BOARDS,
} from '../public/js/wind-engine.js';
import { buildDemoBundle } from '../public/js/demo-data.js';

test('unit conversions and compass formatting', () => {
  assert.equal(Math.round(mphToKt(10) * 10) / 10, 8.7);
  assert.equal(formatSpeed(15, 'mph'), '15');
  assert.equal(formatSpeed(15, 'kt'), '13');
  assert.equal(degToCardinal(180), 'S');
  assert.equal(degToCardinal(202), 'SSW');
  assert.equal(degToCardinal(355), 'N');
});

test('8 mph foiling baseline classification', () => {
  assert.equal(classifyWindTier(6, 7).foilable, false);
  assert.equal(classifyWindTier(6, 7).tier, 'calm');
  assert.equal(classifyWindTier(8.2, 10).foilable, true);
  assert.equal(classifyWindTier(8.2, 10).tier, 'baseline');
  assert.equal(classifyWindTier(13, 17).tier, 'prime');
  assert.equal(classifyWindTier(18, 24).tier, 'lit');
  assert.equal(classifyWindTier(25, 31).tier, 'storm');
});

test('exact quiver recommendations include rigging specs and board picks', () => {
  assert.equal(QUIVER_SAILS.length, 16);
  assert.equal(QUIVER_BOARDS.length, 10);

  const light = recommendGear(5, 6);
  assert.equal(light.foilable, false);
  assert.match(light.windsurfFin, /Windsurfer LT/);

  const baseline = recommendGear(8.5, 10.5);
  assert.equal(baseline.foilable, true);
  assert.equal(baseline.windfoilSail, '8.0 Maui');
  assert.match(baseline.windfoilSpec, /Luff 487/);
  assert.match(baseline.windfoilSpec, /460 SDM/);

  const steady = recommendGear(11, 14);
  assert.equal(steady.windfoilSail, '7.0 Sailworks');
  assert.equal(steady.windsurfFin, '8.5 Sailworks Retro');
  assert.match(steady.windsurfSpec, /Luff 511/);

  const prime = recommendGear(14, 17);
  assert.equal(prime.windfoilSail, '6.3 Goya');
  assert.equal(prime.windsurfFin, '8.0 Maui');
  assert.match(prime.windfoilSpec, /Luff 457/);

  const strong = recommendGear(21, 25);
  assert.equal(strong.windfoilSail, '5.0 Sailworks Retro');
  assert.match(strong.boardPick, /Dragonfly 115L/);

  const nuking = recommendGear(25, 30);
  assert.equal(nuking.windfoilSail, '4.7 Neil Pryde');
  assert.match(nuking.boardPick, /Starboard Kode 98L/);
});

test('Lake Washington launch advisor distinguishes Southerly vs Northerly fetch', () => {
  const south = recommendLaunch(190);
  assert.ok(south.primaryLaunches.includes('Magnuson South Point'));

  const north = recommendLaunch(5);
  assert.ok(north.primaryLaunches.includes('Sail Sand Point'));

  assert.match(recommendWetsuit(47), /5\/4/);
  assert.match(recommendWetsuit(66), /3\/2/);
});

test('multi-model foiling window detection finds upcoming >= 8 mph windows', () => {
  const demo = buildDemoBundle('southerly');
  const windows = findFoilingWindows(demo.forecast.models, 48);
  assert.ok(windows.length > 0);
  assert.ok(windows[0].peakWindMph >= 8);
});
