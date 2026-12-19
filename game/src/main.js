// Arunika Air Post — main loop and game state. Wires input, flight
// model, sortie missions, world rendering, instruments and sound into
// one sortie: four legs over the Ember Isles before dark.

import { RING_ROUTE, CHECKPOINTS, LEG_MOODS, clamp } from './config.js';
import { installInput, drainTaps } from './input.js';
import { createPlane, stepFlight, serviceOnStrip } from './flight-model.js';
import {
  createSortie, stepSortie, dropCrate, currentLeg,
} from './missions.js';
import { createCamera, updateCamera, resizeCamera, shakeOffset } from './camera.js';
import {
  drawSky, drawTerrain, drawVillages, drawTrees, drawLighthouse,
  drawClouds, drawGulls, drawRingGate, drawDropZone, drawRunway,
} from './world-render.js';
import {
  drawAircraft, drawPlaneShadow, drawParticles, emitParticles, particles,
} from './aircraft-render.js';
import { drawHud } from './hud-instruments.js';
import {
  drawTitleScreen, drawPauseScreen, drawCrashScreen, drawCompleteScreen, drawCrate,
} from './screens.js';
import { startAudio, updateAudio, playCue, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const view = { width: 1280, height: 720 };
const camera = createCamera();
let plane = createPlane();
let sortie = createSortie();
let state = 'title'; // title | flying | paused | crashed | complete
let crashReason = { title: 'DOWN IN THE ISLES', detail: '' };
let time = 0;
let lastTimestamp = 0;
let servicing = false;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');

function loadBestScore() {
  try {
    return Number(window.localStorage.getItem('arunika-best') || 0) || 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score) {
  try {
    if (score > loadBestScore()) {
      window.localStorage.setItem('arunika-best', String(score));
    }
  } catch {
    // Private mode: the post office wall stays blank, the flight goes on.
  }
}
let bestScore = loadBestScore();

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  view.width = window.innerWidth;
  view.height = window.innerHeight;
  canvas.width = Math.round(view.width * dpr);
  canvas.height = Math.round(view.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  resizeCamera(camera, view.width, view.height);
}
window.addEventListener('resize', resize);
resize();

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function resetSortie() {
  plane = createPlane();
  sortie = createSortie();
  particles.length = 0;
  servicing = false;
  updateCamera(camera, plane, 0, true);
}

function startFlying() {
  resetSortie();
  state = 'flying';
  sortie.message = currentLeg(sortie).brief;
  sortie.messageTimer = 5;
  announce('Sortie started. Thread the five gold rings.');
}

installInput(canvas, () => startAudio());
canvas.addEventListener('pointerdown', () => {
  if (state === 'title') startFlying();
});

const CRASH_REASONS = {
  crash: {
    title: 'DOWN IN THE ISLES',
    detail: 'The hillside won that argument. The mail is scattered, but the pilot walks away.',
  },
  splash: {
    title: 'A SALTY LANDING',
    detail: 'She floats, briefly. The harbour launch is already on its way.',
  },
};

function handleEvents(events) {
  for (const event of events) {
    playCue(event);
    if (event === 'crash' || event === 'splash') {
      crashReason = CRASH_REASONS[event];
      state = 'crashed';
      saveBestScore(sortie.score);
      bestScore = loadBestScore();
      announce(crashReason.title);
    }
    if (event === 'complete') {
      state = 'complete';
      saveBestScore(sortie.score);
      bestScore = loadBestScore();
      announce(`Mail delivered. Final score ${sortie.score}.`);
    }
    if (event === 'stall') announce('Stall warning. Nose down, add power.');
    if (event === 'scrape') announce('You scraped the hillside. Hull damaged.');
    if (event === 'touchdown') announce('Touchdown on the Arunika strip.');
  }
}

function handleTaps() {
  for (const tap of drainTaps()) {
    if (tap === 'mute') {
      announce(toggleMute() ? 'Sound muted.' : 'Sound on.');
      continue;
    }
    if (state === 'title' && (tap === 'confirm' || tap === 'drop')) {
      startFlying();
    } else if (state === 'flying' && tap === 'pause') {
      state = 'paused';
    } else if (state === 'paused' && tap === 'pause') {
      state = 'flying';
    } else if (tap === 'restart' && state !== 'title') {
      startFlying();
    } else if ((state === 'crashed' || state === 'complete') && tap === 'confirm') {
      startFlying();
    } else if (state === 'flying' && tap === 'drop') {
      const events = [];
      if (dropCrate(sortie, plane, events)) handleEvents(events);
    }
  }
}

function stepGame(dt) {
  handleTaps();
  if (state !== 'flying') return;
  const prev = { x: plane.x, z: plane.z, alt: plane.alt };
  const events = [];
  stepFlight(plane, dt, events);
  stepSortie(sortie, plane, prev, dt, events);
  emitParticles(plane, dt, time);

  // Parked on the strip mid-sortie: the crew refuels and patches her up.
  if (plane.onGround && plane.speed < 4 && currentLeg(sortie).id !== 'landing') {
    const done = serviceOnStrip(plane, dt);
    if (!servicing) {
      servicing = true;
      sortie.message = 'Refuelling and patching the hull…';
      sortie.messageTimer = 3;
    }
    if (done && servicing) {
      servicing = false;
      sortie.message = 'Tanks full, hull patched. Away you go.';
      sortie.messageTimer = 3;
    }
  } else if (!plane.onGround) {
    servicing = false;
  }
  handleEvents(events);
}

// Heading each gate faces, from the previous point on its route.
function gateHeading(route, index, startX, startZ) {
  const gate = route[index];
  const prev = index === 0 ? { x: startX, z: startZ } : route[index - 1];
  return Math.atan2(gate.x - prev.x, gate.z - prev.z);
}

function drawGates() {
  const leg = currentLeg(sortie).id;
  if (leg === 'rings') {
    RING_ROUTE.forEach((gate, i) => {
      const gateState = i < sortie.ringIndex ? 'done' : i === sortie.ringIndex ? 'next' : 'later';
      drawRingGate(ctx, camera, gate, gateState, time, gateHeading(RING_ROUTE, i, 0, -1500));
    });
  } else if (leg === 'race') {
    CHECKPOINTS.forEach((gate, i) => {
      const gateState = i < sortie.checkpointIndex ? 'done' : i === sortie.checkpointIndex ? 'next' : 'later';
      drawRingGate(ctx, camera, gate, gateState, time, gateHeading(CHECKPOINTS, i, 1900, 3150));
    });
  }
}

function currentMood() {
  if (shotMood) return shotMood;
  return LEG_MOODS[clamp(sortie.legIndex, 0, LEG_MOODS.length - 1)];
}

function render() {
  const mood = currentMood();
  const shake = shakeOffset(plane, time);
  ctx.save();
  ctx.translate(shake.x, shake.y);
  drawSky(ctx, camera, mood, time);
  drawTerrain(ctx, camera, mood, time);
  drawRunway(ctx, camera, time, mood);
  drawDropZone(ctx, camera, time, currentLeg(sortie).id === 'cargo');
  drawVillages(ctx, camera, mood);
  drawTrees(ctx, camera);
  drawLighthouse(ctx, camera, time, mood);
  drawGates();
  drawCrate(ctx, camera, sortie.crate, time);
  drawClouds(ctx, camera, time, mood);
  drawGulls(ctx, camera, time);
  drawParticles(ctx, camera);
  drawPlaneShadow(ctx, camera, plane);
  drawAircraft(ctx, camera, plane, time, {
    x: view.width / 2,
    y: view.height * 0.66,
    size: clamp(view.width * 0.155, 120, 235),
  });
  ctx.restore();

  if (state === 'title') {
    drawTitleScreen(ctx, view, time, bestScore);
  } else {
    drawHud(ctx, view, plane, sortie, time);
    if (state === 'paused') drawPauseScreen(ctx, view);
    if (state === 'crashed') drawCrashScreen(ctx, view, crashReason, sortie);
    if (state === 'complete') drawCompleteScreen(ctx, view, sortie, plane, bestScore);
  }
}

function frame(timestamp) {
  const dt = Math.min(0.05, Math.max(0, (timestamp - lastTimestamp) / 1000 || 0.016));
  lastTimestamp = timestamp;
  time += dt;
  if (!shotName) {
    stepGame(dt);
    if (state === 'flying' || state === 'crashed' || state === 'complete') {
      updateCamera(camera, plane, dt);
    } else if (state === 'title') {
      // Slow drift over the home island behind the title card.
      plane.propPhase += dt * 9;
      updateCamera(camera, plane, dt);
    }
    updateAudio(plane, state === 'flying');
  } else {
    plane.propPhase += dt * 30;
  }
  render();
  window.requestAnimationFrame(frame);
}

// ---- Screenshot scenes ---------------------------------------------------
// Deterministic posed moments (?shot=cover etc.) so the entry's
// screenshots are real renders of the game in its best light.

let shotMood = null;

function posePlane(patch) {
  Object.assign(plane, patch);
  updateCamera(camera, plane, 0, true);
}

function setupShot(name) {
  state = 'flying';
  if (name === 'cover') {
    shotMood = 'morning';
    sortie.legIndex = 0;
    sortie.ringIndex = 1;
    sortie.score = 300;
    sortie.totalTime = 96;
    sortie.message = 'Dead centre! +300';
    sortie.messageTimer = 3;
    posePlane({
      x: -545, z: 1965, alt: 296, heading: -0.8, pitch: 0.06, roll: -0.38,
      speed: 126, vspeed: 2.4, throttle: 0.68, fuel: 84, hull: 100,
    });
  } else if (name === 'valley') {
    shotMood = 'midday';
    sortie.legIndex = 0;
    sortie.ringIndex = 2;
    sortie.score = 750;
    sortie.totalTime = 188;
    sortie.message = 'Through the ring. +150';
    sortie.messageTimer = 3;
    posePlane({
      x: -1330, z: 2720, alt: 366, heading: -0.84, pitch: 0.1, roll: -0.55,
      speed: 139, vspeed: 4.1, throttle: 0.78, fuel: 71, hull: 92,
    });
  } else if (name === 'drop') {
    shotMood = 'afternoon';
    sortie.legIndex = 1;
    sortie.ringIndex = 5;
    sortie.score = 1050;
    sortie.totalTime = 342;
    sortie.crateDropped = true;
    sortie.crate = {
      x: 1715, z: 2915, alt: 178, vx: 4, vz: 2, vspeed: -5.2, landed: false, spin: 1,
    };
    sortie.message = 'Crate away! Watch the parachute…';
    sortie.messageTimer = 3;
    posePlane({
      x: 1415, z: 2615, alt: 232, heading: 0.74, pitch: -0.02, roll: 0.34,
      speed: 96, vspeed: -0.8, throttle: 0.44, fuel: 58, hull: 92,
    });
  } else if (name === 'landing') {
    shotMood = 'dusk';
    sortie.legIndex = 3;
    sortie.ringIndex = 5;
    sortie.checkpointIndex = 4;
    sortie.score = 1980;
    sortie.totalTime = 611;
    sortie.message = 'Final approach — gentle, slow, centred.';
    sortie.messageTimer = 3;
    posePlane({
      x: 14, z: -835, alt: 94, heading: 0.015, pitch: -0.05, roll: 0.05,
      speed: 81, vspeed: -2.6, throttle: 0.3, fuel: 23, hull: 88,
    });
  } else if (name === 'title') {
    state = 'title';
    shotMood = 'morning';
    posePlane({
      x: -260, z: -1250, alt: 300, heading: 0.24, pitch: 0.04, roll: 0.3,
      speed: 112, throttle: 0.6, fuel: 100, hull: 100,
    });
  } else if (name === 'complete') {
    shotMood = 'dusk';
    sortie.legIndex = 3;
    sortie.ringIndex = 5;
    sortie.ringsHit = 5;
    sortie.ringsCentred = 3;
    sortie.checkpointIndex = 4;
    sortie.dropScore = 500;
    sortie.landingScore = 560;
    sortie.score = 2540;
    sortie.totalTime = 648;
    state = 'complete';
    posePlane({
      x: 4, z: -60, alt: 28, heading: 0, pitch: 0, roll: 0,
      speed: 0, vspeed: 0, throttle: 0, fuel: 21, hull: 88, onGround: true,
    });
  }
}

if (shotName) setupShot(shotName);
else updateCamera(camera, plane, 0, true);

window.requestAnimationFrame(frame);
