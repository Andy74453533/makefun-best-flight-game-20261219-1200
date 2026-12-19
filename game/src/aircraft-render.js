// The mail plane herself, drawn from the chase view: a cream-and-teal
// high-wing monoplane with a radial cowl, spinning prop, mail sacks in
// the cabin, wingtip strobes and a contrail when she climbs hard.

import { clamp } from './config.js';
import { project } from './camera.js';
import { heightAt } from './terrain.js';

// Contrail / dust particles, pooled and recycled.
export const particles = [];

export function emitParticles(plane, dt, time) {
  const climbing = plane.vspeed > 3.5 && plane.alt > 300;
  const dusty = plane.onGround && plane.speed > 26;
  if ((climbing || dusty) && Math.random() < dt * 40) {
    particles.push({
      x: plane.x + (Math.random() - 0.5) * 8,
      z: plane.z + (Math.random() - 0.5) * 8,
      alt: plane.alt - 1,
      life: 0,
      maxLife: dusty ? 1.4 : 3.2,
      size: dusty ? 3.5 : 2.2,
      dust: dusty,
    });
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life += dt;
    p.alt += dt * (p.dust ? 1.6 : 0.7);
    p.x += dt * 3.2;
    if (p.life > p.maxLife) particles.splice(i, 1);
  }
  void time;
}

export function drawParticles(ctx, camera) {
  for (const p of particles) {
    const s = project(camera, p.x, p.alt, p.z);
    if (!s) continue;
    const t = p.life / p.maxLife;
    const r = (p.size + t * 9) * s.scale;
    ctx.beginPath();
    ctx.arc(s.x, s.y, Math.max(1, r), 0, Math.PI * 2);
    ctx.fillStyle = p.dust
      ? `rgba(214,192,150,${0.34 * (1 - t)})`
      : `rgba(255,255,255,${0.4 * (1 - t)})`;
    ctx.fill();
  }
}

