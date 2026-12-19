// Chase camera and world-to-screen projection. The camera rides behind
// and above the mail plane, banks a little with her, and never fights
// the pilot: heading follows with a soft lag, pitch only part-way.

import { clamp } from './config.js';

export function createCamera() {
  return {
    x: 0, z: -1560, alt: 280,
    heading: 0, pitch: -0.1, roll: 0,
    width: 1280, height: 720, focal: 640,
  };
}

// Ease the camera toward its station behind the plane. `snap` teleports
// (used by screenshot scenes and restarts).
export function updateCamera(camera, plane, dt, snap = false) {
  const back = 34;
  const up = 10.5;
  const targetX = plane.x - Math.sin(plane.heading) * back;
  const targetZ = plane.z - Math.cos(plane.heading) * back;
  const targetAlt = plane.alt + up - Math.sin(plane.pitch) * 14;
  const targetPitch = plane.pitch * 0.52 - 0.13;
  if (snap) {
    camera.x = targetX; camera.z = targetZ; camera.alt = targetAlt;
    camera.heading = plane.heading;
    camera.pitch = targetPitch;
    camera.roll = plane.roll * 0.26;
    return;
  }
  const posK = Math.min(1, dt * 5.5);
  camera.x += (targetX - camera.x) * posK;
  camera.z += (targetZ - camera.z) * posK;
  camera.alt += (targetAlt - camera.alt) * Math.min(1, dt * 4.2);
  let dh = plane.heading - camera.heading;
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;
  camera.heading += dh * Math.min(1, dt * 4.6);
  camera.pitch += (targetPitch - camera.pitch) * Math.min(1, dt * 3.6);
  camera.roll += (plane.roll * 0.26 - camera.roll) * Math.min(1, dt * 3.8);
}

export function resizeCamera(camera, width, height) {
  camera.width = width;
  camera.height = height;
  camera.focal = height * 0.92;
}

// Project a world point. Returns {x, y, depth, scale} in screen pixels,
// or null when the point is behind the camera. Screen y grows downward;
// the horizon sits a little above centre so the terrain fills the frame.
export function project(camera, wx, wy, wz) {
  const dx = wx - camera.x;
  const dy = wy - camera.alt;
  const dz = wz - camera.z;
  const sinH = Math.sin(camera.heading);
  const cosH = Math.cos(camera.heading);
  // Camera-space: right, up, forward (before pitch).
  const right = dx * cosH - dz * sinH;
  const forwardFlat = dx * sinH + dz * cosH;
  const sinP = Math.sin(camera.pitch);
  const cosP = Math.cos(camera.pitch);
  const forward = forwardFlat * cosP + dy * sinP;
  if (forward < 4) return null;
  const up = dy * cosP - forwardFlat * sinP;
  // Roll the whole frame a touch with the bank.
  const sinR = Math.sin(camera.roll);
  const cosR = Math.cos(camera.roll);
  const rolledRight = right * cosR - up * sinR;
  const rolledUp = right * sinR + up * cosR;
  return {
    x: camera.width / 2 + (rolledRight / forward) * camera.focal,
    y: camera.height * 0.46 - (rolledUp / forward) * camera.focal,
    depth: forward,
    scale: camera.focal / forward,
  };
}

// Where a world point sits relative to the nose, for the target arrow:
// bearing offset in radians and distance in metres.
export function relativeBearing(plane, wx, wz) {
  const dx = wx - plane.x;
  const dz = wz - plane.z;
  const bearing = Math.atan2(dx, dz);
  let offset = bearing - plane.heading;
  while (offset > Math.PI) offset -= Math.PI * 2;
  while (offset < -Math.PI) offset += Math.PI * 2;
  return { offset, distance: Math.hypot(dx, dz) };
}

export function shakeOffset(plane, time) {
  const s = clamp(plane.shake, 0, 1) * 7;
  if (s <= 0.05) return { x: 0, y: 0 };
  return {
    x: Math.sin(time * 61) * s,
    y: Math.cos(time * 53) * s * 0.8,
  };
}
