// Painting the Ember Isles: sky and sun, a projected heightfield mesh
// for islands and sea, then the dressing — villages, palms, lighthouse,
// clouds, gulls, ring gates, the drop circle and the home strip.

import { SKY_MOODS, COLOURS, RUNWAY, DROP_ZONE, clamp } from './config.js';
import {
  heightAt, groundColour, waterColour, hexToRgb, shade,
  HOUSES, PALMS, PINES, LIGHTHOUSE, CLOUDS, GULLS,
} from './terrain.js';
import { project } from './camera.js';
import { hash2 } from './random.js';

export function drawSky(ctx, camera, moodName, time) {
  const mood = SKY_MOODS[moodName];
  const { width, height } = camera;
  const grad = ctx.createLinearGradient(0, 0, 0, height * 0.72);
  grad.addColorStop(0, mood.top);
  grad.addColorStop(0.55, mood.mid);
  grad.addColorStop(1, mood.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  if (mood.stars > 0) drawStars(ctx, camera, mood.stars, time);
  drawSun(ctx, camera, mood, moodName);
  drawDistantIsles(ctx, camera, mood);
}

function drawStars(ctx, camera, strength, time) {
  ctx.save();
  for (let i = 0; i < 150; i++) {
    const sx = hash2(i, 11) * camera.width;
    const sy = hash2(i, 23) * camera.height * 0.5;
    const twinkle = 0.55 + 0.45 * Math.sin(time * 2 + i * 1.7);
    ctx.globalAlpha = strength * twinkle * 0.9;
    ctx.fillStyle = '#eaf2ff';
    const r = hash2(i, 37) < 0.12 ? 1.8 : 1;
    ctx.fillRect(sx, sy, r, r);
  }
  ctx.restore();
}

// The sun (or moon) hangs in the west; it swings across the sky as the
// pilot turns, which sells the heading better than any arrow.
function drawSun(ctx, camera, mood, moodName) {
  const sunBearing = moodName === 'night' ? 0.7 : -1.15; // west-ish
  const sunHeight = moodName === 'dusk' ? 0.06 : moodName === 'night' ? 0.5 : 0.62;
  const far = 9000;
  const p = project(
    camera,
    camera.x + Math.sin(sunBearing) * far,
    camera.alt + sunHeight * far * 0.55,
    camera.z + Math.cos(sunBearing) * far,
  );
  if (!p) return;
  const radius = moodName === 'night' ? 30 : 44;
  const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius * 3.1);
  glow.addColorStop(0, mood.sunGlow);
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(p.x - radius * 3.1, p.y - radius * 3.1, radius * 6.2, radius * 6.2);
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
  ctx.fillStyle = mood.sun;
  ctx.fill();
  if (moodName === 'night') {
    ctx.beginPath();
    ctx.arc(p.x - 13, p.y - 7, radius * 0.86, 0, Math.PI * 2);
    ctx.fillStyle = mood.mid;
    ctx.globalAlpha = 0.85;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

// Silhouette isles on the horizon, beyond the mesh, for depth.
function drawDistantIsles(ctx, camera, mood) {
  ctx.save();
  ctx.fillStyle = mood.fog + '0.55)';
  const isles = [
    { bearing: -2.4, width: 0.5, height: 46 },
    { bearing: -0.7, width: 0.36, height: 34 },
    { bearing: 0.9, width: 0.62, height: 54 },
    { bearing: 2.2, width: 0.44, height: 40 },
    { bearing: 3.0, width: 0.3, height: 28 },
  ];
  const horizonY = camera.height * 0.46 + Math.tan(-camera.pitch) * camera.focal * 0.4;
  for (const isle of isles) {
    let offset = isle.bearing - camera.heading;
    while (offset > Math.PI) offset -= Math.PI * 2;
    while (offset < -Math.PI) offset += Math.PI * 2;
    if (Math.abs(offset) > 1.5) continue;
    const cx = camera.width / 2 + Math.tan(offset) * camera.focal;
    const w = isle.width * camera.focal;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, horizonY);
    ctx.quadraticCurveTo(cx - w * 0.18, horizonY - isle.height, cx, horizonY - isle.height * 0.82);
    ctx.quadraticCurveTo(cx + w * 0.22, horizonY - isle.height * 0.6, cx + w / 2, horizonY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// The heightfield mesh: rows of vertices fanning out from the camera,
// spacing growing with distance, quads painted far to near. Water quads
// sit at sea level and sparkle; land quads take biome colours shaded by
// slope and fogged toward the horizon.
export function drawTerrain(ctx, camera, moodName, time) {
  const mood = SKY_MOODS[moodName];
  const fogRgb = hexToRgb(mood.horizon);
  const sinH = Math.sin(camera.heading);
  const cosH = Math.cos(camera.heading);
  const rows = [];
  const rowCount = 54;
  const colCount = 62;
  for (let r = 0; r < rowCount; r++) {
    const dist = 24 * Math.pow(1.108, r); // 24 m to about 6 km
    const row = [];
    for (let c = 0; c <= colCount; c++) {
      const t = (c / colCount) * 2 - 1;
      const lateral = t * dist * 1.22;
      const wx = camera.x + sinH * dist + cosH * lateral;
      const wz = camera.z + cosH * dist - sinH * lateral;
      const h = heightAt(wx, wz);
      const wy = Math.max(0, h);
      row.push({ wx, wz, h, wy, p: project(camera, wx, wy, wz), dist });
    }
    rows.push(row);
  }

  for (let r = rowCount - 2; r >= 0; r--) {
    for (let c = 0; c < colCount; c++) {
      const a = rows[r][c];
      const b = rows[r][c + 1];
      const d = rows[r + 1][c + 1];
      const e = rows[r + 1][c];
      if (!a.p || !b.p || !d.p || !e.p) continue;
      const avgH = (a.h + b.h + d.h + e.h) / 4;
      const dist = (a.dist + e.dist) / 2;
      let fogAmount = clamp((dist - 1500) / 5200, 0, 0.72);
      let colour;
      if (avgH < 0.6) {
        const sparkleCell = hash2(Math.floor(a.wx / 42), Math.floor(a.wz / 42));
        const sparkle = sparkleCell > 0.93
          ? (0.5 + 0.5 * Math.sin(time * 2.4 + sparkleCell * 40)) * clamp(1 - dist / 2600, 0, 1)
          : 0;
        colour = waterColour(-avgH, sparkle, mood);
        fogAmount = Math.max(fogAmount, clamp((dist - 900) / 4200, 0, 0.78));
      } else {
        const slope = Math.abs(e.h - a.h) / Math.max(1, e.dist - a.dist) +
          Math.abs(b.h - a.h) / Math.max(1, a.dist * 0.08);
        colour = groundColour((a.wx + d.wx) / 2, (a.wz + d.wz) / 2, avgH, slope);
        // Sun from the west: west-facing slopes catch the light.
        const westness = clamp(((a.h - b.h) / Math.max(1, a.dist * 0.08)) * 1.4, -0.3, 0.3);
        colour = colour.map((v) => v * (0.92 + westness) * mood.ambient);
      }
      ctx.beginPath();
      ctx.moveTo(a.p.x, a.p.y);
      ctx.lineTo(b.p.x, b.p.y);
      ctx.lineTo(d.p.x, d.p.y);
      ctx.lineTo(e.p.x, e.p.y);
      ctx.closePath();
      ctx.fillStyle = shade(colour, 1, fogRgb, fogAmount);
      ctx.fill();
      // A whisper of stroke hides seams between quads.
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
}

// ---- Dressing drawn as billboards, far to near ---------------------------

function visibleSorted(camera, items, maxDist) {
  const out = [];
  for (const item of items) {
    const dx = item.x - camera.x;
    const dz = item.z - camera.z;
    const dist = Math.hypot(dx, dz);
    if (dist > maxDist || dist < 12) continue;
    const p = project(camera, item.x, item.h, item.z);
    if (!p || p.x < -80 || p.x > camera.width + 80) continue;
    out.push({ item, p, dist });
  }
  out.sort((a, b) => b.dist - a.dist);
  return out;
}

const ROOF_COLOURS = ['#b5523c', '#c96f3b', '#8a4a56', '#a85f35'];
const WALL_COLOURS = ['#f2e3c2', '#e8d3ac', '#f6ecd8', '#dfc9a0'];

export function drawVillages(ctx, camera, moodName) {
  const mood = SKY_MOODS[moodName];
  for (const { item, p } of visibleSorted(camera, HOUSES, 3400)) {
    const w = item.size * p.scale;
    if (w < 2) continue;
    const wallH = w * 0.62;
    ctx.globalAlpha = clamp(1.15 - p.depth / 3400, 0.25, 1);
    ctx.fillStyle = WALL_COLOURS[item.roof];
    ctx.fillRect(p.x - w / 2, p.y - wallH, w, wallH);
    ctx.beginPath();
    ctx.moveTo(p.x - w * 0.62, p.y - wallH);
    ctx.lineTo(p.x, p.y - wallH - w * 0.52);
    ctx.lineTo(p.x + w * 0.62, p.y - wallH);
    ctx.closePath();
    ctx.fillStyle = ROOF_COLOURS[item.roof];
    ctx.fill();
    if (moodName === 'dusk' || moodName === 'night') {
      ctx.fillStyle = '#ffd98a';
      ctx.fillRect(p.x - w * 0.16, p.y - wallH * 0.62, w * 0.2, wallH * 0.3);
      ctx.fillRect(p.x + w * 0.08, p.y - wallH * 0.62, w * 0.2, wallH * 0.3);
    }
    ctx.globalAlpha = 1;
    void mood;
  }
}

export function drawTrees(ctx, camera) {
  for (const { item, p } of visibleSorted(camera, PALMS, 2600)) {
    const hgt = item.size * p.scale;
    if (hgt < 3) continue;
    const topX = p.x + item.lean * hgt;
    const topY = p.y - hgt;
    ctx.strokeStyle = '#7a5a3a';
    ctx.lineWidth = Math.max(1, hgt * 0.07);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.quadraticCurveTo(p.x + item.lean * hgt * 0.4, p.y - hgt * 0.6, topX, topY);
    ctx.stroke();
    ctx.strokeStyle = '#2e7d46';
    ctx.lineWidth = Math.max(1, hgt * 0.09);
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2 + item.seed * 3;
      const fx = topX + Math.cos(angle) * hgt * 0.52;
      const fy = topY + Math.sin(angle) * hgt * 0.16 + hgt * 0.2;
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.quadraticCurveTo(topX + Math.cos(angle) * hgt * 0.34, topY - hgt * 0.16, fx, fy);
      ctx.stroke();
    }
  }
  for (const { item, p } of visibleSorted(camera, PINES, 3000)) {
    const hgt = item.size * p.scale;
    if (hgt < 3) continue;
    ctx.fillStyle = '#245c3a';
    for (let tier = 0; tier < 3; tier++) {
      const w = hgt * (0.62 - tier * 0.16);
      const baseY = p.y - hgt * tier * 0.3;
      ctx.beginPath();
      ctx.moveTo(p.x - w / 2, baseY);
      ctx.lineTo(p.x, baseY - hgt * 0.52);
      ctx.lineTo(p.x + w / 2, baseY);
      ctx.closePath();
      ctx.fill();
    }
  }
}

export function drawLighthouse(ctx, camera, time, moodName) {
  const base = project(camera, LIGHTHOUSE.x, LIGHTHOUSE.h, LIGHTHOUSE.z);
  const top = project(camera, LIGHTHOUSE.x, LIGHTHOUSE.h + LIGHTHOUSE.height, LIGHTHOUSE.z);
  if (!base || !top || base.depth > 5200) return;
  const w = Math.max(3, 13 * base.scale);
  const bands = 5;
  for (let i = 0; i < bands; i++) {
    const y0 = base.y + (top.y - base.y) * (i / bands);
    const y1 = base.y + (top.y - base.y) * ((i + 1) / bands);
    const w0 = w * (1 - i * 0.09);
    const w1 = w * (1 - (i + 1) * 0.09);
    ctx.beginPath();
    ctx.moveTo(base.x - w0 / 2, y0);
    ctx.lineTo(base.x + w0 / 2, y0);
    ctx.lineTo(base.x + w1 / 2, y1);
    ctx.lineTo(base.x - w1 / 2, y1);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#d84a3c' : '#f6ecd8';
    ctx.fill();
  }
  // Lamp room and, after dark, a rotating beam.
  ctx.fillStyle = '#20303c';
  ctx.fillRect(top.x - w * 0.34, top.y - w * 0.5, w * 0.68, w * 0.5);
  const lit = moodName === 'dusk' || moodName === 'night';
  ctx.beginPath();
  ctx.arc(top.x, top.y - w * 0.25, w * 0.2, 0, Math.PI * 2);
  ctx.fillStyle = lit ? '#ffe9a8' : '#9fc4d8';
  ctx.fill();
  if (lit) {
    const sweep = Math.sin(time * 0.55);
    const beamLen = 340 * base.scale;
    const grad = ctx.createLinearGradient(top.x, top.y, top.x + sweep * beamLen, top.y + beamLen * 0.16);
    grad.addColorStop(0, 'rgba(255,233,168,0.5)');
    grad.addColorStop(1, 'rgba(255,233,168,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(top.x, top.y - w * 0.25);
    ctx.lineTo(top.x + sweep * beamLen, top.y + beamLen * 0.05);
    ctx.lineTo(top.x + sweep * beamLen, top.y + beamLen * 0.3);
    ctx.closePath();
    ctx.fill();
  }
}

export function drawClouds(ctx, camera, time, moodName) {
  const tint = moodName === 'dusk' ? 'rgba(255,205,175,'
    : moodName === 'night' ? 'rgba(120,145,185,'
    : 'rgba(255,255,255,';
  const drift = (time * 6) % 11000;
  const items = CLOUDS.map((cloud) => ({
    ...cloud,
    x: ((cloud.x + drift + 5200) % 11000) - 5200,
    h: cloud.alt,
  }));
  for (const { item, p } of visibleSorted(camera, items, 7000)) {
    const w = item.size * p.scale;
    if (w < 14 || p.depth < 380) continue;
    const alpha = clamp(0.85 - p.depth / 9000, 0.18, 0.8);
    for (let i = 0; i < item.puffs; i++) {
      const off = (hash2(i, Math.floor(item.seed * 997)) - 0.5) * w * 0.72;
      const lift = (hash2(i, 55) - 0.5) * w * 0.22;
      const r = w * (0.2 + hash2(i, 71) * 0.18);
      ctx.beginPath();
      ctx.ellipse(p.x + off, p.y + lift, r, r * 0.66, 0, 0, Math.PI * 2);
      ctx.fillStyle = `${tint}${alpha})`;
      ctx.fill();
    }
    // Flat-ish shaded belly.
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + w * 0.1, w * 0.46, w * 0.13, 0, 0, Math.PI * 2);
    ctx.fillStyle = moodName === 'night' ? 'rgba(70,95,140,0.25)' : 'rgba(180,205,225,0.22)';
    ctx.fill();
  }
}

export function drawGulls(ctx, camera, time) {
  ctx.strokeStyle = 'rgba(250,252,255,0.9)';
  ctx.lineWidth = 2;
  for (const gull of GULLS) {
    const angle = gull.phase + time * gull.speed;
    const x = gull.cx + Math.cos(angle) * gull.radius;
    const z = gull.cz + Math.sin(angle) * gull.radius;
    const p = project(camera, x, gull.alt + Math.sin(time * 0.9 + gull.phase) * 8, z);
    if (!p || p.depth > 1600) continue;
    const w = clamp(9 * p.scale, 3, 26);
    const flap = Math.sin(time * 7 + gull.phase * 9) * w * 0.4;
    ctx.beginPath();
    ctx.moveTo(p.x - w, p.y - flap);
    ctx.quadraticCurveTo(p.x - w * 0.4, p.y + w * 0.18, p.x, p.y);
    ctx.quadraticCurveTo(p.x + w * 0.4, p.y + w * 0.18, p.x + w, p.y - flap);
    ctx.stroke();
  }
}

// ---- Gates, drop circle and strip ---------------------------------------

// A ring gate: a gold torus drawn as a projected circle facing the route.
// The next gate pulses and carries a beacon column so it can be found.
export function drawRingGate(ctx, camera, gate, state, time, routeHeading) {
  const centre = project(camera, gate.x, gate.alt, gate.z);
  if (!centre || centre.depth > 6500) return;
  const rightX = Math.cos(routeHeading);
  const rightZ = -Math.sin(routeHeading);
  const points = [];
  const segments = 36;
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const wx = gate.x + rightX * Math.cos(a) * gate.radius;
    const wz = gate.z + rightZ * Math.cos(a) * gate.radius;
    const wy = gate.alt + Math.sin(a) * gate.radius;
    const p = project(camera, wx, wy, wz);
    if (!p) return;
    points.push(p);
  }
  const isNext = state === 'next';
  const pulse = isNext ? 0.75 + 0.25 * Math.sin(time * 4) : 1;
  if (isNext) {
    // Beacon column to the sea so the gate reads from far off.
    const foot = project(camera, gate.x, Math.max(0, heightAt(gate.x, gate.z)), gate.z);
    if (foot) {
      const grad = ctx.createLinearGradient(0, centre.y, 0, foot.y);
      grad.addColorStop(0, 'rgba(255,217,77,0.4)');
      grad.addColorStop(1, 'rgba(255,217,77,0)');
      ctx.fillStyle = grad;
      const bw = Math.max(2, gate.radius * 0.5 * centre.scale);
      ctx.fillRect(centre.x - bw / 2, centre.y, bw, foot.y - centre.y);
    }
  }
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.strokeStyle = state === 'done' ? 'rgba(125,255,176,0.4)'
    : isNext ? COLOURS.ringGold : COLOURS.ringDim;
  ctx.globalAlpha = pulse;
  ctx.lineWidth = clamp(gate.radius * 0.16 * centre.scale, 2, 15);
  ctx.stroke();
  ctx.lineWidth = Math.max(1, ctx.lineWidth * 0.4);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.stroke();
  ctx.globalAlpha = 1;
  // Chevrons on the next gate, pointing the way through.
  if (isNext && centre.depth < 2200) {
    ctx.fillStyle = COLOURS.ringGold;
    const s = clamp(11 * centre.scale, 5, 30);
    const bob = Math.sin(time * 3) * s * 0.22;
    ctx.beginPath();
    ctx.moveTo(centre.x - s, centre.y - s * 1.7 + bob);
    ctx.lineTo(centre.x + s, centre.y - s * 1.7 + bob);
    ctx.lineTo(centre.x, centre.y - s * 0.75 + bob);
    ctx.closePath();
    ctx.fill();
  }
}

export function drawDropZone(ctx, camera, time, active) {
  const ground = Math.max(0, heightAt(DROP_ZONE.x, DROP_ZONE.z));
  const centre = project(camera, DROP_ZONE.x, ground + 1, DROP_ZONE.z);
  if (!centre || centre.depth > 6500) return;
  for (const frac of [1, 0.62, 0.3]) {
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const p = project(
        camera,
        DROP_ZONE.x + Math.cos(a) * DROP_ZONE.radius * frac,
        ground + 1.5,
        DROP_ZONE.z + Math.sin(a) * DROP_ZONE.radius * frac,
      );
      if (!p) continue;
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.strokeStyle = active ? 'rgba(255,120,90,0.95)' : 'rgba(255,160,120,0.4)';
    ctx.lineWidth = clamp(5 * centre.scale, 1.5, 7);
    ctx.stroke();
  }
  if (active) {
    const top = project(camera, DROP_ZONE.x, ground + 210, DROP_ZONE.z);
    if (top) {
      const grad = ctx.createLinearGradient(0, top.y, 0, centre.y);
      grad.addColorStop(0, 'rgba(255,120,90,0)');
      grad.addColorStop(1, 'rgba(255,120,90,0.4)');
      ctx.fillStyle = grad;
      const bw = Math.max(2, 26 * centre.scale);
      ctx.fillRect(centre.x - bw / 2, top.y, bw, centre.y - top.y);
    }
    void time;
  }
}

// The home strip: graded bench, asphalt, threshold bars, centreline,
// edge lights and a windsock that tells the truth about the trades.
export function drawRunway(ctx, camera, time, moodName) {
  const corners = [
    [-RUNWAY.width / 2, -RUNWAY.length / 2],
    [RUNWAY.width / 2, -RUNWAY.length / 2],
    [RUNWAY.width / 2, RUNWAY.length / 2],
    [-RUNWAY.width / 2, RUNWAY.length / 2],
  ].map(([dx, dz]) => project(camera, RUNWAY.x + dx, RUNWAY.elevation + 0.4, RUNWAY.z + dz));
  if (corners.some((p) => !p)) return;
  if (corners[0].depth > 7000) return;
  ctx.beginPath();
  corners.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = '#4a5058';
  ctx.fill();
  ctx.strokeStyle = 'rgba(246,236,216,0.9)';
  ctx.lineWidth = clamp(2.4 * corners[0].scale, 1, 4);
  ctx.stroke();

  // Threshold piano keys at the south end, centreline dashes north.
  ctx.fillStyle = 'rgba(250,248,240,0.95)';
  for (let i = 0; i < 6; i++) {
    const dx = -RUNWAY.width / 2 + 5 + i * ((RUNWAY.width - 10) / 5);
    quadOnStrip(ctx, camera, dx - 1.6, -RUNWAY.length / 2 + 8, dx + 1.6, -RUNWAY.length / 2 + 44);
  }
  for (let z = -RUNWAY.length / 2 + 80; z < RUNWAY.length / 2 - 40; z += 64) {
    quadOnStrip(ctx, camera, -1.3, z, 1.3, z + 34);
  }
  // Touchdown zone marks.
  quadOnStrip(ctx, camera, -9, -RUNWAY.length / 2 + 110, -5, -RUNWAY.length / 2 + 150);
  quadOnStrip(ctx, camera, 5, -RUNWAY.length / 2 + 110, 9, -RUNWAY.length / 2 + 150);

  // Edge lights, lit from afternoon on.
  const lit = moodName !== 'morning' && moodName !== 'midday';
  for (let z = -RUNWAY.length / 2; z <= RUNWAY.length / 2; z += 62) {
    for (const side of [-1, 1]) {
      const p = project(camera, RUNWAY.x + side * (RUNWAY.width / 2 + 4), RUNWAY.elevation + 1.6, RUNWAY.z + z);
      if (!p) continue;
      const r = clamp(1.7 * p.scale, 1, 5);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = lit ? '#ffd98a' : '#cfd8dc';
      ctx.fill();
      if (lit) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 2.6, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,217,138,0.22)';
        ctx.fill();
      }
    }
  }
  drawWindsock(ctx, camera, time);
  drawHangar(ctx, camera);
}

function quadOnStrip(ctx, camera, x0, z0, x1, z1) {
  const pts = [
    project(camera, RUNWAY.x + x0, RUNWAY.elevation + 0.7, RUNWAY.z + z0),
    project(camera, RUNWAY.x + x1, RUNWAY.elevation + 0.7, RUNWAY.z + z0),
    project(camera, RUNWAY.x + x1, RUNWAY.elevation + 0.7, RUNWAY.z + z1),
    project(camera, RUNWAY.x + x0, RUNWAY.elevation + 0.7, RUNWAY.z + z1),
  ];
  if (pts.some((p) => !p)) return;
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fill();
}

function drawWindsock(ctx, camera, time) {
  const baseX = RUNWAY.x + RUNWAY.width / 2 + 26;
  const baseZ = RUNWAY.z - RUNWAY.length / 2 + 70;
  const base = project(camera, baseX, RUNWAY.elevation, baseZ);
  const top = project(camera, baseX, RUNWAY.elevation + 17, baseZ);
  if (!base || !top || base.depth > 3600) return;
  ctx.strokeStyle = '#e8e2d2';
  ctx.lineWidth = clamp(1.1 * base.scale, 1, 3);
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(top.x, top.y);
  ctx.stroke();
  const flutter = Math.sin(time * 5.2) * 0.14;
  const len = clamp(15 * base.scale, 4, 44);
  const droop = len * 0.22;
  for (let i = 0; i < 3; i++) {
    const t0 = i / 3;
    const t1 = (i + 1) / 3;
    ctx.beginPath();
    ctx.moveTo(top.x + len * t0, top.y + droop * t0 * t0 + flutter * len * t0);
    ctx.lineTo(top.x + len * t1, top.y + droop * t1 * t1 + flutter * len * t1);
    ctx.lineTo(top.x + len * t1, top.y + droop * t1 * t1 + flutter * len * t1 + len * (0.2 - t1 * 0.1));
    ctx.lineTo(top.x + len * t0, top.y + droop * t0 * t0 + flutter * len * t0 + len * (0.2 - t0 * 0.1));
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#e86a3c' : '#f6ecd8';
    ctx.fill();
  }
}

function drawHangar(ctx, camera) {
  const hx = RUNWAY.x - RUNWAY.width / 2 - 58;
  const hz = RUNWAY.z - 40;
  const ground = RUNWAY.elevation;
  const left = project(camera, hx - 30, ground, hz);
  const right = project(camera, hx + 30, ground, hz);
  const peak = project(camera, hx, ground + 24, hz);
  if (!left || !right || !peak || left.depth > 4200) return;
  ctx.beginPath();
  ctx.moveTo(left.x, left.y);
  ctx.lineTo(left.x, left.y - (left.y - peak.y) * 0.55);
  ctx.quadraticCurveTo(peak.x, peak.y - (left.y - peak.y) * 0.25, right.x, right.y - (right.y - peak.y) * 0.55);
  ctx.lineTo(right.x, right.y);
  ctx.closePath();
  ctx.fillStyle = '#8a6a4e';
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,40,26,0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Door, with the post office sign above it.
  const doorW = (right.x - left.x) * 0.44;
  ctx.fillStyle = '#4c3a2a';
  ctx.fillRect((left.x + right.x) / 2 - doorW / 2, peak.y + (left.y - peak.y) * 0.42, doorW, left.y - peak.y - (left.y - peak.y) * 0.42);
  if (left.depth < 1500) {
    ctx.fillStyle = '#f6ecd8';
    ctx.font = `700 ${clamp(7 * left.scale, 6, 20)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillText('ARUNIKA AIR POST', peak.x, peak.y + (left.y - peak.y) * 0.3);
  }
}
