// Title, pause, crash and mission-complete screens, plus the falling
// mail crate under its parachute. The world keeps rendering behind the
// title so the first thing a pilot sees is the archipelago itself.

import { GAME_TITLE, GAME_SUBTITLE, KEYS_HELP, COLOURS, clamp } from './config.js';
import { LEGS, sortieSummary } from './missions.js';
import { project } from './camera.js';

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '"Trebuchet MS", Verdana, sans-serif';

function dim(ctx, view, alpha) {
  ctx.fillStyle = `rgba(8,20,32,${alpha})`;
  ctx.fillRect(0, 0, view.width, view.height);
}

function centred(ctx, text, x, y, size, colour, font = SANS, weight = 700) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

export function drawTitleScreen(ctx, view, time, bestScore) {
  dim(ctx, view, 0.34);
  const cx = view.width / 2;
  // Postmark roundel behind the title.
  ctx.save();
  ctx.translate(cx, view.height * 0.3);
  ctx.rotate(-0.06);
  ctx.strokeStyle = 'rgba(246,236,216,0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, Math.min(210, view.width * 0.19), 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, Math.min(192, view.width * 0.174), 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  centred(ctx, '✉', cx, view.height * 0.155, 40, COLOURS.ringGold, SERIF);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 3;
  centred(ctx, GAME_TITLE, cx, view.height * 0.245, Math.min(74, view.width * 0.062), '#fdf6e3', SERIF, 700);
  ctx.restore();
  centred(ctx, GAME_SUBTITLE, cx, view.height * 0.325, 22, '#cfe8dd', SERIF, 400);

  // The day's four jobs, as a post-office notice.
  const cardW = Math.min(620, view.width * 0.8);
  const cardX = cx - cardW / 2;
  const cardY = view.height * 0.4;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, 176, 14);
  ctx.fillStyle = 'rgba(246,236,216,0.94)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(122,90,44,0.6)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  centred(ctx, "TODAY'S MAIL — FOUR LEGS BEFORE DARK", cx, cardY + 26, 15, '#7a4a2c');
  LEGS.forEach((leg, i) => {
    const y = cardY + 58 + i * 30;
    ctx.font = `700 14px ${SANS}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#177e7a';
    ctx.fillText(leg.title.split('—')[1].trim(), cardX + 28, y);
    ctx.font = `400 13.5px ${SANS}`;
    ctx.fillStyle = '#3c4a54';
    ctx.fillText(leg.brief, cardX + 196, y);
  });

  const pulse = 0.72 + 0.28 * Math.sin(time * 3.2);
  ctx.save();
  ctx.globalAlpha = pulse;
  centred(ctx, 'PRESS ENTER OR CLICK TO FLY', cx, view.height * 0.72, 24, '#ffffff');
  ctx.restore();

  // Controls in two columns at the foot.
  const colW = 300;
  KEYS_HELP.forEach(([key, action], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = cx - colW + col * colW + 20;
    const y = view.height * 0.79 + row * 24;
    ctx.font = `700 13px ${SANS}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = COLOURS.hudAmber;
    ctx.fillText(key, x, y);
    ctx.font = `400 13px ${SANS}`;
    ctx.fillStyle = 'rgba(234,255,242,0.92)';
    ctx.fillText(action, x + 118, y);
  });
  if (bestScore > 0) {
    centred(ctx, `Best sortie so far: ${bestScore}`, cx, view.height - 26, 14, COLOURS.ringGold);
  }
}

export function drawPauseScreen(ctx, view) {
  dim(ctx, view, 0.5);
  const cx = view.width / 2;
  centred(ctx, 'PAUSED', cx, view.height * 0.36, 52, '#fdf6e3', SERIF);
  centred(ctx, 'The mail waits for no one — except now.', cx, view.height * 0.44, 18, '#cfe8dd', SERIF, 400);
  centred(ctx, 'P / Esc to resume · R to restart the sortie · M to mute', cx, view.height * 0.55, 16, '#ffffff');
  KEYS_HELP.slice(0, 6).forEach(([key, action], i) => {
    const y = view.height * 0.63 + i * 25;
    ctx.font = `700 14px ${SANS}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = COLOURS.hudAmber;
    ctx.fillText(key, cx - 16, y);
    ctx.font = `400 14px ${SANS}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(234,255,242,0.92)';
    ctx.fillText(action, cx + 16, y);
  });
}

export function drawCrashScreen(ctx, view, reason, sortie) {
  dim(ctx, view, 0.55);
  const cx = view.width / 2;
  centred(ctx, '✉', cx, view.height * 0.3, 44, COLOURS.hudRed, SERIF);
  centred(ctx, reason.title, cx, view.height * 0.4, 46, '#fdf6e3', SERIF);
  centred(ctx, reason.detail, cx, view.height * 0.48, 18, '#e8d9c2', SERIF, 400);
  centred(ctx, `Score when she went down: ${sortie.score}`, cx, view.height * 0.56, 18, '#ffffff');
  centred(ctx, 'Press R or Enter to fly the sortie again', cx, view.height * 0.66, 19, COLOURS.hudAmber);
}

