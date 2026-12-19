// The day's work: four legs with different goals — thread the ring
// gates, drop the mail crate on the lighthouse, race the checkpoint
// clock down the eastern chain, then bring her home to the strip.

import { RING_ROUTE, DROP_ZONE, CHECKPOINTS, RUNWAY, clamp, formatClock } from './config.js';
import { heightAt } from './terrain.js';

export const LEGS = [
  {
    id: 'rings',
    title: 'LEG 1 — THE RING ROAD',
    brief: 'Thread the five gold rings over Kala Verde. Centre hits pay double.',
  },
  {
    id: 'cargo',
    title: 'LEG 2 — LIGHTHOUSE MAIL',
    brief: 'Drop the crate (Space) onto the marked circle by the Tiga Batu lighthouse. Low and slow wins.',
  },
  {
    id: 'race',
    title: 'LEG 3 — THE EASTERN CLOCK',
    brief: 'Four checkpoints down the eastern chain. Beat the clock; every second left is points.',
  },
  {
    id: 'landing',
    title: 'LEG 4 — HOME BEFORE DARK',
    brief: 'Land on the Arunika strip, heading north. Gentle, slow and centred scores best.',
  },
];

export function createSortie() {
  return {
    legIndex: 0,
    ringIndex: 0,
    checkpointIndex: 0,
    raceClock: 150,
    crate: null,          // {x,z,alt,vx,vz,vspeed,landed}
    crateDropped: false,
    score: 0,
    ringsHit: 0,
    ringsCentred: 0,
    dropScore: 0,
    landingScore: 0,
    legTime: 0,
    totalTime: 0,
    finished: false,
    message: '',
    messageTimer: 0,
    prevSide: null,       // which side of the current gate plane we were on
  };
}

export function currentLeg(sortie) {
  return LEGS[Math.min(sortie.legIndex, LEGS.length - 1)];
}

// The point the compass arrow and minimap should point at right now.
export function currentTarget(sortie) {
  const leg = currentLeg(sortie).id;
  if (leg === 'rings') {
    const ring = RING_ROUTE[sortie.ringIndex];
    return ring ? { x: ring.x, z: ring.z, alt: ring.alt, label: `RING ${sortie.ringIndex + 1}/5` } : null;
  }
  if (leg === 'cargo') {
    return { x: DROP_ZONE.x, z: DROP_ZONE.z, alt: 120, label: 'DROP ZONE' };
  }
  if (leg === 'race') {
    const cp = CHECKPOINTS[sortie.checkpointIndex];
    return cp ? { x: cp.x, z: cp.z, alt: cp.alt, label: `CHECK ${sortie.checkpointIndex + 1}/4` } : null;
  }
  return { x: RUNWAY.x, z: RUNWAY.z - 420, alt: 90, label: 'ARUNIKA STRIP' };
}

function say(sortie, text, seconds = 3.2) {
  sortie.message = text;
  sortie.messageTimer = seconds;
}

// Gate crossing test: did the plane pass through the ring's disc this
// step? Returns 0 (no), 1 (through), 2 (through the middle).
function gateCrossing(plane, prev, gate) {
  // Gate faces along the route direction: use the plane's own heading as
  // the disc normal approximation via signed distance to the gate centre
  // along the previous-to-current segment.
  const segX = plane.x - prev.x;
  const segZ = plane.z - prev.z;
  const segAlt = plane.alt - prev.alt;
  const toGateX = gate.x - prev.x;
  const toGateZ = gate.z - prev.z;
  const toGateAlt = gate.alt - prev.alt;
  const segLen2 = segX * segX + segZ * segZ + segAlt * segAlt;
  if (segLen2 < 0.001) return 0;
  const t = (toGateX * segX + toGateZ * segZ + toGateAlt * segAlt) / segLen2;
  if (t < 0 || t > 1) return 0;
  const nearX = prev.x + segX * t - gate.x;
  const nearZ = prev.z + segZ * t - gate.z;
  const nearAlt = prev.alt + segAlt * t - gate.alt;
  const miss = Math.hypot(nearX, nearZ, nearAlt);
  if (miss > gate.radius) return 0;
  return miss < gate.radius * 0.42 ? 2 : 1;
}

// Advance the sortie one step. `prev` is the plane state before physics;
// events are pushed for the audio/banner layer.
export function stepSortie(sortie, plane, prev, dt, events) {
  sortie.legTime += dt;
  sortie.totalTime += dt;
  sortie.messageTimer = Math.max(0, sortie.messageTimer - dt);
  const leg = currentLeg(sortie).id;

  if (leg === 'rings') {
    const gate = RING_ROUTE[sortie.ringIndex];
    if (gate) {
      const hit = gateCrossing(plane, prev, gate);
      if (hit > 0) {
        const points = hit === 2 ? 300 : 150;
        sortie.score += points;
        sortie.ringsHit += 1;
        if (hit === 2) sortie.ringsCentred += 1;
        events.push(hit === 2 ? 'ring-centre' : 'ring');
        sortie.ringIndex += 1;
        if (sortie.ringIndex >= RING_ROUTE.length) {
          advanceLeg(sortie, events, 'Ring road done. The lighthouse is waiting for its mail.');
        } else {
          say(sortie, hit === 2 ? `Dead centre! +${points}` : `Through the ring. +${points}`);
        }
      }
    }
  } else if (leg === 'cargo') {
    stepCrate(sortie, dt, events);
  } else if (leg === 'race') {
    sortie.raceClock -= dt;
    const gate = CHECKPOINTS[sortie.checkpointIndex];
    if (gate && gateCrossing(plane, prev, gate) > 0) {
      sortie.score += 200;
      sortie.checkpointIndex += 1;
      events.push('checkpoint');
      if (sortie.checkpointIndex >= CHECKPOINTS.length) {
        const bonus = Math.max(0, Math.round(sortie.raceClock)) * 6;
        sortie.score += bonus;
        advanceLeg(sortie, events, `Clock beaten with ${formatClock(sortie.raceClock)} to spare. +${bonus} bonus.`);
      } else {
        say(sortie, `Checkpoint ${sortie.checkpointIndex} of 4. Clock ${formatClock(sortie.raceClock)}.`);
      }
    } else if (sortie.raceClock <= 0) {
      advanceLeg(sortie, events, 'The clock ran out over the eastern chain. Bring her home.');
    }
  } else if (leg === 'landing') {
    if (plane.onGround && plane.speed < 6) {
      sortie.landingScore = judgeLanding(plane);
      sortie.score += sortie.landingScore;
      sortie.finished = true;
      events.push('complete');
    }
  }
}

