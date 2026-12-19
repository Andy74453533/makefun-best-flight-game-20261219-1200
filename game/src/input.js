// Keyboard and mouse input, gathered into one small state the flight
// model reads each step. Held keys are levels; taps are one-shot events
// the main loop drains.

export const input = {
  pitchUp: false,     // stick back: nose rises
  pitchDown: false,   // stick forward: nose drops
  bankLeft: false,
  bankRight: false,
  throttleUp: false,
  throttleDown: false,
  fineUp: false,
  fineDown: false,
  mouseSteer: false,
  mouseX: 0,          // -1..1 from screen centre
  mouseY: 0,
  taps: [],           // queued one-shot actions: 'drop', 'pause', ...
};

const KEYMAP = {
  ArrowUp: 'pitchDown', KeyI: 'pitchDown',
  ArrowDown: 'pitchUp', KeyK: 'pitchUp',
  ArrowLeft: 'bankLeft', KeyA: 'bankLeft',
  ArrowRight: 'bankRight', KeyD: 'bankRight',
  KeyW: 'throttleUp',
  KeyS: 'throttleDown',
  ShiftLeft: 'fineUp', ShiftRight: 'fineUp',
  ControlLeft: 'fineDown', ControlRight: 'fineDown',
};

const TAPMAP = {
  Space: 'drop',
  KeyB: 'drop',
  KeyP: 'pause',
  Escape: 'pause',
  KeyR: 'restart',
  KeyM: 'mute',
  Enter: 'confirm',
  KeyH: 'help',
  KeyC: 'camera',
};

export function installInput(canvas, onFirstGesture) {
  let gestured = false;
  const gesture = () => {
    if (!gestured) {
      gestured = true;
      onFirstGesture();
    }
  };

  window.addEventListener('keydown', (event) => {
    gesture();
    if (event.code === 'Space' || event.code.startsWith('Arrow')) {
      event.preventDefault();
    }
    const level = KEYMAP[event.code];
    if (level) input[level] = true;
    const tap = TAPMAP[event.code];
    if (tap && !event.repeat) input.taps.push(tap);
  });

  window.addEventListener('keyup', (event) => {
    const level = KEYMAP[event.code];
    if (level) input[level] = false;
  });

  window.addEventListener('blur', () => {
    for (const key of Object.values(KEYMAP)) input[key] = false;
    input.mouseSteer = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    gesture();
    input.mouseSteer = true;
    updateMouse(event, canvas);
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (input.mouseSteer) updateMouse(event, canvas);
  });
  const release = () => { input.mouseSteer = false; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
}

function updateMouse(event, canvas) {
  const rect = canvas.getBoundingClientRect();
  input.mouseX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  input.mouseY = ((event.clientY - rect.top) / rect.height) * 2 - 1;
}

export function drainTaps() {
  const taps = input.taps;
  input.taps = [];
  return taps;
}

// Combined stick deflection: keyboard wins, mouse fills in, both -1..1.
// Positive pitch means nose up; positive bank means roll right.
export function stickDeflection() {
  let pitch = 0;
  let bank = 0;
  if (input.pitchUp) pitch += 1;
  if (input.pitchDown) pitch -= 1;
  if (input.bankRight) bank += 1;
  if (input.bankLeft) bank -= 1;
  if (input.mouseSteer) {
    if (bank === 0) bank = clampUnit(input.mouseX * 1.6);
    if (pitch === 0) pitch = clampUnit(-input.mouseY * 1.6);
  }
  return { pitch, bank };
}

function clampUnit(v) {
  return v < -1 ? -1 : v > 1 ? 1 : v;
}
