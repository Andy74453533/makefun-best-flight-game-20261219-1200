// The little mail plane's flight model: throttle, pitch and bank with
// stall, turn drag, wind gusts, fuel burn and hull damage. Arcade-honest:
// every control answers at every speed, but the wing keeps its opinions.

import { WORLD, clamp, wrapAngle } from './config.js';
import { heightAt, isOnRunway } from './terrain.js';
import { stickDeflection, input } from './input.js';

export function createPlane() {
  return {
    x: 0, z: -1500, alt: 260,       // south of home, heading for ring one
    heading: 0,                      // radians, 0 = north, + = east
    pitch: 0,                        // radians, + = nose up
    roll: 0,                         // radians, + = banked right
    speed: 112,                      // knots
    vspeed: 0,                       // metres per second
    throttle: 0.62,                  // 0..1
    fuel: WORLD.fuelCapacity,
    hull: WORLD.hullMax,
    stalled: false,
    onGround: false,
    engineOn: true,
    propPhase: 0,
    gustPhase: 0,
    windX: 3.2, windZ: -1.4,         // a kind easterly trades wind, m/s
    shake: 0,                        // camera shake from buffet / impacts
    scrapeCooldown: 0,
  };
}

const KNOTS_TO_MS = 0.514444;

// One physics step. `events` collects things the game should announce:
// 'stall', 'scrape', 'hard-landing', 'touchdown', 'crash', 'splash'.
export function stepFlight(plane, dt, events) {
  const stick = stickDeflection();
  updateThrottle(plane, dt);
  updateAttitude(plane, stick, dt);
  updateSpeedAndClimb(plane, dt, events);
  movePlane(plane, dt);
  burnFuel(plane, dt);
  collideWithGround(plane, dt, events);
  plane.propPhase += dt * (6 + plane.throttle * 46) * (plane.engineOn ? 1 : 0.12);
  plane.shake = Math.max(0, plane.shake - dt * 2.4);
  plane.scrapeCooldown = Math.max(0, plane.scrapeCooldown - dt);
}

function updateThrottle(plane, dt) {
  let rate = 0;
  if (input.throttleUp) rate += 0.55;
  if (input.throttleDown) rate -= 0.55;
  if (input.fineUp) rate += 0.16;
  if (input.fineDown) rate -= 0.16;
  plane.throttle = clamp(plane.throttle + rate * dt, 0, 1);
  if (plane.fuel <= 0) plane.engineOn = false;
}

function updateAttitude(plane, stick, dt) {
  // Control authority fades as the wing approaches the stall, so slow
  // flight feels mushy exactly when the pilot should be careful.
  const authority = clamp((plane.speed - 30) / 70, 0.25, 1);
  const targetRoll = stick.bank * 1.05 * authority;
  plane.roll += (targetRoll - plane.roll) * Math.min(1, dt * 3.4);
  if (stick.bank === 0) plane.roll *= Math.pow(0.35, dt); // wings level themselves

  const pitchRate = stick.pitch * 0.62 * authority;
  plane.pitch = clamp(plane.pitch + pitchRate * dt, -0.62, 0.55);
  if (stick.pitch === 0) {
    // Trim: the nose settles toward the speed the throttle is asking for.
    const trimPitch = clamp((plane.throttle - 0.58) * 0.34, -0.2, 0.24);
    plane.pitch += (trimPitch - plane.pitch) * Math.min(1, dt * 0.9);
  }

  // Bank turns the plane; the turn tightens with roll and eases with speed.
  const turn = Math.sin(plane.roll) * WORLD.turnRate *
    clamp(118 / Math.max(plane.speed, 40), 0.55, 1.5);
  plane.heading = wrapAngle(plane.heading + turn * dt);
}

function updateSpeedAndClimb(plane, dt, events) {
  const wasStalled = plane.stalled;
  plane.stalled = plane.speed < WORLD.stallSpeed && !plane.onGround;
  if (plane.stalled && !wasStalled) events.push('stall');

  // Thrust versus drag: drag grows with speed squared and with bank,
  // which is why steep turns bleed knots unless the throttle answers.
  const thrust = plane.engineOn ? plane.throttle * 26 : 0;
  const drag = 0.00092 * plane.speed * plane.speed *
    (1 + Math.abs(Math.sin(plane.roll)) * 0.85);
  const gravityAlongPath = -Math.sin(plane.pitch) * 34;
  plane.speed = clamp(
    plane.speed + (thrust - drag + gravityAlongPath) * dt,
    WORLD.minSpeed, WORLD.maxSpeed,
  );

  // Climb is bought with speed: below cruise the wing sinks, and in a
  // stall it sinks like a dropped toolbox until the nose comes down.
  const liftFactor = clamp((plane.speed - WORLD.stallSpeed) / 46, 0, 1.25);
  const commanded = Math.sin(plane.pitch) * plane.speed * KNOTS_TO_MS * 0.92;
  let vspeed = commanded * liftFactor - WORLD.gravitySink * (1 - liftFactor);
  if (plane.stalled) {
    vspeed -= 9;
    plane.pitch = Math.max(plane.pitch - dt * 0.55, -0.5); // nose drops itself
    plane.shake = Math.max(plane.shake, 0.35);
  }
  // Gusts: a slow breathing in the trades, stronger near the peaks.
  plane.gustPhase += dt;
  const gust = Math.sin(plane.gustPhase * 0.7) * Math.sin(plane.gustPhase * 0.23 + 1.7);
  vspeed += gust * 1.6;
  plane.vspeed += (vspeed - plane.vspeed) * Math.min(1, dt * 2.6);
}

