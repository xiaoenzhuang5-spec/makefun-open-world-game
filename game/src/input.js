// Keyboard and mouse: WASD/arrows to walk and drive, E to interact,
// M for the big map, Shift to sprint, click to walk somewhere, wheel zooms.

export function makeInput(canvas, hooks) {
  const keys = new Set();
  const input = {
    keys, mouseX: 0, mouseY: 0, mouseDown: false,
    axis() {
      let x = 0, y = 0;
      if (keys.has('a') || keys.has('arrowleft')) x -= 1;
      if (keys.has('d') || keys.has('arrowright')) x += 1;
      if (keys.has('w') || keys.has('arrowup')) y -= 1;
      if (keys.has('s') || keys.has('arrowdown')) y += 1;
      const len = Math.hypot(x, y) || 1;
      return { x: x / len, y: y / len, active: x !== 0 || y !== 0 };
    },
    sprint: () => keys.has('shift'),
  };

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!e.repeat) hooks.onKey?.(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (e) => { input.mouseX = e.clientX; input.mouseY = e.clientY; });
  canvas.addEventListener('pointerdown', (e) => {
    input.mouseX = e.clientX; input.mouseY = e.clientY; input.mouseDown = true;
    hooks.onPointer?.(e.clientX, e.clientY);
  });
  window.addEventListener('pointerup', () => { input.mouseDown = false; });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); hooks.onZoom?.(e.deltaY); }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  return input;
}
