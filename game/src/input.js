// Walk, look, shelter. Keys and mouse, or two thumbs.
const WALK = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };

export const makeInput = (canvas, button) => {
  const keys = new Set(), fresh = new Set(), stick = { id: -1, x: 0, y: 0, dx: 0, dy: 0 }, look = { id: -1, x: 0, y: 0 };
  const I = { x: 0, y: 0, dx: 0, dy: 0, hold: false, taps: [], touch: matchMedia('(pointer: coarse)').matches, lock: false, bot: null, any: 0,
    // Read once a frame. A key let go before the frame came still counts for one frame.
    read() {
      let x = 0, y = 0; for (const k of new Set([...keys, ...fresh])) if (WALK[k]) { x += WALK[k][0]; y += WALK[k][1]; } if (stick.id >= 0) { x = stick.dx; y = stick.dy; }
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } I.x = x; I.y = y; I.hold = keys.has('Space') || fresh.has('Space') || held; const out = { x, y, dx: I.dx, dy: I.dy, hold: I.hold, taps: I.taps.splice(0) }; I.dx = I.dy = 0; fresh.clear(); return I.bot ? { ...out, ...I.bot() } : out;
    } };
  let held = false; const tap = (x, y) => { I.any++; I.taps.push([x / innerWidth, y / innerHeight]); };
  // The mouse is taken with the first step, not the first click, so the browser's own notice stays off the opening
  const take = () => { if (I.lock && !I.touch && !document.pointerLockElement) try { canvas.requestPointerLock?.()?.catch?.(() => { }); } catch { /* dragging still works */ } };
  addEventListener('keydown', e => {
    if (e.target.tagName === 'BUTTON' || e.metaKey || e.ctrlKey || e.altKey) return; if (WALK[e.code] || e.code === 'Space') e.preventDefault();
    if (!e.repeat) { keys.add(e.code); fresh.add(e.code); if (WALK[e.code]) take(); tap(innerWidth * (0.35 + Math.random() * 0.3), innerHeight * (0.35 + Math.random() * 0.3)); }
  });
  addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); held = false; });
  canvas.addEventListener('pointerdown', e => {
    tap(e.clientX, e.clientY);
    if (e.pointerType === 'touch') { I.touch = true; if (e.clientX < innerWidth * 0.5 && stick.id < 0) Object.assign(stick, { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }); else if (look.id < 0) Object.assign(look, { id: e.pointerId, x: e.clientX, y: e.clientY }); try { canvas.setPointerCapture(e.pointerId); } catch { /* already gone */ } return; }
    Object.assign(look, { id: e.pointerId, x: e.clientX, y: e.clientY }); take();
  });
  addEventListener('pointermove', e => {
    if (document.pointerLockElement === canvas) { I.dx += e.movementX; I.dy += e.movementY; return; }
    if (e.pointerId === stick.id) { const r = Math.min(innerWidth, innerHeight) * 0.13, a = (e.clientX - stick.x) / r, b = (stick.y - e.clientY) / r, l = Math.hypot(a, b), k = l < 0.15 ? 0 : Math.min(1, l) / l; stick.dx = a * k; stick.dy = b * k; }
    else if (e.pointerId === look.id) { const k = e.pointerType === 'touch' ? 1.6 : 1; I.dx += (e.clientX - look.x) * k; I.dy += (e.clientY - look.y) * k; look.x = e.clientX; look.y = e.clientY; }
  });
  const up = e => { if (e.pointerId === stick.id) Object.assign(stick, { id: -1, dx: 0, dy: 0 }); if (e.pointerId === look.id) look.id = -1; }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
  button.addEventListener('pointerdown', e => { e.preventDefault(); held = true; try { button.setPointerCapture(e.pointerId); } catch { /* already gone */ } }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(n, () => { held = false; });
  addEventListener('contextmenu', e => e.preventDefault());
  return I;
};