function movePlane(plane, dt) {
  const groundSpeed = plane.speed * KNOTS_TO_MS;
  plane.x += (Math.sin(plane.heading) * groundSpeed + plane.windX) * dt;
  plane.z += (Math.cos(plane.heading) * groundSpeed + plane.windZ) * dt;
  plane.alt += plane.vspeed * dt;
  if (plane.alt > WORLD.ceiling) {
    plane.alt = WORLD.ceiling;
    plane.vspeed = Math.min(plane.vspeed, 0);
  }
}

function burnFuel(plane, dt) {
  if (!plane.engineOn) return;
  const burn = WORLD.fuelBurnCruise * (0.25 + plane.throttle * 1.5);
  plane.fuel = Math.max(0, plane.fuel - burn * dt);
}

function collideWithGround(plane, dt, events) {
  const ground = Math.max(0, heightAt(plane.x, plane.z));
  const clearance = plane.alt - ground;
  plane.onGround = false;
  if (clearance > 2.2) return;

  const overStrip = isOnRunway(plane.x, plane.z);
  const gentle = plane.vspeed > -4.2 && Math.abs(plane.roll) < 0.32;
  const aligned = Math.abs(wrapAngle(plane.heading)) < 0.35 ||
    Math.abs(wrapAngle(plane.heading - Math.PI)) < 0.35;

  if (ground <= 0.5) {
    events.push(plane.speed > 78 ? 'crash' : 'splash');
    plane.hull = plane.speed > 78 ? 0 : Math.max(0, plane.hull - 55);
    plane.alt = 1;
    return;
  }

  if (overStrip && gentle && aligned && plane.speed < 118) {
    if (plane.vspeed < -0.4) events.push('touchdown');
    plane.alt = ground + 2;
    plane.vspeed = Math.max(plane.vspeed, 0);
    plane.pitch *= Math.pow(0.05, dt);
    plane.roll *= Math.pow(0.05, dt);
    plane.onGround = true;
    // Rolling friction and braking with throttle closed.
    plane.speed = Math.max(0, plane.speed - dt * (plane.throttle < 0.2 ? 26 : 9));
    return;
  }

  if (overStrip && plane.speed >= 118) {
    // Too fast to put it down: bounce and balloon, hull complains.
    plane.vspeed = Math.abs(plane.vspeed) * 0.45 + 2.5;
    plane.alt = ground + 3;
    damage(plane, 7, events, 'bounce');
    return;
  }

  // Terrain strike: survivable only as a slow, flat scrape.
  if (gentle && plane.speed < 82) {
    plane.alt = ground + 2.4;
    plane.vspeed = Math.max(plane.vspeed, 1.2);
    if (plane.scrapeCooldown <= 0) {
      damage(plane, 11, events, 'scrape');
      plane.scrapeCooldown = 0.8;
    }
    plane.speed = Math.max(44, plane.speed - dt * 30);
    return;
  }
  events.push('crash');
  plane.hull = 0;
  plane.alt = ground + 1;
}

function damage(plane, amount, events, kind) {
  plane.hull = Math.max(0, plane.hull - amount);
  plane.shake = Math.max(plane.shake, 0.7);
  events.push(kind);
  if (plane.hull <= 0) events.push('crash');
}

// Refuel and patch up while parked on the strip; returns true when the
// tanks are full and the crew has finished with the tape and dope.
export function serviceOnStrip(plane, dt) {
  if (!plane.onGround || plane.speed > 4) return false;
  plane.fuel = Math.min(WORLD.fuelCapacity, plane.fuel + dt * 16);
  plane.hull = Math.min(WORLD.hullMax, plane.hull + dt * 9);
  if (plane.fuel > 1) plane.engineOn = true;
  return plane.fuel >= WORLD.fuelCapacity - 0.01;
}
