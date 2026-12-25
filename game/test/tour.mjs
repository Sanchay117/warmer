// The same sixteen moments of the game in one picture, to lay one browser beside another.
// Open the game with pnpm dev and ?hold, and in the console: const T = await import('/test/tour.mjs'); await T.tour('chrome.jpg')
// The picture goes to .shots/. For Safari's engine see webkit.swift.
const W = window.W, G = W.G, L = W.lofi, d = W.dev;
const view = (x, z, tx, tz) => { const yaw = Math.atan2(x - tx, z - tz); L.put(x, z, yaw); W.rig.follow(0); W.rig.behind(yaw); d.run(0.5); };
const until = (state, t) => { for (let k = 0; k < 6000 && !(G.state === state && G.t >= t); k++) d.run(1 / 30); };
export const info = () => { const g = W.view.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return `${g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)}, ${W.view.size.join(' x ')}, level ${W.view.level}, two valleys at once: level ${W.LEVEL.two}`; };
export const tour = async (name, w = 480) => {
  W.valleys.state = 'off'; const { seed, bug } = W.odd, nose = bug.nose, S = W.start, clear = () => L.put(108, -50, 0); // clear: nothing stands in front of the giant there
  return `${await d.sheet(name, [
    () => { S.shut(); d.run(3); }, () => { S.play(); view(6, 80, 11, 64); }, () => { S.many(); view(nose.x + 2.4, nose.z + 1.2, nose.x, nose.z); d.run(3.4); },
    () => { seed.move(0); view(seed.at.x + 1.2, seed.at.z + 3.8, seed.at.x, seed.at.z); for (let k = 0; k < 1200 && !(seed.u > 0.45); k++) d.run(1 / 30, { y: seed.mode === 'stuck' ? 1 : 0 }); },
    () => { seed.move(0); S.many(); view(10, -52, 15, -66); }, () => view(-50, 62, -58, 52), () => view(-4, -62, -12, -78), () => { S.after(); view(-10, 60, -10, 0); d.run(3, { hold: true }); },
    () => { d.run(1.5); G.after = false; clear(); S.look(); until('look', 9); }, () => { clear(); S.sky(); until('sky', 26); }, () => { S.mirror(); d.run(4); }, () => { S.end(); d.run(3); }, () => { S.fall(); until('fall', 6); },
    () => { S.thaw(); until('thaw', 22); }, () => { S.summer(); view(8, 100, 0, 0); }, () => view(-14, 60, -21, 79),
  ], { cols: 4, w })}, ${info()}`;
};