// Her shadow on the ground or sea: the cheapest, best altitude cue.
export function drawPlaneShadow(ctx, camera, plane) {
  const ground = Math.max(0, heightAt(plane.x, plane.z));
  const heightAbove = plane.alt - ground;
  if (heightAbove > 420) return;
  const p = project(camera, plane.x + heightAbove * 0.32, ground + 0.6, plane.z);
  if (!p) return;
  const w = clamp(15 * p.scale, 4, 130);
  const alpha = clamp(0.42 - heightAbove / 1100, 0.06, 0.42);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(-plane.roll * 0.4);
  ctx.beginPath();
  ctx.ellipse(0, 0, w, w * 0.24, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(10,30,40,${alpha})`;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, 0, w * 0.24, w * 0.52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Draw the aircraft centred low in the frame. `view` carries the screen
// anchor and size so the HUD and screenshots share one composition.
export function drawAircraft(ctx, camera, plane, time, view) {
  const cx = view.x;
  const cy = view.y + Math.sin(time * 1.7) * 2.2; // gentle bob in the trades
  const s = view.size;                            // half wingspan in pixels
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.58);
  const pitchSquash = 1 - Math.abs(plane.pitch) * 0.34;
  ctx.scale(1, pitchSquash);

  drawWing(ctx, s, plane);
  drawTailplane(ctx, s);
  drawFuselage(ctx, s, plane);
  drawFin(ctx, s);
  drawCanopy(ctx, s);
  drawPropeller(ctx, s, plane);
  drawDetails(ctx, s, plane, time);

  ctx.restore();
  void camera;
}

function wingPath(ctx, s, side) {
  // High wing with a tapered tip and aileron line, seen from behind-above.
  ctx.beginPath();
  ctx.moveTo(side * s * 0.1, -s * 0.16);
  ctx.lineTo(side * s * 0.97, -s * 0.055);
  ctx.quadraticCurveTo(side * s * 1.02, -s * 0.01, side * s * 0.96, s * 0.045);
  ctx.lineTo(side * s * 0.14, s * 0.1);
  ctx.closePath();
}

function drawWing(ctx, s, plane) {
  for (const side of [-1, 1]) {
    wingPath(ctx, s, side);
    const grad = ctx.createLinearGradient(0, -s * 0.18, 0, s * 0.12);
    grad.addColorStop(0, '#fdf6e3');
    grad.addColorStop(0.55, '#f3e5c3');
    grad.addColorStop(1, '#d9c49a');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(96,74,44,0.55)';
    ctx.lineWidth = Math.max(1, s * 0.012);
    ctx.stroke();
    // Teal tip band and a red aileron stripe.
    ctx.save();
    wingPath(ctx, s, side);
    ctx.clip();
    ctx.fillStyle = '#177e7a';
    ctx.fillRect(side > 0 ? s * 0.8 : -s * 1.04, -s * 0.2, s * 0.24, s * 0.34);
    ctx.fillStyle = 'rgba(216,74,60,0.85)';
    ctx.fillRect(side > 0 ? s * 0.3 : -s * 0.78, s * 0.055, s * 0.48, s * 0.028);
    // Rib stitching lines.
    ctx.strokeStyle = 'rgba(140,116,76,0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 5; i++) {
      const x = side * s * (0.16 + i * 0.15);
      ctx.beginPath();
      ctx.moveTo(x, -s * 0.15 + i * s * 0.012);
      ctx.lineTo(x, s * 0.09 - i * s * 0.006);
      ctx.stroke();
    }
    ctx.restore();
    // Wing strut down to the fuselage.
    ctx.strokeStyle = '#8a6a44';
    ctx.lineWidth = Math.max(1.4, s * 0.022);
    ctx.beginPath();
    ctx.moveTo(side * s * 0.52, s * 0.05);
    ctx.lineTo(side * s * 0.13, s * 0.3);
    ctx.stroke();
    // Aileron deflection with roll input.
    const deflect = plane.roll * side * s * 0.05;
    ctx.strokeStyle = 'rgba(96,74,44,0.7)';
    ctx.lineWidth = Math.max(1, s * 0.014);
    ctx.beginPath();
    ctx.moveTo(side * s * 0.55, s * 0.075 + deflect);
    ctx.lineTo(side * s * 0.94, s * 0.04 + deflect);
    ctx.stroke();
  }
}

function drawTailplane(ctx, s) {
  // Tailplane and fin, nearer the camera and lower in frame.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * s * 0.05, s * 0.42);
    ctx.lineTo(side * s * 0.42, s * 0.47);
    ctx.quadraticCurveTo(side * s * 0.46, s * 0.52, side * s * 0.4, s * 0.56);
    ctx.lineTo(side * s * 0.06, s * 0.54);
    ctx.closePath();
    ctx.fillStyle = '#f3e5c3';
    ctx.fill();
    ctx.strokeStyle = 'rgba(96,74,44,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#177e7a';
    ctx.fillRect(side > 0 ? s * 0.33 : -s * 0.43, s * 0.44, s * 0.1, s * 0.13);
  }
}

function drawFin(ctx, s) {
  // Fin rising toward the camera with the post horn roundel.
  ctx.beginPath();
  ctx.moveTo(-s * 0.035, s * 0.56);
  ctx.quadraticCurveTo(-s * 0.04, s * 0.2, 0, s * 0.14);
  ctx.quadraticCurveTo(s * 0.04, s * 0.2, s * 0.035, s * 0.56);
  ctx.closePath();
  const grad = ctx.createLinearGradient(-s * 0.05, 0, s * 0.05, 0);
  grad.addColorStop(0, '#0f5f5c');
  grad.addColorStop(0.5, '#1b9891');
  grad.addColorStop(1, '#0f5f5c');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, s * 0.36, s * 0.052, 0, Math.PI * 2);
  ctx.fillStyle = '#fdf6e3';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, s * 0.36, s * 0.034, 0, Math.PI * 2);
  ctx.fillStyle = '#d84a3c';
  ctx.fill();
}

function drawFuselage(ctx, s, plane) {
  // Tapered body from tail (near, low) to cowl (far, high in frame).
  ctx.beginPath();
  ctx.moveTo(-s * 0.075, s * 0.58);
  ctx.quadraticCurveTo(-s * 0.17, s * 0.22, -s * 0.155, -s * 0.05);
  ctx.quadraticCurveTo(-s * 0.14, -s * 0.3, -s * 0.1, -s * 0.42);
  ctx.lineTo(s * 0.1, -s * 0.42);
  ctx.quadraticCurveTo(s * 0.14, -s * 0.3, s * 0.155, -s * 0.05);
  ctx.quadraticCurveTo(s * 0.17, s * 0.22, s * 0.075, s * 0.58);
  ctx.quadraticCurveTo(0, s * 0.64, -s * 0.075, s * 0.58);
  ctx.closePath();
  ctx.fillStyle = '#f6ecd8';
  ctx.fill();
  const shadeGrad = ctx.createLinearGradient(-s * 0.17, 0, s * 0.17, 0);
  shadeGrad.addColorStop(0, 'rgba(120,92,54,0.5)');
  shadeGrad.addColorStop(0.32, 'rgba(255,252,240,0.12)');
  shadeGrad.addColorStop(0.62, 'rgba(255,255,255,0)');
  shadeGrad.addColorStop(1, 'rgba(120,92,54,0.45)');
  ctx.fillStyle = shadeGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(96,74,44,0.6)';
  ctx.lineWidth = Math.max(1, s * 0.012);
  ctx.stroke();

  // Teal cheatline sweeping to the tail.
  ctx.beginPath();
  ctx.moveTo(-s * 0.155, s * 0.02);
  ctx.quadraticCurveTo(0, s * 0.1, s * 0.155, s * 0.02);
  ctx.lineTo(s * 0.12, s * 0.34);
  ctx.quadraticCurveTo(0, s * 0.42, -s * 0.12, s * 0.34);
  ctx.closePath();
  ctx.fillStyle = 'rgba(23,126,122,0.9)';
  ctx.fill();

  // Fixed gear legs and spats peeking below the wing.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#6e5638';
    ctx.lineWidth = Math.max(1.6, s * 0.03);
    ctx.beginPath();
    ctx.moveTo(side * s * 0.1, s * 0.18);
    ctx.lineTo(side * s * 0.24, s * 0.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(side * s * 0.25, s * 0.45, s * 0.055, s * 0.1, side * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = '#177e7a';
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,50,48,0.7)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  void plane;
}

function drawCanopy(ctx, s) {
  // Greenhouse canopy with the pilot's helmet and mail sacks behind.
  ctx.beginPath();
  ctx.moveTo(-s * 0.105, s * 0.06);
  ctx.quadraticCurveTo(-s * 0.115, -s * 0.22, -s * 0.055, -s * 0.3);
  ctx.quadraticCurveTo(0, -s * 0.35, s * 0.055, -s * 0.3);
  ctx.quadraticCurveTo(s * 0.115, -s * 0.22, s * 0.105, s * 0.06);
  ctx.quadraticCurveTo(0, s * 0.12, -s * 0.105, s * 0.06);
  ctx.closePath();
  const glass = ctx.createLinearGradient(-s * 0.11, -s * 0.3, s * 0.11, s * 0.1);
  glass.addColorStop(0, 'rgba(190,228,244,0.95)');
  glass.addColorStop(0.45, 'rgba(96,156,190,0.9)');
  glass.addColorStop(1, 'rgba(52,96,128,0.95)');
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.strokeStyle = 'rgba(32,48,60,0.75)';
  ctx.lineWidth = Math.max(1, s * 0.014);
  ctx.stroke();
  // Pilot: leather helmet, scarf streaming in the slipstream.
  ctx.beginPath();
  ctx.arc(0, -s * 0.13, s * 0.052, 0, Math.PI * 2);
  ctx.fillStyle = '#7a4a2c';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -s * 0.145, s * 0.04, Math.PI, Math.PI * 2);
  ctx.fillStyle = '#96603a';
  ctx.fill();
  ctx.strokeStyle = '#d84a3c';
  ctx.lineWidth = Math.max(2, s * 0.032);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(s * 0.03, -s * 0.08);
  ctx.quadraticCurveTo(s * 0.12, -s * 0.02, s * 0.1, s * 0.1);
  ctx.stroke();
  ctx.lineCap = 'butt';
  // Mail sacks bulging behind the seat.
  ctx.beginPath();
  ctx.ellipse(-s * 0.045, s * 0.045, s * 0.045, s * 0.05, 0.3, 0, Math.PI * 2);
  ctx.ellipse(s * 0.05, s * 0.05, s * 0.04, s * 0.045, -0.3, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(201,141,75,0.9)';
  ctx.fill();
  // Canopy frame bars and a sky glint.
  ctx.strokeStyle = 'rgba(32,48,60,0.55)';
  ctx.lineWidth = Math.max(1, s * 0.01);
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.34);
  ctx.lineTo(0, s * 0.09);
  ctx.moveTo(-s * 0.1, -s * 0.1);
  ctx.quadraticCurveTo(0, -s * 0.04, s * 0.1, -s * 0.1);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-s * 0.045, -s * 0.2, s * 0.028, s * 0.07, 0.4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.fill();
}

function drawPropeller(ctx, s, plane) {
  // Radial cowl ring and the blurred prop disc ahead of the nose.
  const noseY = -s * 0.44;
  ctx.beginPath();
  ctx.ellipse(0, noseY, s * 0.115, s * 0.075, 0, 0, Math.PI * 2);
  const cowl = ctx.createRadialGradient(0, noseY, s * 0.01, 0, noseY, s * 0.12);
  cowl.addColorStop(0, '#2a2f36');
  cowl.addColorStop(0.72, '#454c56');
  cowl.addColorStop(1, '#177e7a');
  ctx.fillStyle = cowl;
  ctx.fill();
  if (plane.engineOn && plane.throttle > 0.04) {
    const discR = s * 0.34;
    const disc = ctx.createRadialGradient(0, noseY, discR * 0.12, 0, noseY, discR);
    disc.addColorStop(0, 'rgba(40,44,52,0.06)');
    disc.addColorStop(0.8, 'rgba(40,44,52,0.16)');
    disc.addColorStop(1, 'rgba(40,44,52,0.3)');
    ctx.beginPath();
    ctx.ellipse(0, noseY, discR, discR * 0.3, 0, 0, Math.PI * 2);
    ctx.fillStyle = disc;
    ctx.fill();
    // Two blade ghosts sweeping the disc.
    ctx.strokeStyle = 'rgba(30,34,40,0.5)';
    ctx.lineWidth = Math.max(2, s * 0.035);
    ctx.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const a = plane.propPhase + i * Math.PI;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * discR * 0.14, noseY + Math.sin(a) * discR * 0.05);
      ctx.lineTo(Math.cos(a) * discR * 0.97, noseY + Math.sin(a) * discR * 0.29);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
    // Exhaust shimmer at full throttle.
    if (plane.throttle > 0.82) {
      ctx.beginPath();
      ctx.ellipse(s * 0.13, noseY + s * 0.05, s * 0.05, s * 0.025, 0.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,170,80,0.35)';
      ctx.fill();
    }
  }
  ctx.beginPath();
  ctx.arc(0, noseY, s * 0.032, 0, Math.PI * 2);
  ctx.fillStyle = '#d8b25c';
  ctx.fill();
}

function drawDetails(ctx, s, plane, time) {
  // Wingtip navigation lights: red left, green right, strobe flash.
  const strobe = (time % 1.4) < 0.07;
  const lights = [
    { x: -s * 0.99, colour: '#ff5040' },
    { x: s * 0.99, colour: '#40ff80' },
  ];
  for (const light of lights) {
    ctx.beginPath();
    ctx.arc(light.x, -s * 0.01, Math.max(2, s * 0.02), 0, Math.PI * 2);
    ctx.fillStyle = light.colour;
    ctx.fill();
    if (strobe) {
      ctx.beginPath();
      ctx.arc(light.x, -s * 0.01, s * 0.07, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fill();
    }
  }
  // Damage smoke when the hull is hurt.
  if (plane.hull < 45) {
    const puffs = 5;
    for (let i = 0; i < puffs; i++) {
      const t = ((time * 0.9 + i / puffs) % 1);
      ctx.beginPath();
      ctx.arc(s * 0.06 + t * s * 0.22, -s * 0.4 + t * s * 0.5, s * (0.03 + t * 0.09), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(52,52,58,${0.4 * (1 - t)})`;
      ctx.fill();
    }
  }
  // Registration on the rear fuselage.
  ctx.fillStyle = 'rgba(32,48,60,0.85)';
  ctx.font = `700 ${Math.max(7, s * 0.055)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillText('PK-ARA', 0, s * 0.5);
}
