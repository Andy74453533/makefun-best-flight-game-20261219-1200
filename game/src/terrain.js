// The Ember Isles themselves: a heightfield built from island cones,
// ridged noise and a flattened bench for the home airstrip, plus the
// villages, palms and lighthouse that dress the coasts.

import { ISLANDS, RUNWAY } from './config.js';
import { fbm, ridged, hash2, makeRng, range } from './random.js';

// Height of the ground at a world point, in metres above the sea.
// Negative means seabed; the renderer clamps water to zero.
export function heightAt(x, z) {
  let h = -14; // open sea floor
  for (const island of ISLANDS) {
    const dx = x - island.x;
    const dz = z - island.z;
    const dist = Math.hypot(dx, dz);
    if (dist > island.radius * 1.45) continue;
    const t = Math.max(0, 1 - dist / island.radius);
    // A cone with a soft shoulder, roughened by ridged noise so the
    // peaks read as spines rather than party hats.
    const cone = Math.pow(t, 1.55) * island.peak;
    const rough = ridged(x * 0.0016 + island.hue * 7.3, z * 0.0016 - island.hue * 3.1, 3);
    const detail = fbm(x * 0.006 + island.hue, z * 0.006, 3);
    let islandH = cone * (0.55 + 0.75 * rough) + (detail - 0.5) * 26 * t;
    // Beach shelf: ease the last stretch into the water.
    if (t < 0.16) islandH *= 0.35 + (t / 0.16) * 0.65;
    if (islandH > h) h = islandH;
  }
  // Gentle swell on the seabed so shallows show through the water colour.
  h += (fbm(x * 0.0007, z * 0.0007, 2) - 0.5) * 10;
  return flattenForRunway(x, z, h);
}

// The airstrip bench: inside the strip rectangle (plus a skirt) the ground
// is graded flat at runway elevation, blending back to the hill outside.
function flattenForRunway(x, z, h) {
  const dx = x - RUNWAY.x;
  const dz = z - RUNWAY.z;
  const halfLen = RUNWAY.length / 2 + 90;
  const halfWid = RUNWAY.width / 2 + 120;
  if (Math.abs(dx) > halfWid + 260 || Math.abs(dz) > halfLen + 260) return h;
  const edgeX = Math.max(0, Math.abs(dx) - halfWid);
  const edgeZ = Math.max(0, Math.abs(dz) - halfLen);
  const outside = Math.hypot(edgeX, edgeZ);
  const blend = Math.min(1, outside / 260);
  const graded = RUNWAY.elevation + (fbm(x * 0.01, z * 0.01, 2) - 0.5) * 1.2;
  return graded + (h - graded) * blend * blend;
}

export function isOnRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 + 6 &&
    Math.abs(z - RUNWAY.z) <= RUNWAY.length / 2 + 10;
}

// Ground colour by height, slope and a patchwork of fields near villages.
// Returns an [r, g, b] triple; the renderer shades and fogs it.
export function groundColour(x, z, h, slope) {
  if (h < 0.9) return [232, 214, 160];                    // wet sand
  if (h < 2.6) return [238, 222, 168];                      // dry beach
  // Terraced fields: a checker of greens on gentle low ground.
  const field = hash2(Math.floor(x / 92), Math.floor(z / 92));
  if (h < 70 && slope < 0.55) {
    if (field < 0.34) return [104, 168, 74];
    if (field < 0.58) return [138, 190, 82];
    if (field < 0.78) return [84, 148, 70];
    return [176, 198, 96];                                 // ripe paddy gold-green
  }
  if (h < 130) return slope > 0.8 ? [112, 118, 96] : [70, 138, 72];
  if (h < 230) return slope > 0.75 ? [128, 122, 108] : [56, 116, 66];
  if (h < 330) return slope > 0.6 ? [140, 132, 120] : [74, 104, 78];
  return [196, 192, 186];                                  // bare summit rock
}

export function waterColour(depth, sparkle, mood) {
  // depth: metres below the surface (positive). Sparkle is 0..1 glitter.
  const t = Math.min(1, depth / 26);
  const deep = hexToRgb(mood.waterDeep);
  const shallow = hexToRgb(mood.waterShallow);
  const r = shallow[0] + (deep[0] - shallow[0]) * t + sparkle * 20;
  const g = shallow[1] + (deep[1] - shallow[1]) * t + sparkle * 24;
  const b = shallow[2] + (deep[2] - shallow[2]) * t + sparkle * 18;
  return [r, g, b];
}

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function shade(rgb, factor, fogRgb, fogAmount) {
  const r = rgb[0] * factor + (fogRgb[0] - rgb[0] * factor) * fogAmount;
  const g = rgb[1] * factor + (fogRgb[1] - rgb[1] * factor) * fogAmount;
  const b = rgb[2] * factor + (fogRgb[2] - rgb[2] * factor) * fogAmount;
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

// ---- Dressing: villages, palms, lighthouse, windsock -------------------

const dressingRng = makeRng(20261219);

function scatterOnIsland(island, count, minH, maxH) {
  const spots = [];
  let guard = 0;
  while (spots.length < count && guard++ < count * 40) {
    const angle = dressingRng() * Math.PI * 2;
    const dist = Math.sqrt(dressingRng()) * island.radius * 0.82;
    const x = island.x + Math.cos(angle) * dist;
    const z = island.z + Math.sin(angle) * dist;
    const h = heightAt(x, z);
    if (h < minH || h > maxH) continue;
    if (isOnRunway(x, z)) continue;
    spots.push({ x, z, h, seed: dressingRng() });
  }
  return spots;
}

export const HOUSES = [];
export const PALMS = [];
export const PINES = [];

for (const island of ISLANDS) {
  const village = scatterOnIsland(island, island.peak > 200 ? 26 : 16, 5, 80);
  for (const spot of village) {
    HOUSES.push({ ...spot, roof: Math.floor(spot.seed * 4), size: range(dressingRng, 9, 15) });
  }
  for (const spot of scatterOnIsland(island, 90, 3, 60)) {
    PALMS.push({ ...spot, lean: range(dressingRng, -0.24, 0.24), size: range(dressingRng, 11, 17) });
  }
  for (const spot of scatterOnIsland(island, 70, 70, 300)) {
    PINES.push({ ...spot, size: range(dressingRng, 13, 22) });
  }
}

// The Tiga Batu lighthouse, striped red and white, keeper of the drop zone.
export const LIGHTHOUSE = (() => {
  const x = 1900;
  const z = 3050;
  return { x, z, h: Math.max(8, heightAt(x, z)), height: 54 };
})();

// Clouds: fixed puffs drifting slowly east, recycled around the plane.
export const CLOUDS = (() => {
  const rng = makeRng(777);
  const list = [];
  for (let i = 0; i < 90; i++) {
    list.push({
      x: range(rng, -5200, 6200),
      z: range(rng, -4200, 9200),
      alt: range(rng, 540, 860),
      size: range(rng, 180, 420),
      puffs: 4 + Math.floor(rng() * 4),
      seed: rng(),
    });
  }
  return list;
})();

// Gulls that wheel over the harbour: pure joy, no gameplay.
export const GULLS = (() => {
  const rng = makeRng(4242);
  const list = [];
  for (let i = 0; i < 14; i++) {
    list.push({
      cx: range(rng, -500, 700), cz: range(rng, -700, 900),
      radius: range(rng, 90, 260), alt: range(rng, 120, 260),
      phase: rng() * Math.PI * 2, speed: range(rng, 0.08, 0.16),
    });
  }
  return list;
})();