function advanceLeg(sortie, events, text) {
  sortie.legIndex += 1;
  sortie.legTime = 0;
  say(sortie, text, 4.5);
  events.push('leg');
}

export function dropCrate(sortie, plane, events) {
  if (currentLeg(sortie).id !== 'cargo' || sortie.crateDropped) return false;
  sortie.crateDropped = true;
  const groundSpeed = plane.speed * 0.514444;
  sortie.crate = {
    x: plane.x, z: plane.z, alt: plane.alt - 3,
    vx: Math.sin(plane.heading) * groundSpeed,
    vz: Math.cos(plane.heading) * groundSpeed,
    vspeed: plane.vspeed,
    landed: false, spin: 0,
  };
  events.push('drop');
  say(sortie, 'Crate away! Watch the parachute…');
  return true;
}

function stepCrate(sortie, dt, events) {
  const crate = sortie.crate;
  if (!crate || crate.landed) return;
  // Parachute: drag bleeds forward speed, descent settles near 5 m/s,
  // and the trades wind carries the crate east as it falls.
  crate.vx += (3.2 - crate.vx) * dt * 0.55;
  crate.vz += (-1.4 - crate.vz) * dt * 0.55;
  crate.vspeed += (-5.2 - crate.vspeed) * dt * 1.4;
  crate.x += crate.vx * dt;
  crate.z += crate.vz * dt;
  crate.alt += crate.vspeed * dt;
  crate.spin += dt * 0.8;
  const ground = Math.max(0, heightAt(crate.x, crate.z));
  if (crate.alt <= ground + 1) {
    crate.alt = ground + 1;
    crate.landed = true;
    const miss = Math.hypot(crate.x - DROP_ZONE.x, crate.z - DROP_ZONE.z);
    if (miss <= DROP_ZONE.radius * 0.35) {
      sortie.dropScore = 500;
      say(sortie, 'Bullseye! The keepers will eat well tonight. +500', 4.5);
    } else if (miss <= DROP_ZONE.radius) {
      sortie.dropScore = 300;
      say(sortie, 'Inside the circle. The keepers wave from the rocks. +300', 4.5);
    } else if (miss <= DROP_ZONE.radius * 2.2) {
      sortie.dropScore = 120;
      say(sortie, 'Close — a wet walk for the keepers, but the mail is safe. +120', 4.5);
    } else {
      sortie.dropScore = 0;
      say(sortie, 'The crate is lost to the sea. The keepers will write a stern letter.', 4.5);
    }
    sortie.score += sortie.dropScore;
    events.push('crate-landed');
    // Give the pilot a breath to see the splash, then move on.
    setTimeoutSafe(() => advanceLeg(sortie, events, 'Mail delivered. Now race the eastern clock.'), 2600);
  }
}

// The game has no timers of its own in shot mode; a plain timeout is fine
// in live play and harmless if the sortie restarts meanwhile.
function setTimeoutSafe(fn, ms) {
  if (typeof setTimeout === 'function') setTimeout(fn, ms);
}

// Landing quality: sink rate, touchdown speed and centreline discipline.
export function judgeLanding(plane) {
  const centre = Math.abs(plane.x - RUNWAY.x);
  let score = 600;
  score -= clamp(centre * 6, 0, 260);
  if (plane.hull < 60) score -= 140;
  if (plane.fuel < 12) score += 80; // brought her home on fumes: style points
  return Math.max(80, Math.round(score));
}

export function landingGrade(score) {
  if (score >= 540) return 'GREASED IT — the strip crew applauds';
  if (score >= 420) return 'SMOOTH — a landing to write home about';
  if (score >= 300) return 'FIRM — the mail survived, mostly';
  return 'ARRIVED — any landing you walk away from…';
}

export function sortieSummary(sortie, plane) {
  return [
    ['Rings threaded', `${sortie.ringsHit} / 5 (${sortie.ringsCentred} dead centre)`],
    ['Lighthouse drop', sortie.dropScore > 0 ? `+${sortie.dropScore}` : 'lost'],
    ['Checkpoints', `${sortie.checkpointIndex} / 4`],
    ['Landing', landingGrade(sortie.landingScore)],
    ['Fuel remaining', `${Math.round(plane.fuel)}%`],
    ['Hull', `${Math.round(plane.hull)}%`],
    ['Sortie time', formatClock(sortie.totalTime)],
  ];
}
