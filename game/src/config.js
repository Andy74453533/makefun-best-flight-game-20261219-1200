// Arunika Air Post — shared tuning constants, palettes and route data.
// One archipelago, one little mail plane, four jobs before the light goes.

export const GAME_TITLE = 'ARUNIKA AIR POST';
export const GAME_SUBTITLE = 'Mail runs over the Ember Isles';

export const WORLD = {
  seaLevel: 0,
  ceiling: 620,          // metres; the little engine wheezes above this
  stallSpeed: 52,        // knots
  cruiseSpeed: 118,      // knots
  maxSpeed: 196,         // knots, downhill with a tailwind and a prayer
  minSpeed: 18,
  turnRate: 0.62,        // radians per second at full bank, cruise speed
  gravitySink: 7.5,      // m/s of sink the wing must buy back with speed
  fuelCapacity: 100,
  fuelBurnCruise: 0.55,  // units per second at cruise throttle
  hullMax: 100,
};

export const KEYS_HELP = [
  ['W / S', 'Throttle up / down'],
  ['↑ ↓ or I K', 'Pitch nose down / up (stick)'],
  ['← → or A D', 'Bank left / right'],
  ['Shift / Ctrl', 'Throttle fine trim'],
  ['Space', 'Drop the mail crate'],
  ['Mouse', 'Hold and steer toward the pointer'],
  ['P or Esc', 'Pause'],
  ['R', 'Restart the sortie'],
  ['M', 'Mute / unmute'],
  ['Enter', 'Start / confirm'],
];

// Island seeds: x east, z north, radius and peak height in metres.
// The home island (first entry) carries the airstrip; the rest are scenery
// the route threads between, each with its own village and light.
export const ISLANDS = [
  { name: 'Arunika Home', x: 0,     z: 0,     radius: 950,  peak: 150, hue: 0 },
  { name: 'Kala Verde',   x: -2100, z: 2600,  radius: 1150, peak: 265, hue: 1 },
  { name: 'Tiga Batu',    x: 1900,  z: 3400,  radius: 900,  peak: 320, hue: 2 },
  { name: 'Pantai Emas',  x: 3400,  z: 900,   radius: 1050, peak: 190, hue: 3 },
  { name: 'Gunung Asap',  x: -600,  z: 5600,  radius: 1350, peak: 430, hue: 4 },
  { name: 'Pulau Sunyi',  x: -3600, z: 800,   radius: 800,  peak: 175, hue: 5 },
  { name: 'Teluk Biru',   x: 1500,  z: -2600, radius: 1000, peak: 210, hue: 6 },
  { name: 'Karang Jauh',  x: -2400, z: -2400, radius: 750,  peak: 150, hue: 7 },
  { name: 'Bukit Layar',  x: 4200,  z: 4600,  radius: 1100, peak: 300, hue: 8 },
  { name: 'Nusa Kecil',   x: 300,   z: 8200,  radius: 900,  peak: 240, hue: 9 },
];

// The home airstrip: a flattened bench on Arunika Home, heading north.
export const RUNWAY = {
  x: 0, z: -60, heading: 0, length: 620, width: 46, elevation: 26,
};

// Ring gates for leg one: thread them in order, gold ring first.
export const RING_ROUTE = [
  { x: 0,     z: 1500, alt: 240, radius: 34 },
  { x: -900,  z: 2300, alt: 300, radius: 32 },
  { x: -1750, z: 3100, alt: 360, radius: 30 },
  { x: -700,  z: 4000, alt: 330, radius: 30 },
  { x: 700,   z: 4500, alt: 300, radius: 32 },
];

// Cargo drop: the lighthouse keepers on Tiga Batu want their mail.
export const DROP_ZONE = { x: 1900, z: 3150, radius: 95, name: 'Tiga Batu lighthouse' };

// Timed checkpoints for leg three, strung down the eastern chain.
export const CHECKPOINTS = [
  { x: 2600, z: 3900, alt: 320, radius: 40 },
  { x: 3350, z: 2700, alt: 280, radius: 40 },
  { x: 3450, z: 1300, alt: 250, radius: 40 },
  { x: 2400, z: 250,  alt: 230, radius: 42 },
];

// Sky moods by leg: the sortie starts bright and lands at dusk.
export const SKY_MOODS = {
  morning: {
    top: '#2e6fb8', mid: '#7db8dd', horizon: '#dcefe8',
    sun: '#fff3c4', sunGlow: 'rgba(255,236,170,0.55)',
    fog: 'rgba(205,231,238,', waterDeep: '#14608c', waterShallow: '#2e97b8',
    ambient: 1.0, stars: 0,
  },
  midday: {
    top: '#2563b4', mid: '#6fb2e4', horizon: '#e8f4ee',
    sun: '#fff8d8', sunGlow: 'rgba(255,244,190,0.5)',
    fog: 'rgba(214,236,242,', waterDeep: '#12598a', waterShallow: '#35a3c4',
    ambient: 1.05, stars: 0,
  },
  afternoon: {
    top: '#3a6fb0', mid: '#8ab6d8', horizon: '#f2e3c2',
    sun: '#ffe9a8', sunGlow: 'rgba(255,220,150,0.6)',
    fog: 'rgba(232,226,200,', waterDeep: '#175d8a', waterShallow: '#3b9ab4',
    ambient: 0.98, stars: 0,
  },
  dusk: {
    top: '#2c3568', mid: '#7a5f92', horizon: '#f6a45c',
    sun: '#ffb347', sunGlow: 'rgba(255,150,70,0.65)',
    fog: 'rgba(238,180,140,', waterDeep: '#1d4470', waterShallow: '#4a7fa5',
    ambient: 0.82, stars: 0.35,
  },
  night: {
    top: '#060d24', mid: '#12264a', horizon: '#2c4a6e',
    sun: '#e8eef7', sunGlow: 'rgba(200,220,255,0.35)',
    fog: 'rgba(40,64,96,', waterDeep: '#0a2c4c', waterShallow: '#1d4e74',
    ambient: 0.62, stars: 1,
  },
};

export const LEG_MOODS = ['morning', 'midday', 'afternoon', 'dusk'];

export const COLOURS = {
  hudGreen: '#7dffb0',
  hudAmber: '#ffcf6e',
  hudRed: '#ff7a6e',
  hudPanel: 'rgba(8,22,30,0.55)',
  hudPanelEdge: 'rgba(140,230,200,0.35)',
  ringGold: '#ffd94d',
  ringDim: 'rgba(255,217,77,0.35)',
  crate: '#c98d4b',
  paper: '#f6ecd8',
  ink: '#20303c',
};

export function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

export function headingDegrees(headingRad) {
  let deg = Math.round((headingRad * 180) / Math.PI) % 360;
  if (deg < 0) deg += 360;
  return deg === 0 ? 360 : deg;
}

export function pad3(n) {
  return String(n).padStart(3, '0');
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
