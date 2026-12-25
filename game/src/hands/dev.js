// For building only: play the game by hand from a script and take pictures of it
export const makeDev = W => {
  const still = { x: 0, y: 0, dx: 0, dy: 0, hold: false, taps: [] }, { view, cam, G } = W, near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const D = {
    still, seek: false, // seek: he knows about the hidden ones, too
    run(seconds, input = still, dt = 1 / 30) { for (let t = 0; t < seconds; t += dt) W.step(dt, { ...still, ...(typeof input === 'function' ? input() : input) }); return D; },
    // Somebody who plays it: walks to the nearest dark lantern, lights it, looks closer when he can, and keeps it warm
    bot() {
      if (G.state === 'shut') return { hold: true }; if (G.state === 'mirror') return G.t > 8 ? { hold: true } : G.t > 6 ? { x: Math.sin(G.t * 1.2), y: 0.2 } : {}; if (G.state !== 'play' || G.glide || (G.omen?.n === 2 && G.omen.a)) return {}; // a: the camera is on the moon
      if (G.n >= (D.goal ?? 4)) return { hold: true }; const w = W.wonders.filter(q => !q.lit && (D.seek || !q.hidden)).sort((a, b) => near(a.at, W.lofi.pos) - near(b.at, W.lofi.pos))[0]; if (!w) return { hold: true }; if (near(w.at, W.lofi.pos) < 2.6) return { hold: true };
      const c = W.rig.yaw, dx = w.at.x - W.lofi.pos.x, dz = w.at.z - W.lofi.pos.z, l = Math.hypot(dx, dz); return { x: (dx * Math.cos(c) - dz * Math.sin(c)) / l, y: (-dx * Math.sin(c) - dz * Math.cos(c)) / l };
    },
    // Pictures in a grid. Each entry is a function that gets the game to where the picture should be taken. label: write in the corner where that is
    async sheet(name, shots, { cols = 4, w = 600, label = true } = {}) {
      const h = Math.round(w / cam.aspect), s = document.createElement('canvas'); s.width = cols * w; s.height = Math.ceil(shots.length / cols) * h; const c = s.getContext('2d');
      shots.forEach((f, k) => { f(); view.draw(); c.drawImage(view.renderer.domElement, (k % cols) * w, Math.floor(k / cols) * h, w, h); if (!label) return; c.fillStyle = '#fff'; c.font = '15px sans-serif'; c.fillText(`${G.state} ${G.t.toFixed(1)}  n${G.n}`, (k % cols) * w + 8, Math.floor(k / cols) * h + 20); });
      const b = await new Promise(r => s.toBlob(r, 'image/jpeg', 0.9)); return (await fetch('/__save?name=' + name, { method: 'POST', body: b })).text();
    },
    // One picture every so many seconds while something plays
    film: (name, seconds, count, input = still, opt) => D.sheet(name, Array.from({ length: count }, (_, k) => () => D.run(k ? seconds / (count - 1) : 0.03, input)), opt),
  };
  return D;
};