export function drawCompleteScreen(ctx, view, sortie, plane, bestScore) {
  dim(ctx, view, 0.42);
  const cx = view.width / 2;
  const cardW = Math.min(560, view.width * 0.82);
  const cardH = 430;
  const cardX = cx - cardW / 2;
  const cardY = view.height / 2 - cardH / 2;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 16);
  ctx.fillStyle = 'rgba(246,236,216,0.96)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(122,90,44,0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Perforated stamp edge.
  ctx.save();
  ctx.strokeStyle = 'rgba(122,90,44,0.4)';
  ctx.setLineDash([4, 7]);
  ctx.lineWidth = 2;
  ctx.strokeRect(cardX + 10, cardY + 10, cardW - 20, cardH - 20);
  ctx.restore();

  centred(ctx, 'MAIL DELIVERED', cx, cardY + 52, 38, '#20303c', SERIF);
  centred(ctx, 'Arunika Air Post — sortie complete', cx, cardY + 88, 15, '#7a4a2c', SERIF, 400);
  const rows = sortieSummary(sortie, plane);
  rows.forEach(([name, value], i) => {
    const y = cardY + 132 + i * 32;
    ctx.font = `400 16px ${SANS}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#3c4a54';
    ctx.fillText(name, cardX + 52, y);
    ctx.font = `700 16px ${SANS}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#177e7a';
    ctx.fillText(value, cardX + cardW - 52, y);
    ctx.strokeStyle = 'rgba(122,90,44,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cardX + 52, y + 14);
    ctx.lineTo(cardX + cardW - 52, y + 14);
    ctx.stroke();
  });
  centred(ctx, `FINAL SCORE  ${sortie.score}`, cx, cardY + cardH - 62, 27, '#b5523c', SERIF);
  const bestLine = sortie.score >= bestScore && bestScore > 0
    ? 'A new best sortie for the post office wall!'
    : `Best sortie: ${Math.max(bestScore, sortie.score)}`;
  centred(ctx, bestLine, cx, cardY + cardH - 30, 14, '#7a4a2c');
  centred(ctx, 'Press R or Enter to fly again', cx, cardY + cardH + 34, 17, '#ffffff');
}

// The crate under its little parachute, swaying as it descends.
export function drawCrate(ctx, camera, crate, time) {
  if (!crate) return;
  const p = project(camera, crate.x, crate.alt, crate.z);
  if (!p || p.depth > 4200) return;
  const s = clamp(9 * p.scale, 2, 60);
  const sway = Math.sin(time * 1.8 + crate.spin) * s * 0.35;
  if (!crate.landed) {
    // Canopy: red and cream gores.
    const canopyY = p.y - s * 2.1;
    for (let i = 0; i < 5; i++) {
      const t0 = i / 5;
      const t1 = (i + 1) / 5;
      ctx.beginPath();
      ctx.moveTo(p.x + sway, canopyY - s * 0.7);
      ctx.quadraticCurveTo(
        p.x + sway + (t0 * 2 - 1) * s * 1.7, canopyY - s * 0.55,
        p.x + sway + (t0 * 2 - 1) * s * 1.9, canopyY,
      );
      ctx.lineTo(p.x + sway + (t1 * 2 - 1) * s * 1.9, canopyY);
      ctx.quadraticCurveTo(
        p.x + sway + (t1 * 2 - 1) * s * 1.7, canopyY - s * 0.55,
        p.x + sway, canopyY - s * 0.7,
      );
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? '#d84a3c' : '#f6ecd8';
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(60,48,32,0.8)';
    ctx.lineWidth = Math.max(1, s * 0.06);
    for (const side of [-1.7, -0.6, 0.6, 1.7]) {
      ctx.beginPath();
      ctx.moveTo(p.x + sway + side * s, canopyY);
      ctx.lineTo(p.x, p.y - s * 0.5);
      ctx.stroke();
    }
  }
  // The crate itself, stencilled.
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(crate.landed ? 0.12 : Math.sin(time * 1.8) * 0.14);
  ctx.fillStyle = COLOURS.crate;
  ctx.fillRect(-s * 0.62, -s * 0.5, s * 1.24, s);
  ctx.strokeStyle = '#7a5226';
  ctx.lineWidth = Math.max(1, s * 0.09);
  ctx.strokeRect(-s * 0.62, -s * 0.5, s * 1.24, s);
  ctx.beginPath();
  ctx.moveTo(-s * 0.62, -s * 0.5);
  ctx.lineTo(s * 0.62, s * 0.5);
  ctx.moveTo(s * 0.62, -s * 0.5);
  ctx.lineTo(-s * 0.62, s * 0.5);
  ctx.stroke();
  if (s > 14) {
    ctx.fillStyle = '#fdf6e3';
    ctx.font = `700 ${s * 0.42}px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MAIL', 0, 0);
  }
  ctx.restore();
}
