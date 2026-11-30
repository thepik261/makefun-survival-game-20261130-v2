// input.js — keyboard and mouse for Emberfall Vale. One job: remember what the
// player is pressing right now, and queue single presses (E, C, Space, digits)
// so the game loop can consume each press exactly once.

export function createInput(canvas) {
  const input = {
    held: new Set(),
    pressed: [],
    moveTarget: null, // {x, y} in world coordinates, set by a click
    click: null,      // {x, y} in canvas pixels, consumed by the game loop
    mouse: { x: 0, y: 0 },
    anyKey: false,
  };

  const KEYMAP = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    KeyE: 'gather',
    KeyC: 'craft',
    KeyM: 'mute',
    Space: 'attack',
    Enter: 'confirm',
    Escape: 'close',
    Digit1: 'slot1', Digit2: 'slot2', Digit3: 'slot3', Digit4: 'slot4', Digit5: 'slot5',
  };

  window.addEventListener('keydown', (event) => {
    const action = KEYMAP[event.code];
    if (!action) return;
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    if (!event.repeat) {
      input.pressed.push(action);
      input.anyKey = true;
    }
    input.held.add(action);
  });
  window.addEventListener('keyup', (event) => {
    const action = KEYMAP[event.code];
    if (action) input.held.delete(action);
  });
  window.addEventListener('blur', () => {
    input.held.clear();
    input.moveTarget = null;
  });

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    input.mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (canvas.width / rect.width);
    const y = (event.clientY - rect.top) * (canvas.height / rect.height);
    input.mouse.x = x;
    input.mouse.y = y;
    input.click = { x, y };
    input.anyKey = true;
  });
  return input;
}

export function consumePress(input, action) {
  const i = input.pressed.indexOf(action);
  if (i === -1) return false;
  input.pressed.splice(i, 1);
  return true;
}

export function clearPresses(input) {
  input.pressed.length = 0;
  input.click = null;
}

export function moveDirection(input) {
  let dx = 0;
  let dy = 0;
  if (input.held.has('left')) dx -= 1;
  if (input.held.has('right')) dx += 1;
  if (input.held.has('up')) dy -= 1;
  if (input.held.has('down')) dy += 1;
  if (dx !== 0 && dy !== 0) { dx *= Math.SQRT1_2; dy *= Math.SQRT1_2; }
  return { dx, dy };
}
