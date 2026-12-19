// Instruments that look flown: airspeed and altitude tapes, a compass
// ribbon, pitch ladder, throttle/fuel/hull gauges, a chart minimap and
// the mission banner. Everything is drawn; nothing is a DOM overlay.

import {
  COLOURS, WORLD, ISLANDS, RUNWAY, clamp, headingDegrees, pad3, formatClock,
} from './config.js';
import { currentLeg, currentTarget } from './missions.js';
import { relativeBearing } from './camera.js';

const FONT = '"Trebuchet MS", Verdana, sans-serif';

function panel(ctx, x, y, w, h, radius = 10) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = COLOURS.hudPanel;
  ctx.fill();
  ctx.strokeStyle = COLOURS.hudPanelEdge;
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function label(ctx, text, x, y, size = 12, colour = COLOURS.hudGreen, align = 'center') {
  ctx.font = `700 ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

export function drawHud(ctx, view, plane, sortie, time) {
  drawCompassTape(ctx, view, plane);
  drawSpeedTape(ctx, view, plane);
  drawAltitudeTape(ctx, view, plane);
  drawPitchLadder(ctx, view, plane);
  drawGauges(ctx, view, plane);
  drawMinimap(ctx, view, plane, sortie);
  drawMissionBanner(ctx, view, sortie, plane);
  drawTargetArrow(ctx, view, plane, sortie, time);
  drawWarnings(ctx, view, plane, time);
}

// Compass ribbon across the top centre, cardinals spelled out.
function drawCompassTape(ctx, view, plane) {
  const w = Math.min(460, view.width * 0.42);
  const x = view.width / 2 - w / 2;
  const y = 14;
  panel(ctx, x, y, w, 44, 10);
  const heading = headingDegrees(plane.heading);
  const pxPerDeg = w / 120;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, w - 6, 38, 8);
  ctx.clip();
  const firstDeg = Math.ceil((heading - 70) / 5) * 5;
  for (let raw = firstDeg; raw <= heading + 70; raw += 5) {
    const d = raw - heading;
    const deg = ((raw % 360) + 360) % 360;
    const tx = view.width / 2 + d * pxPerDeg;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? COLOURS.hudGreen : 'rgba(125,255,176,0.45)';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(tx, y + 30);
    ctx.lineTo(tx, y + (major ? 18 : 24));
    ctx.stroke();
    if (major) {
      const names = { 0: 'N', 30: '03', 60: '06', 90: 'E', 120: '12', 150: '15', 180: 'S', 210: '21', 240: '24', 270: 'W', 300: '30', 330: '33' };
      label(ctx, names[deg] ?? String(deg / 10), tx, y + 11, deg % 90 === 0 ? 15 : 11,
        deg % 90 === 0 ? '#ffffff' : COLOURS.hudGreen);
    }
  }
  ctx.restore();
  // Lubber line and digital readout.
  ctx.beginPath();
  ctx.moveTo(view.width / 2 - 7, y + 40);
  ctx.lineTo(view.width / 2 + 7, y + 40);
  ctx.lineTo(view.width / 2, y + 31);
  ctx.closePath();
  ctx.fillStyle = COLOURS.hudAmber;
  ctx.fill();
  label(ctx, `HDG ${pad3(heading)}°`, view.width / 2, y + 58, 15, '#ffffff');
}

// A vertical tape: value in the middle window, ticks scrolling past.
function drawTape(ctx, x, y, w, h, value, step, pxPerUnit, title, unit, colourFor) {
  panel(ctx, x, y, w, h, 10);
  label(ctx, title, x + w / 2, y + 15, 11, 'rgba(220,255,235,0.8)');
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 24, w - 6, h - 48, 7);
  ctx.clip();
  const midY = y + h / 2;
  const first = Math.floor((value - (h / 2) / pxPerUnit) / step) * step;
  for (let v = first; v < value + (h / 2) / pxPerUnit + step; v += step) {
    if (v < 0) continue;
    const ty = midY - (v - value) * pxPerUnit;
    const major = Math.round(v / step) % 2 === 0;
    ctx.strokeStyle = colourFor ? colourFor(v) : COLOURS.hudGreen;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x + w - (major ? 20 : 12), ty);
    ctx.lineTo(x + w - 5, ty);
    ctx.stroke();
    if (major) label(ctx, String(Math.round(v)), x + w / 2 - 8, ty, 13, '#eafff2');
  }
  ctx.restore();
  // Current value window.
  ctx.beginPath();
  ctx.roundRect(x + 5, midY - 17, w - 10, 34, 7);
  ctx.fillStyle = 'rgba(4,18,24,0.88)';
  ctx.fill();
  ctx.strokeStyle = COLOURS.hudAmber;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  label(ctx, String(Math.round(value)), x + w / 2, midY, 21, '#ffffff');
  label(ctx, unit, x + w / 2, y + h - 13, 11, 'rgba(220,255,235,0.8)');
}

function drawSpeedTape(ctx, view, plane) {
  const h = Math.min(320, view.height * 0.46);
  const y = view.height / 2 - h / 2;
  drawTape(ctx, 16, y, 86, h, plane.speed, 10, 2.6, 'SPEED', 'KNOTS', (v) =>
    v < WORLD.stallSpeed + 8 ? COLOURS.hudRed : COLOURS.hudGreen);
  if (plane.stalled) {
    label(ctx, 'STALL', 59, y + h + 20, 16, COLOURS.hudRed);
  }
}

function drawAltitudeTape(ctx, view, plane) {
  const h = Math.min(320, view.height * 0.46);
  const y = view.height / 2 - h / 2;
  drawTape(ctx, view.width - 102, y, 86, h, plane.alt, 50, 0.85, 'ALTITUDE', 'METRES', null);
  const vs = plane.vspeed;
  const arrow = vs > 0.6 ? '▲' : vs < -0.6 ? '▼' : '●';
  label(ctx, `${arrow} ${vs >= 0 ? '+' : ''}${vs.toFixed(1)} m/s`,
    view.width - 59, y + h - 32, 12, vs < -6 ? COLOURS.hudRed : COLOURS.hudGreen);
}

// Pitch ladder and flight-path marker around the nose.
function drawPitchLadder(ctx, view, plane) {
  const cx = view.width / 2;
  const cy = view.height * 0.42;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll * 0.58);
  const pxPerRad = view.height * 0.85;
  for (const deg of [-20, -10, 10, 20, 30]) {
    const y = (plane.pitch - (deg * Math.PI) / 180) * pxPerRad;
    if (Math.abs(y) > view.height * 0.3) continue;
    const w = deg % 20 === 0 ? 74 : 48;
    ctx.strokeStyle = deg > 0 ? 'rgba(125,255,176,0.75)' : 'rgba(255,207,110,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-w, y);
    ctx.lineTo(-w * 0.45, y);
    ctx.moveTo(w * 0.45, y);
    ctx.lineTo(w, y);
    if (deg < 0) { // dashed feel below the horizon
      ctx.moveTo(-w, y + 5); ctx.lineTo(-w * 0.7, y + 5);
      ctx.moveTo(w * 0.7, y + 5); ctx.lineTo(w, y + 5);
    }
    ctx.stroke();
    label(ctx, String(Math.abs(deg)), -w - 16, y, 11, 'rgba(234,255,242,0.85)');
    label(ctx, String(Math.abs(deg)), w + 16, y, 11, 'rgba(234,255,242,0.85)');
  }
  // Horizon bar.
  const horizonY = plane.pitch * pxPerRad;
  if (Math.abs(horizonY) < view.height * 0.3) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-92, horizonY);
    ctx.lineTo(-46, horizonY);
    ctx.moveTo(46, horizonY);
    ctx.lineTo(92, horizonY);
    ctx.stroke();
  }
  ctx.restore();

  // Fixed aircraft symbol + flight path marker.
  ctx.strokeStyle = COLOURS.hudAmber;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 44, cy);
  ctx.lineTo(cx - 14, cy);
  ctx.lineTo(cx - 14, cy + 9);
  ctx.moveTo(cx + 44, cy);
  ctx.lineTo(cx + 14, cy);
  ctx.lineTo(cx + 14, cy + 9);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = COLOURS.hudAmber;
  ctx.fill();
  const fpmY = cy - clamp(plane.vspeed * 4.4, -70, 70);
  ctx.strokeStyle = COLOURS.hudGreen;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cx, fpmY, 11, 0, Math.PI * 2);
  ctx.moveTo(cx - 22, fpmY); ctx.lineTo(cx - 11, fpmY);
  ctx.moveTo(cx + 11, fpmY); ctx.lineTo(cx + 22, fpmY);
  ctx.moveTo(cx, fpmY - 11); ctx.lineTo(cx, fpmY - 19);
  ctx.stroke();
}

// Throttle, fuel and hull as chunky gauges bottom-left.
function drawGauges(ctx, view, plane) {
  const x = 16;
  const w = 196;
  const rowH = 30;
  const y = view.height - rowH * 3 - 26;
  panel(ctx, x, y, w, rowH * 3 + 14, 10);
  gaugeRow(ctx, x + 12, y + 22, w - 24, 'THR', plane.throttle, '#ffd94d',
    `${Math.round(plane.throttle * 100)}%`);
  gaugeRow(ctx, x + 12, y + 22 + rowH, w - 24, 'FUEL', plane.fuel / 100,
    plane.fuel < 18 ? COLOURS.hudRed : '#6ec6ff', `${Math.round(plane.fuel)}%`);
  gaugeRow(ctx, x + 12, y + 22 + rowH * 2, w - 24, 'HULL', plane.hull / 100,
    plane.hull < 35 ? COLOURS.hudRed : '#7dffb0', `${Math.round(plane.hull)}%`);
}

function gaugeRow(ctx, x, y, w, name, frac, colour, valueText) {
  label(ctx, name, x, y, 11, 'rgba(220,255,235,0.85)', 'left');
  const barX = x + 42;
  const barW = w - 42 - 44;
  ctx.beginPath();
  ctx.roundRect(barX, y - 7, barW, 14, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(barX, y - 7, Math.max(4, barW * clamp(frac, 0, 1)), 14, 6);
  ctx.fillStyle = colour;
  ctx.fill();
  // Tick marks at quarters.
  ctx.strokeStyle = 'rgba(4,18,24,0.55)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(barX + (barW * i) / 4, y - 7);
    ctx.lineTo(barX + (barW * i) / 4, y + 7);
    ctx.stroke();
  }
  label(ctx, valueText, x + w, y, 12, '#ffffff', 'right');
}

// Chart of the archipelago, bottom-right, north up, plane as a dart.
function drawMinimap(ctx, view, plane, sortie) {
  const size = Math.min(196, view.height * 0.3);
  const x = view.width - size - 16;
  const y = view.height - size - 16;
  panel(ctx, x, y, size, size, 12);
  const scale = size / 11500;
  const toMap = (wx, wz) => [
    x + size / 2 + (wx - 300) * scale,
    y + size / 2 - (wz - 2400) * scale,
  ];
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, size - 6, size - 6, 10);
  ctx.clip();
  ctx.fillStyle = 'rgba(18,72,110,0.85)';
  ctx.fillRect(x, y, size, size);
  for (const island of ISLANDS) {
    const [ix, iy] = toMap(island.x, island.z);
    ctx.beginPath();
    ctx.arc(ix, iy, island.radius * scale, 0, Math.PI * 2);
    ctx.fillStyle = '#5da85e';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ix, iy, island.radius * scale * 0.55, 0, Math.PI * 2);
    ctx.fillStyle = '#7cbf6a';
    ctx.fill();
  }
  // Home strip.
  const [rx, ry] = toMap(RUNWAY.x, RUNWAY.z);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(rx - 1.6, ry - 7, 3.2, 14);
  label(ctx, 'N ↑', x + 22, y + 14, 12, '#ffffff');
  // Target diamond.
  const target = currentTarget(sortie);
  if (target) {
    const [tx, ty] = toMap(target.x, target.z);
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = COLOURS.ringGold;
    ctx.fillRect(-5, -5, 10, 10);
    ctx.strokeStyle = '#7a5a00';
    ctx.strokeRect(-5, -5, 10, 10);
    ctx.restore();
  }
  // The plane.
  const [px, py] = toMap(plane.x, plane.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(plane.heading);
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(6, 7);
  ctx.lineTo(0, 3.4);
  ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#20303c';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  panel(ctx, x + size/2 - 52, y + size - 24, 104, 18, 8);
  label(ctx, 'EMBER ISLES', x + size / 2, y + size - 15, 10, 'rgba(220,255,235,0.9)');
}

// Score, leg title and the current instruction across the top-left.
function drawMissionBanner(ctx, view, sortie, plane) {
  const leg = currentLeg(sortie);
  const w = 330;
  panel(ctx, 16, 14, w, 86, 10);
  label(ctx, leg.title, 30, 34, 15, COLOURS.hudAmber, 'left');
  const target = currentTarget(sortie);
  let line = '';
  if (target) {
    const { distance } = relativeBearing(plane, target.x, target.z);
    line = `${target.label} · ${(distance / 1000).toFixed(1)} km`;
    if (leg.id === 'race') line += ` · CLOCK ${formatClock(sortie.raceClock)}`;
    if (leg.id === 'cargo' && !sortie.crateDropped) line += ' · SPACE to drop';
  }
  label(ctx, line, 30, 58, 13, '#eafff2', 'left');
  label(ctx, `SCORE ${sortie.score}`, 30, 81, 15, '#ffffff', 'left');
  label(ctx, formatClock(sortie.totalTime), 16 + w - 14, 81, 13, 'rgba(220,255,235,0.8)', 'right');
  if (sortie.messageTimer > 0 && sortie.message) {
    const alpha = clamp(sortie.messageTimer / 0.6, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `700 19px ${FONT}`;
    const tw = ctx.measureText(sortie.message).width + 44;
    panel(ctx, view.width / 2 - tw / 2, view.height * 0.14, tw, 42, 12);
    label(ctx, sortie.message, view.width / 2, view.height * 0.14 + 21, 19, '#ffffff');
    ctx.restore();
  }
}

// Arrow at the screen edge pointing toward the objective when it is not
// comfortably in view; a small diamond when it is.
function drawTargetArrow(ctx, view, plane, sortie, time) {
  const target = currentTarget(sortie);
  if (!target) return;
  const { offset, distance } = relativeBearing(plane, target.x, target.z);
  const cx = view.width / 2;
  const cy = view.height * 0.42;
  const radius = Math.min(view.width, view.height) * 0.31;
  const clamped = clamp(offset, -1.25, 1.25);
  const ax = cx + Math.sin(clamped) * radius;
  const ay = cy - Math.cos(clamped) * radius * 0.62;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(clamped);
  const bob = Math.sin(time * 4) * 3;
  ctx.translate(0, bob);
  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.lineTo(10, 8);
  ctx.lineTo(0, 2);
  ctx.lineTo(-10, 8);
  ctx.closePath();
  ctx.fillStyle = COLOURS.ringGold;
  ctx.fill();
  ctx.strokeStyle = 'rgba(122,90,0,0.9)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
  label(ctx, `${(distance / 1000).toFixed(1)} km`, ax, ay + 26, 12, COLOURS.ringGold);
}

function drawWarnings(ctx, view, plane, time) {
  const blink = Math.floor(time * 2.4) % 2 === 0;
  let y = view.height * 0.24;
  const warn = (text, colour) => {
    if (blink) label(ctx, text, view.width / 2, y, 21, colour);
    y += 30;
  };
  if (plane.stalled) warn('⚠ STALL — NOSE DOWN, ADD POWER', COLOURS.hudRed);
  if (plane.fuel <= 0) warn('⚠ TANKS DRY — GLIDE FOR THE STRIP', COLOURS.hudRed);
  else if (plane.fuel < 15) warn('LOW FUEL', COLOURS.hudAmber);
  if (plane.hull < 35 && plane.hull > 0) warn('HULL CRITICAL', COLOURS.hudRed);
  if (!plane.engineOn && plane.fuel > 0) warn('ENGINE OUT', COLOURS.hudAmber);
}
