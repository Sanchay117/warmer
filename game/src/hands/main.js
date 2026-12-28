// The valley in someone's hands
import * as THREE from 'three';
import { makeView, LEVELS } from '../view.js';
import { U } from '../glsl.js';
import { makeSnow, makeSparks, makePrints } from '../props.js';
import { makeSound, TUNE, CHORDS } from '../sound.js';
import { makeInput } from '../input.js';
import { V, TAU, clamp, lerp, smooth, noise } from './stuff.js';
import { AIR, JOIN, makeOutside, lightHidesNothing } from './air.js';
import { SKY, makeSky, underHands } from './sky.js';
import { SUM, EVER, only } from './summer.js';
import { makeGround, SPOT, GROUND, ROAM } from './ground.js';
import { loadLofi, makeLofi, makeGiant, K } from './lofi.js';
import { makeRig, path, track, lookAt, angle, ease } from './rig.js';
import { makeDive } from './dive.js';
import { makeOpening } from './opening.js';
import { openSpot, openSide, lastPlace, keepOut, goRound, between, sees, inFront } from './place.js';
import { makeLake } from './lake.js';
import { makeLighthouse } from './lighthouse.js';
import { makeShip } from './ship.js';
import { makeDoor } from './door.js';
import { makeTree, makeShadeTree, wink } from './tree.js';
import { loadCrowd, makeCrowd } from './crowd.js';
import { loadHorse, makeCarousel } from './carousel.js';
import { makeWaterfall } from './water.js';
import { makeTown } from './town.js';
import { makePhone } from './phone.js';
import { makeOdd } from './odd.js';
import { makeValleys } from './valleys.js';
import { makeWarm } from './warm.js';
import { load } from '../land.js';
import { makePath } from './path.js';
import { makeTrails } from './trail.js';
import { makeMeadow, makeWoods } from './meadow.js';
import { makeCrossing } from './through.js';

const $ = id => document.getElementById(id), params = new URLSearchParams(location.search), DEV = import.meta.env.DEV;
const view = makeView($('c'), { air: AIR, join: JOIN, uniforms: { ...SKY, ...SUM }, far: 9000 }), { scene, cam, grade } = view, sound = makeSound(), input = makeInput($('c'), $('hold'));
const valleys = makeValleys({ light: Math.trunc(+params.get('light')) || 0 }), asked = valleys.start(); // whose valley is in his hands. The answer comes while everything else loads.

// The light on the loading screen grows with what is really there: the six files, then the title's shaders
const far = k => $('load').style.setProperty('--p', k.toFixed(3)); far(0.1); load.tell = n => far(0.1 + n / 15);
// How many ms this screen gives one picture: 16.7 at sixty a second, 8.3 at a hundred and twenty. The shortest gaps among the last 120 tell, because the longer ones are pictures that came late.
const gaps = []; { let l = 0; const tick = t => { requestAnimationFrame(tick); if (l) gaps.push(t - l); l = t; if (gaps.length > 120) gaps.shift(); }; requestAnimationFrame(tick); } const beat = () => { if (gaps.length < 8) return 16.7; const a = [...gaps].sort((a, b) => a - b), short = Math.max(4, a[a.length / 10 | 0]), like = a.filter(g => g > short * 0.8 && g < short * 1.25); return like.length ? like.reduce((x, y) => x + y) / like.length : 16.7; };

// ---------- the valley ----------
const [geo, snowman, horse] = await Promise.all([loadLofi(), loadCrowd(), loadHorse()]), land = makeGround(scene), sky = makeSky(view, scene), unhide = makeOutside(view), lake = makeLake(scene, land, SPOT.whale);
const wonders = [lake, makeLighthouse(scene, land, SPOT.light), makeShip(scene, land, SPOT.ship), makeDoor(scene, land, SPOT.door), makeTree(scene, land, SPOT.tree), makeCrowd(scene, land, snowman, SPOT.yetis, sky.line(2.5, 0.742)), makeCarousel(scene, land, horse, SPOT.carousel), makeWaterfall(scene, land, SPOT.water), makeTown(scene, land, SPOT.town), makePhone(scene, land, SPOT.phone, sky)], by = Object.fromEntries(wonders.map(w => [w.name, w])), ENOUGH = 4; // lit lanterns before he may look closer
const odd = makeOdd(scene, land);
const meadow = makeMeadow(scene, land), woods = makeWoods(scene, land), shade = (p => makeShadeTree(scene, land, by.tree, [p.x, p.z], 1.15, 2.2))(by.door.P(4.6, 0, -25)), FEET = { value: new THREE.Vector4() }, lofi = makeLofi(geo, land, { detail: 'headlow', shells: 26 }), giant = makeGiant(geo, scene, {}), sparks = makeSparks(scene, 500), snow = makeSnow(scene), trails = makeTrails(scene, land, wonders, U.uTime), prints = makePrints(scene, land, { max: 260, blur: 0.12, lamps: SKY.uLamp, feet: FEET }); scene.add(lofi.group); lofi.put(...SPOT.start, 0);
const cupLight = new THREE.PointLight(0xff8a3c, 0.7, 14, 1.6), lampLight = new THREE.PointLight(0xff9c52, 0, 26, 1.7); scene.add(cupLight, lampLight); only(prints.mesh.material, 'snow'); scene.traverse(o => { if (o.isMesh) underHands(o.material); });
view.air.uHaze.value.set(0.0042, 26, 4);

const G = { state: '', t: 0, time: 0, n: 0, free: false, fresh: true, tend: 0, glide: null, omen: null, opened: 0, shut: 0, wind: 0.5, fade: 1, stars: 1, after: false, lookUp: 0, step: 0, note: 0, calm: 0, expo: 1, dim: 1, wide: 1, scope: 0, glow: 0, order: [], lent: [], here: null, rest: null, aside: 0, fit: null, small: 1, slide: 0, dive: null, fall: null, warm: false, summer: false, kept: 0, mild: 0 }; // wide: how much further lights glow. In somebody's hands they do, and that has to wear off when that valley becomes the one round the camera. scope: how far it has zoomed in on something. warm: all ten burned, and it is summer in his valley. summer: it is summer in the one that is around the camera now. kept: how many burned when his hands closed
// What he can't walk through. In summer that is other things: nobody stands on the open lake. Beyond the door there are no snow yetis and no lanterns.
const LAKE = { x: SPOT.whale[0], z: SPOT.whale[1], r: 20.2 }, blocks = always => { const list = [], over = !always && door.over; for (const w of wonders) { if ((always || !(w.name === 'ship' && w.lit > 6.4)) && !(over && w.name === 'yetis')) list.push(...w.block); if (!over && !(w.inside && G.glide?.w === w)) list.push({ x: w.at.x, z: w.at.z, r: 0.2 }); } /* inside: he steps right into it, under its lamp */ const warm = over || (G.summer && !always); if (warm) list.push(LAKE, shade.block); list.push(...odd.block(warm)); return list; };
const rig = makeRig(cam, lofi, land, blocks), door = makeCrossing({ lofi, cam, rig });

// ---------- light ----------
// S says how the light stands: out, day: what comes from outside. part, lift, fan, open: his fingers. seam, real: how they glow. from: how far the glow has come from the moon, where it begins. block: his face in the way.
const S = { from: 3000, block: 0, sun: 0, day: 0, part: 0, lift: 0, fan: 0, seam: 0, real: 0, open: 0, out: 0 }, SIDE = V(-0.66, 0.50, -0.50).normalize();
const opening = makeOpening({ S, SKY, sky, giant, lofi, land, cam, sound, rig, sparks }), dive = makeDive(view, scene, lofi, land, [sky.mesh, sky.pts, giant.root, snow.m, sparks.m, prints.mesh, by.tree.birds.m, by.phone.wire.m, meadow.grass, meadow.fine, meadow.flowers], wonders);
// There is one lamp for the moon and the sun. The moon has to be gone before it changes over, or the hills jump from one picture to the next.
const light = () => {
  const k = smooth(0, 1, S.day) * (1 - 0.94 * S.block), night = SKY.uMoonK.value * (1 - 0.93 * SKY.uLid.value), fog = SKY.uFog.value, near = Math.max(S.open, S.block); SKY.uOut.value = S.out; unhide.visible = S.out > 0; SKY.uSunK.value = k; SKY.uReal.value = S.real; SKY.uSeam.value = S.seam; SKY.uFrom.value = S.from; SKY.uOpen.value = SKY.uBank.value = S.open;
  SKY.uThin.value = lerp(0.00022, lerp(0.0009, 0.00002, near), S.day); view.air.uHaze.value.x = lerp(0.0042, 0.0007, S.out * near); view.cut = lerp(lerp(0.8, 1.75, G.scope), 1.9, S.out * S.open) / G.wide; view.back.setRGB(fog.x, fog.y, fog.z).multiplyScalar(S.out); SKY.uSun.value.copy(opening.sun).lerp(SIDE, S.sun).normalize(); grade.uExp.value = lerp(1.25, 0.95, S.out * S.open) * G.expo * (1 - 0.56 * G.scope);
  if (k > 0.001) { U.uMoon.value.copy(SKY.uSun.value); view.moon.color.setRGB(1, 0.80, 0.56); view.moon.intensity = 2.7 * k; } else { U.uMoon.value.copy(SKY.uMoonAt.value).normalize(); view.moon.color.setHex(0x9dbcf2); view.moon.intensity = 0.8 * night * smooth(0.015, 0, S.out); }
  view.hemi.color.setRGB(lerp(0.10, 0.36, S.out), lerp(0.21, 0.56, S.out), lerp(0.53, 1.0, S.out)); view.hemi.intensity = lerp(0.2 * (0.35 + 0.65 * night), 0.62 * S.open + 0.05, S.out); { const a = SKY.uAur.value.w; view.hemi.color.g += 0.24 * a; view.hemi.color.b -= 0.05 * a; view.hemi.intensity += 0.06 * a; } // the northern lights on the snow
  giant.own.uWarm.value.set(0, -0.45, 0.89, 0.09 * S.open + 0.34 * S.block); giant.own.uFill.value.set(0.30, 0.33, 0.40).multiplyScalar(0.2 + 1.15 * Math.max(S.open, S.block * 0.4)); lofi.own.uFill.value.set(lerp(0.055, 0.16, S.open), lerp(0.082, 0.20, S.open), lerp(0.14, 0.30, S.open));
};

// ---------- seasons ----------
// It is winter in everybody's valley, with his hands closed over it, but not where all ten lanterns burn.
const CLOSED = { from: 3000, block: 1, sun: 0, day: 0, part: 0, lift: 0, fan: 0, seam: 0.12, real: 0.26, open: 0, out: 0 };
const season = on => { G.summer = on; SUM.uThaw.value.z = on ? EVER : 0; if (on) opening.stay(0); else { Object.assign(S, CLOSED); giant.root.visible = false; if (sky.falling) sky.refreeze(); } };
const leaves = on => { lake.swim.show = lake.raft.visible = by.town.arm.visible = on; by.tree.green.visible = shade.leaves.visible = shade.wood.visible = on; for (const o of woods.all) o.visible = on; };
// Only for one picture: the light and the snow of the other season. Gives back the way to undo it
const turnTo = (on, at) => { const s = { ...S }, z = SUM.uThaw.value.z, green = woods.all[0].visible; Object.assign(S, on ? opening.opened : CLOSED); SUM.uThaw.value.z = on ? EVER : 0; light(); SKY.uSunK.value = 0; view.shade(at, 90, 900, 0.06); leaves(on); return () => { Object.assign(S, s); SUM.uThaw.value.z = z; light(); leaves(green); }; };

// ---------- words on the screen ----------
const hint = (text, show = true) => { const e = $('hint'); if (show && text && e.dataset.t !== text) { e.dataset.t = text; e.innerHTML = text; } e.classList.toggle('on', !!show && !!text); };
const HOLD = to => `Hold ${input.touch ? '<b class="dot"></b>' : '<b>Space</b>'} to ${to}`, WALK = () => input.touch ? 'Left thumb to walk. Right thumb to look.' : '<b>W A S D</b> to walk. Mouse to look.';
const who = b => { const e = $('who'), t = b ? `<b>Number ${b.number}</b>${b.ours ? 'The first one. We lit it ourselves. There was nobody before it.' : valleys.about(b)}` : ''; if (t && e.dataset.t !== t) { e.dataset.t = t; e.innerHTML = t; } e.classList.toggle('on', !!b); };
$('marks').innerHTML = wonders.map(() => '<i></i>').join(''); const marks = [...$('marks').children];

// ---------- what happens ----------
const UPTO = 5.6, NEAR = 6.5, REACH = 2.6; // seconds to fly up to where the two hands meet. How far from a dark lantern he offers to light it, and how close he goes to do it.
// How fine the picture is: one level for everything, and one for the way into his hands, the fall and the map, where two valleys are drawn at once
// On a screen that shows 120 pictures a second: if many of ours come late, each one stays for two of the screen's, because an even 60 look smoother than 120 with holes in them. stay: how many of the screen's pictures one of ours stays, normally and with two valleys. tick: ms from one of the screen's to the next. most: how many of those make about a sixtieth of a second
const LEVEL = { one: 3, two: 3, best: 3, again: 2, found: [], stay: [1, 1], late: [0, 0], tick: 16.7, most: 1 }, screen = () => { LEVEL.tick = beat(); LEVEL.most = Math.max(1, Math.floor(18.5 / LEVEL.tick)); }, twoAtOnce = () => G.state === 'look' || G.state === 'fall' || !!G.map, suit = () => { const l = twoAtOnce() ? Math.min(LEVEL.two, LEVEL.one) : LEVEL.one; if (view.level !== l) view.level = l; }; // best: what this machine could do at the start. again: how often it may go back up to that. found: how many ms which level took, for ?fps
const plainer = () => { view.level--; if (twoAtOnce()) LEVEL.two = view.level; else LEVEL.one = view.level; };
const go = s => { G.state = s; G.t = 0; suit(); $('marks').classList.toggle('on', G.n > 0 && !G.warm && (s === 'play' || s === 'end')); enter[s]?.(); }; // nothing over the picture while the sky opens
// A point beside him: to his right, up, in front
const beside = (r, u, f, yaw = lofi.yaw) => V(lofi.pos.x + Math.cos(yaw) * r - Math.sin(yaw) * f, lofi.pos.y + u, lofi.pos.z - Math.sin(yaw) * r - Math.cos(yaw) * f);
const next = () => wonders.filter(w => !w.lit).sort((a, b) => a.at.distanceToSquared(lofi.pos) - b.at.distanceToSquared(lofi.pos))[0];
const yawTo = p => Math.atan2(lofi.pos.x - p.x, lofi.pos.z - p.z);
// The one the camera turns to when a wonder is over: the nearest without anything big on the way, and with room for the camera behind him
const ahead = () => { const all = blocks(), p = lofi.pos, cost = w => p.distanceTo(w.at) + (between(p, w.at, all) ? 60 : 0) + 40 * (1 - rig.space(yawTo(w.at))); return wonders.filter(w => !w.lit && !w.hidden).sort((a, b) => cost(a) - cost(b))[0]; }; // what is hidden stays hidden
const curve = (pts, looks, seconds, f0, f1, ease1 = smooth) => { const c = new THREE.CatmullRomCurve3(pts), l = new THREE.CatmullRomCurve3(looks); return t => { const e = ease1(0, seconds, t), p = c.getPoint(e); p.y = Math.max(p.y, land.H(p.x, p.z) + 0.4); return { p, q: lookAt(p, l.getPoint(e)), fov: lerp(f0, f1, e) }; }; };
const closeUp = () => { const small = cam.aspect < 1; return { p: beside(0.15, 1.44, small ? 1.4 : 1.08), l: beside(0, 1.165, 0.47), fov: 38 }; };
// On a phone held sideways the words of the last screen are on the left (index.html), so he is moved this far to the right of the middle
const LOW = matchMedia('(max-height: 479px) and (min-aspect-ratio: 7/5)'), ASIDE = 0.44;
// On one held upright they take up to half of it. The part of the picture that counts, from `top` to `foot`, is fitted into what they leave free, from a to b: smaller if it has to be, and moved up or down. All of these are parts of the screen's height, from 0 at the top to 1 at the bottom.
const TALL = matchMedia('(max-aspect-ratio: 4/5)'), WHOLE = { k: 1, d: 0 }, fit = (a, b, top, foot) => { const k = clamp((b - a) / (foot - top), 0.55, 1); return { k, d: Math.min(b - 0.5 - (foot - 0.5) * k, Math.max(a - 0.5 - (top - 0.5) * k, 0)) }; };
const room = () => { const end = $('end'), of = (e, side) => e.getBoundingClientRect()[side] / innerHeight, small = $('kept'); if (!TALL.matches || !small) return WHOLE; return G.warm ? fit(0.015, of(end.firstElementChild, 'top') - 0.015, -0.02, 0.55) : fit(of($('again').parentNode, 'bottom') + 0.012, small.textContent ? of(small, 'top') + 56 / innerHeight - 0.01 : 0.97, 0.585, 0.845); }; // in summer from the giant's eyes down to Lofi's feet. Otherwise all of Lofi. 56: the empty space above the small print (index.html)
addEventListener('resize', () => { if (G.state === 'end') G.fit = room(); });
// Where he stands when the sky opens, and in the last picture (place.js). gone: what is no longer where it was. The ship, once it sails, and in summer what the snow was holding
const gone = b => [...(by.ship.lit > 0 || b?.lit[wonders.indexOf(by.ship)] ? ['ship'] : []), ...(G.summer ? ['flake', 'bug', 'seed'] : [])];
const skySpot = (from, b) => { const p = openSpot(from, { way: opening.way, blocks: blocks(), gone: gone(b) }); return V(p.x, land.H(p.x, p.z), p.z); };
const lastSpot = from => { const lit = wonders.filter(w => w.lit > 0).map(w => w.name), p = lastPlace(from, { blocks: blocks(), lit, gone: gone(), aspect: cam.aspect, part: LOW.matches ? 1 - ASIDE : 1 }) ?? { x: from.x, z: from.z, yaw: from.yaw ?? lofi.yaw }; return { at: V(p.x, land.H(p.x, p.z), p.z), yaw: p.yaw }; };

// ---------- the valley in his hands ----------
// Everybody's valley is this same place. What differs is which lanterns burn, and where he stands.
// placeOf: somebody else's, from what Sui says about it. He looks towards the middle of the valley, or past whatever large thing is in the way. Where it is summer he stands close to where everybody begins (HOME), far enough from the town that no snow over it goes before the rest.
const HOME = [10, 92], placeOf = b => { if (!b.at && b.summer) { b.at = V(HOME[0], land.winterH(...HOME), HOME[1]); b.yaw = opening.way(b.at); b.lit = wonders.map(() => true); } if (!b.at) { const at = V(b.x, 0, b.z); keepIn(at, null, true); const a0 = Math.atan2(at.x, at.z), room = a => { let r = 9; for (const q of blocks(true)) for (let t = 1; t < 15; t++) r = Math.min(r, Math.hypot(at.x - Math.sin(a) * t - q.x, at.z - Math.cos(a) * t - q.z) - q.r - (q.r < 1 ? 0.6 : 1.6)); return r; }; b.yaw = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI].map(k => a0 + k).find(a => room(a) > 0) ?? a0; at.y = land.winterH(at.x, at.z); b.at = at; b.lit = wonders.map((_, k) => b.lanterns.includes(k)); } return b; };
const cupOf = (at, yaw) => V(at.x - Math.sin(yaw) * 0.5, at.y + 1.25, at.z - Math.cos(yaw) * 0.5);
// Whoever played last, and the lanterns you have lit yourself. If nobody can say who that was, it is the valley he is standing in.
const inHands = () => { if (G.map) return G.map.small; if (G.state === 'fall') return G.fall.small; if (G.state === 'look') return G.dive.small; const b = valleys.below && placeOf(valleys.below); return { at: b?.at ?? lofi.pos, lit: wonders.map((w, k) => w.lit > 0 || !!b?.lit[k]) }; };
const LONG_AGO = () => 60 + U.uTime.value; // how long a lantern has burned that somebody else lit. The horses, the ship and the light on the tower go on in there, too.
// Makes the valley out here look like the one in his hands, for as long as it takes to draw it, and gives back the way to undo that
const dress = small => camera => {
  if (small.own) { // your own stays as it is, only its lights have to be seen from up there: the lanterns you lit, embers where they are dark, and you
    const side = SUM.uSide.value, up = smooth(262, 400, camera.position.length()); SUM.uSide.value = 0; G.glow /= G.dim; trails.view(true); lamps(0, camera, lofi.cup, lerp(0.4, 2.8, up), up); view.shade(V(), 150, 900, 0.06); dive.you(V(lofi.pos.x, lofi.pos.y + 2, lofi.pos.z), up * (G.summer ? 1.7 : 1), 26, U.uTime.value * 0.42);
    return () => { trails.view(false); G.glow *= G.dim; SUM.uSide.value = side; lamps(0, cam); dive.you(lofi.pos, 0, 1, 0); };
  }
  const was = wonders.map(w => [w.lit, w.called, w.cracked]), g = lofi.group, p = g.position.clone(), q = g.quaternion.clone(); wonders.forEach((w, k) => { w.lit = small.lit[k] && (small.mine?.[k] || trails.since(k) >= 0) ? w.lit || LONG_AGO() : 0; w.called = w.cracked = true; }); trails.view(true); const back = !!small.summer !== G.summer && turnTo(!!small.summer, small.at); const bug = odd.bug.as(!!small.summer); G.glow /= G.dim; const side = SUM.uSide.value; SUM.uSide.value = 0; lamps(0, camera, cupOf(small.at, small.yaw)); G.glow *= G.dim; if (!small.mine?.[7]) { const e = smooth(-0.1, 1.4, trails.since(7)); SKY.uAur.value.z *= e; SKY.uAur.value.w *= e; } light(); if (back) SKY.uSunK.value = 0; else view.shade(small.at, 90, 900, 0.06); /* its own light and shadows, or they would jump in when it becomes the valley round the camera */ g.position.copy(small.at); g.quaternion.setFromAxisAngle(V(0, 1, 0), small.yaw);
  return () => { trails.view(false); bug(); wonders.forEach((w, k) => { [w.lit, w.called, w.cracked] = was[k]; }); SUM.uSide.value = side; if (back) back(); lamps(0, cam); light(); g.position.copy(p); g.quaternion.copy(q); };
};
// In the other player's valley, the lanterns you left dark and they had lit are burning. Back in your own they are dark again, so they are still yours to light.
const lend = on => { for (const k of G.lent) { const w = wonders[k]; douse(w); if (on) { w.lit = LONG_AGO(); w.called = w.cracked = true; } } if (!on) G.lent = []; };
// Dark, and as if it had never burned. In somebody else's valley it just has, and without this it would only do half of what it does when you light it yourself.
const douse = w => { w.lit = 0; w.called = w.cracked = w.swept = false; w.reset?.(); };
// The camera comes round in front of him, from wherever it is, and from then on goes where `then` says
const comeRound = (yaw, seconds, then) => { const o = lofi.pos, c = cam.position, a0 = Math.atan2(c.x - o.x, c.z - o.z), r0 = Math.hypot(c.x - o.x, c.z - o.z), h0 = c.y - o.y, f0 = rig.last ?? 62, side = angle(yaw + Math.PI - a0); return () => { const s = then(), t = G.t; if (t > seconds) return s; const e = smooth(0, seconds, t), a = a0 + side * e, r = lerp(r0, Math.hypot(s.p.x - o.x, s.p.z - o.z), e), p = V(o.x + Math.sin(a) * r, o.y + lerp(h0, s.p.y - o.y, e), o.z + Math.cos(a) * r); return { p, q: lookAt(p, V(o.x, o.y + 1.55, o.z).lerp(lofi.cup, smooth(0.2, 0.9, e))), fov: lerp(f0, s.fov, e) }; }; };
// The last picture: him, from a little way off
const LAST = () => LOW.matches ? [[0.9, 1.5, 6.0], [0.4, 3.4, 0], 64] : cam.aspect < 1 ? [[0.5, 1.5, 12], [0.35, 0.95, 0], 68] : [[3.6, 1.8, 6.5], [3.0, 3.5, 0], 65]; // in summer, from behind him: he looks up at the one who holds it all, and the words are in the grass
const restAt = () => { if (G.warm) { const [, p, l, fov] = opening.view([[0, ...LAST()]])[0]; return { p, q: lookAt(p, l), fov }; } const p = beside(0.5, 0.95, 7.6); p.y = Math.max(p.y, land.H(p.x, p.z) + 0.45); return { p, q: lookAt(p, beside(0, 3.0, 0)), fov: 50 }; };

// Falling. p counts valleys: 0 is your own, 1 the one in your hands, 2 the one in theirs. What comes after the point says how far down in it the camera is.
const PACE = 1 / 8, IN = 0.80, JOIN_AT = dive.sAt(dive.seen); // valleys a second in the first one, where it starts and stops, where one takes over from the last
const plunge = (p, left) => Math.min(PACE * 1.36 ** Math.max(0, p - 1.4), 1.1, 0.17 * 1.5 ** Math.max(0, left - 0.4)); // slowly through the first, then faster and faster, and slowly again through the last few. left: how many are still below
const settle = r => { // which one is around the camera now
  const F = G.fall, b = r ? placeOf(valleys.list[r - 1]) : null; F.real = r; G.wide = 1 / G.expo; wonders.forEach((w, k) => { if (b) { w.lit = b.lit[k] ? w.lit || LONG_AGO() : 0; w.called = w.cracked = true; } else if (F.own[k][0]) [w.lit, w.called, w.cracked] = F.own[k]; else douse(w); }); const { at, yaw } = b ?? (G.rest ??= lastSpot(F.here.at)); lofi.put(at.x, at.z, yaw); prints.mesh.visible = by.tree.birds.m.visible = !r; { const on = r ? !!b.summer : G.warm; if (on !== G.summer) season(on); }
  if (F.go > 0) sound.whoosh(lerp(0.10, 0.045, smooth(PACE, 1, F.speed)), clamp(0.6 / F.speed, 0.7, 3));
};
const falling = () => { const F = G.fall, n = Math.floor(F.p), s = F.p - n, b = valleys.list[n - 1], from = n ? null : F.from; return s >= JOIN_AT ? dive.fall(s, lofi.cup, lofi.yaw, from) : dive.small(b ? dive.fall(s, cupOf(b.at, b.yaw), b.yaw) : dive.fall(s, lofi.cup, lofi.yaw, from)); };

// ---------- the map ----------
// After the ending. He looks into his hands, and what he sees in there is the valley he stands in, the way he faces: whoever holds him looks into theirs just then. on: he is holding it up. k: how far the camera is on its way in, 0 to 1.
const HIGH = () => cam.aspect < 1 ? 480 : 430, TIP = 1.04, own = () => ({ own: true, number: `own ${way.pts.length}`, path: way.packed, lanterns: G.order, at: lofi.pos.clone(), yaw: lofi.yaw, lit: wonders.map(w => w.lit > 0), summer: G.summer });
const overHands = () => { const e = smooth(0, 1, G.map?.k ?? 0), u = 1 - e, to = dive.small(dive.above(HIGH(), lofi.yaw, TIP)), p = beside(1.05, 1.95, -0.7).multiplyScalar(u * u).addScaledVector(beside(1.15, 2.12, 0.6), 2 * u * e).addScaledVector(to.p, e * e); return { p, q: lookAt(p, lofi.cup), fov: lerp(62, to.fov, e) }; }; // over his right shoulder, and in between his face and his hands
const lookIn = (dt, i) => {
  let M = G.map; if (!M) { M = G.map = { k: 0, t: 0, run: 0, small: own() }; suit(); rig.show(overHands, 0.9); sound.breathe(0.2, 1.4, false); G.order.forEach((_, j) => sound.note([50, 57, 62, 66, 69, 74, 78, 81, 86, 90][j], { v: 0.05, warm: 0.6, long: 1.6, at: 0.7 + j * 0.09 })); } else if (!M.on && M.back) { M.back = false; rig.kTo = 1; rig.speed = 1 / 0.9; }
  M.on = M.held = G.mapped = true; M.t += dt; G.tend = G.reach = 0; if (rig.k >= 0.6) rig.yaw -= i.dx * 0.0028; rig.yaw -= i.x * dt * 1.5 * M.k; pose.want.set(0, 0, 0); pose.face = rig.yaw; pose.lift = pose.offer = 1; pose.bow = 0.6; G.gaze = lofi.cup; // turning round turns the valley, so what is ahead of him is always up
  // One press is enough, however short. It counts while his hands are still coming up, and he may let go of Space right after it (wants).
  if (i.press && M.t > 0.15 && !M.wants) { M.wants = true; sound.note(62, { v: 0.09, warm: 0.6, long: 1.4 }); } const on = !!valleys.below; hint(input.touch ? `Left thumb up to ${on ? 'look closer' : 'close your hands'}` : `<b>W</b> to ${on ? 'look closer' : 'close your hands'}`, M.t > 1.2 && !M.wants); if (M.wants && M.k >= 1) { if (on) return go('fall'); rig.show(restAt, 2); go('end'); }
};
const mapping = dt => { // every frame, whatever else happens. The camera leaves again the way it came, only faster.
  const M = G.map; if (!M) return; M.on = M.held; M.held = false; M.k = clamp(M.k + (M.on ? dt / (M.wants ? 0.7 : 1.3) : -dt / 0.8), 0, 1); if (!M.on && !M.back && M.k < 0.69) { M.back = true; if (G.state === 'play') rig.follow(0.55); } if (M.k > 0.6) M.run = Math.min(1, M.run + dt / 1.5); const e = smooth(0.15, 0.85, M.k); G.dim = lerp(1, 0.09, e); G.expo = lerp(1, 0.5, e); if (!M.on && M.k <= 0) { G.map = null; suit(); }
};

// The tune, when nobody is walking it. from, to: which of its notes. beat: seconds for each.
const song = { i: 0, to: 0, t: 0, beat: 0.3, how: {} }, tune = (from, to, beat, how) => Object.assign(song, { i: from, to, t: 0, beat, how }), hush = () => { song.i = song.to; };
const sing = dt => { for (song.t -= dt; song.t <= 0 && song.i < song.to; song.t += song.beat, song.i++) { if (song.i % 8 === 0) { const c = CHORDS[song.i / 8]; sound.chord(c, 0.3); sound.bass(c[0], song.how.v * 0.55); } sound.note(TUNE[song.i], song.how); } };

const light1 = w => { // light a lantern
  w.lit = 1e-3; G.n++; G.order.push(wonders.indexOf(w)); G.tend = G.reach = 0; G.fresh = false; marks[G.n - 1].classList.add('lit'); $('marks').classList.add('on'); hint('', false); w.light(sound); if (!w.quiet) sound.flare(); sound.chord(CHORDS[[0, 2, 3, 5, 8, 9, 11, 16, 17, 23][G.n - 1]]);
  if (!w.quiet) for (let i = 0; i < 44; i++) sparks.spawn(w.at.clone().add(V(0, 0.1, 0)), V((Math.random() - 0.5) * 1.6, 0.8 + Math.random() * 2, (Math.random() - 0.5) * 1.6), 0.9 + Math.random() * 0.8, 0.045, [6, 2, 0.4], -0.6);
  // least: how long it holds before a player may walk off, so that nobody misses what the lantern did
  const s = w.shots(), own = typeof s === 'function'; rig.show(own ? s : path(s), 1.7); G.glide = { w, t: 0, end: (own ? w.long : s[s.length - 1][0]) + 0.6, least: w.least };
};
// Behind him, looking that way. When something solid is at his back, only as far to one side as the camera needs for its room.
const roomy = yaw => [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6].map(k => yaw + k).find(a => rig.space(a) > 0.8) ?? yaw;
const endGlide = () => { if (G.after && G.n === wonders.length) return go('thaw'); const w = ahead(), seen = G.glide.w.winks && G.n === 2; G.glide = null; rig.behind(roomy(!w || (G.n >= ENOUGH && !G.after) ? opening.aim() : yawTo(w.at))); rig.follow(2.3); G.omen = seen ? null : { n: G.n, t: 0 }; }; // seen: the moon has just done it

// Seconds: when the snow begins to go round the lanterns, and when the light comes. THAW: where the camera is meanwhile, to his right, up and behind him
const MELT = 8.2, LIGHT = 14.6, THAW = [[0, [0.9, 0.5, -2.5], [0.05, 0.25, -0.3], 44], [4, [1.3, 0.8, -3.2], [0.1, 0.5, 0], 46], [6, [3.8, 4.5, 3.5], [0, 1.6, -9], 56], [10, [1.5, 40, 48], [0, 0, -44], 60], [LIGHT - 1, [0, 42, 52], [0, 0, -50], 60], [LIGHT + 3, [0, 32, 50], [0, 24, -60], 63], [LIGHT + 8.4, [0, 24, 44], [0, 34, -60], 66], [LIGHT + 15.4]]; // it ends in the last picture (LAST)
const enter = {
  shut() { G.free = false; lofi.put(...SPOT.start, 0); G.opened = 0; rig.behind(0); const a = closeUp(); rig.show(() => ({ p: a.p, q: lookAt(a.p, a.l), fov: a.fov }), 0); },
  wake() { // from his hands to his face, then round behind him to what he sees
    const f = [closeUp().p, beside(0.5, 1.5, 1.9), beside(2.6, 1.9, 1.9), beside(4.4, 2.7, -1.8), beside(2.6, 3.2, -6.4), beside(0.9, 2.4, -7.0)], l = [closeUp().l, beside(0, 1.62, 0.1), beside(0, 1.75, 0), beside(-0.6, 2.4, 6), beside(-1.5, 6, 22), beside(-1.5, 7.5, 26)];
    const run = curve(f, l, 10.5, 38, 62, (a, b, t) => { const u = clamp(t / 10.5, 0, 1); return u < 0.28 ? 0.2 * smooth(0, 1, u / 0.28) : 0.2 + 0.8 * smooth(0, 1, (u - 0.28) / 0.72); }); rig.show(run, 0.6); sound.breathe(0.4, 2.4); },
  play() { if (G.after) hush(); G.rest = null; G.free = true; rig.rest = 0.02; rig.swing = 1; rig.fov = 62; const w = G.after && ahead(); rig.behind(w ? yawTo(w.at) : G.warm ? opening.aim() : rig.yaw); rig.follow(2.4); }, // after the ending: turned to what is still dark
  look() { // he lifts it up and looks into it, and the camera comes round in front of him. What he holds is the valley of whoever played last, so that is where it comes down.
    G.free = false; hint('', false); const b = valleys.below && placeOf(valleys.below), to = skySpot(b?.at ?? lofi.pos, b), az = opening.aim(to), yaw = openSide(lofi.pos, cam.position, opening.aim(), [...blocks(), by.phone.leaf]); G.here = { x: lofi.pos.x, z: lofi.pos.z, yaw }; G.lent = wonders.map((w, k) => k).filter(k => b?.lit[k] && !wonders[k].lit); G.dive = { yaw, in: false, d: 2500, small: { at: to, yaw: az, lit: wonders.map((w, k) => w.lit > 0 || !!b?.lit[k]), mine: wonders.map(w => w.lit > 0) } };
    rig.show(comeRound(yaw, 3.3, () => { const s = dive.pose(Math.max(0, G.t - 3.3), az, to); G.dive.d = s.d; return G.dive.in ? s : dive.small(s); }), 0.8);
    sound.breathe(0.3, 2, false); sound.chord(CHORDS[0], 1); [62, 66, 69].forEach((m, i) => sound.note(m, { v: 0.08, warm: 0.3, long: 2, at: 0.5 + i * 0.6 })); [90, 86, 81, 78, 74, 78, 74, 69, 66, 69, 66, 62, 57, 62, 57, 50, 45, 38].forEach((m, i) => sound.note(m, { v: 0.05 + 0.005 * i, warm: i / 17, long: 2, at: 3.4 + i * 0.55 })); }, // the further down, the warmer
  sky() { G.free = false; opening.run++; opening.aim(); rig.show(path(opening.view(opening.SHOTS)), 1); },
  mirror() { G.free = true; rig.rest = -0.47; rig.swing = 0.2; rig.fov = 66; rig.behind(opening.az); rig.follow(2.6); G.shut = G.still = G.nod = 0; past.length = 0; }, // it keeps the whole of the other one's face in the picture
  dark() { if (!params.has('at') || valleys.net === 'localnet') valleys.keep(G.order, G.here?.x ?? lofi.pos.x, G.here?.z ?? lofi.pos.z, way.packed); G.kept = G.order.length; for (let i = 0; i < 4; i++) { const at = 1 + i * 1.15; sound.tone({ f: 54, slideTo: 38, v: 0.24, a: 0.01, d: 0.3, at, wet: 0.3 }); sound.tone({ f: 48, slideTo: 36, v: 0.17, a: 0.01, d: 0.3, at: at + 0.26, wet: 0.3 }); } G.after = true; G.free = false; sky.refreeze(); giant.root.visible = false; G.stars = 0; },
  out() { [50, 57, 62, 66, 69, 74, 78, 81].forEach((m, i) => sound.note(m, { v: 0.06 + 0.01 * i, warm: 0.5, long: 2.4, at: 0.3 + i * 0.62 })); G.free = false; const a = closeUp(), b = opening.view([[0, [0.8, 1.6, 5.4], [0, 2, -4], 62]])[0], gap = sky.line(2.5, 0.66); rig.show(t => {
    if (t < UPTO) { const e = Math.pow(clamp(t / UPTO, 0, 1), 2.7), p = b[1].clone().lerp(gap, e * 0.992); return { p, q: lookAt(b[1], b[2]).slerp(lookAt(b[1], gap), smooth(0, 0.35, e)), fov: 62 }; } // up into the crease between the two hands, and out between his own
    const u = smooth(UPTO, UPTO + 12, t), v = u * u * (3 - 2 * u), p = V().lerpVectors(beside(0.02, 1.36, 0.80), beside(0.5, 0.95, 7.6), v); p.y = Math.max(p.y, land.H(p.x, p.z) + 0.45); return { p, q: lookAt(p, lofi.cup.clone().lerp(beside(0, 3.0, 0), v)), fov: lerp(34, 50, v) }; }, 1.2); },
  thaw() { hint('', false); G.free = false; G.glide = G.omen = null; G.there = false; hush(); opening.run++; valleys.thaw(G.order.slice(G.kept)); },
  end() {
    document.exitPointerLock?.(); input.lock = false; const left = wonders.length - G.n, leave = s => () => { $('end').classList.remove('on'); document.activeElement?.blur(); input.lock = s === 'play'; go(s); };
    const held = 'Somebody is holding all of this.<br>Somebody is holding them, too.'; $('end').classList.toggle('warm', G.warm);
    $('end').innerHTML = `${G.warm ? `${G.told ? '' : `<p>${held}</p>`}<h2>It is warm enough now.<br>He can keep his hands open.</h2>` : `<h1>Warmer</h1><p>${held}<br>It is still too cold for open hands.</p>`}<p id="mine"></p><div><button id="deeper">Look closer</button><button id="on">Walk on${left ? `. ${left === 1 ? 'One<em> lantern is</em>' : `${left}<em> lanterns are</em>`} still dark` : ''}</button><button id="send">Send it to somebody</button><button id="again">Start again</button></div><small id="kept"></small>`;
    $('on').onclick = leave('play'); $('deeper').onclick = leave('fall'); $('again').onclick = () => location.reload(); $('send').onclick = send; G.told = true; if (G.warm) opening.aim(); tell(); $('end').classList.add('on'); G.focus = $('deeper').hidden ? '#on' : '#deeper';
  },
  fall() { // down through everybody's valley, for as long as you like
    // Out of the map it goes on from there: first down through your own valley, to yourself. first: that one
    const M = G.map, s = dive.sAt(HIGH()); G.map = null; hint('', false); G.free = false; valleys.more(); G.fall = { p: M ? s : IN, first: M?.small, from: M && { s, yaw: lofi.yaw, tip: TIP }, free: !M, real: 0, go: 1, speed: M ? 0.06 : 0, d: M ? HIGH() / K : 3, small: M?.small ?? placeOf(valleys.below), own: wonders.map(w => [w.lit, w.called, w.cracked]), here: { at: lofi.pos.clone(), yaw: lofi.yaw } }; rig.show(M ? falling : comeRound(lofi.yaw, 3, falling), 0.6); sound.breathe(0.3, 2, false); sound.chord(CHORDS[0], 1); },
};
// A link for somebody else. On a phone it goes to whatever they send things with, everywhere else it is copied.
const send = async () => {
  const b = $('send'), url = valleys.link(location.href), text = valleys.state === 'kept' ? 'I left a light on for you.' : 'There is a small light in somebody\'s hands.', all = `${text} ${url}`, done = says => { b.textContent = says; clearTimeout(send.t); send.t = setTimeout(() => { b.textContent = 'Send it to somebody'; }, 4000); };
  if (input.touch && navigator.share) { try { await navigator.share({ title: 'Warmer', text, url }); } catch { /* changed their mind */ } return; }
  try { await navigator.clipboard.writeText(all); done('Link copied. Paste it to somebody'); } catch { const e = Object.assign(document.createElement('textarea'), { value: all }); $('end').append(e); e.select(); const ok = document.execCommand?.('copy'); e.remove(); if (ok) done('Link copied. Paste it to somebody'); else b.outerHTML = `<span id="send">${url}</span>`; }
};
// The part of the last screen that waits for an answer
const tell = valleys.heard = () => { if (G.state !== 'end' || !$('mine')) return; const { me, ending, where } = valleys; $('mine').textContent = ending; $('deeper').hidden = !valleys.below || valleys.state === 'busy'; $('send').hidden = valleys.state === 'busy'; $('kept').textContent = where; if (me?.see && where) { const a = document.createElement('a'); Object.assign(a, { href: me.see, target: '_blank', rel: 'noopener', textContent: 'See yours' }); $('kept').append(' ', a); } G.fit = room(); };

const way = makePath(); // where he walked, or flew. The next player sees it as a thread of light, as far as the ending, and he sees it himself on his map.
const pose = { want: V(), carry: true, shut: 0, lift: 0, bow: 0, roll: 0, offer: 0, face: null, lean: 0, twist: 0, spin: false, tel: null, air: null }, past = []; // past: what he did a moment ago, for the one who does it after him
const beats = {
  shut(dt, i) { G.opening = i.hold ? (G.opening ?? 0) + dt : 0; G.opened = clamp(G.opened + (i.hold ? dt / 1.5 : -dt / 1.4), 0, warm.need && G.opening < 7 ? 0.2 + 0.6 * warm.share : 1); // on a first visit they open no further than the valley is ready to be seen (warm.js), but nobody holds longer than 7 seconds
     pose.shut = 1 - smooth(0.05, 1, G.opened); SKY.uLid.value = lofi.shut; hint(HOLD('open your hands'), G.t > 1.2 && G.opened < 0.35); G.gaze = lofi.cup; { const e = $('word'), t = valleys.welcome; if (t) e.textContent = t; e.classList.toggle('on', !!t && G.t > 1.8 && G.opened < 0.5); } if (G.opened >= 1) { $('word').classList.remove('on'); go('wake'); } },
  wake(dt, i) { pose.shut = 0; SKY.uLid.value = lofi.shut; G.gaze = G.t < 2.2 ? lofi.cup : null; G.lookUp = smooth(2.4, 3.6, G.t) * 0.35; $('title').classList.toggle('on', G.t > 4.9 && G.t < 10); if (G.t > 3.4 && !G.sung) { G.sung = true; tune(0, 13, 0.34, { v: 0.10, warm: 0.25, long: 1.6 }); } input.lock = G.t > 4; if (G.t > 10.6 || (G.t > 6.5 && (i.x || i.y))) { G.lookUp = 0; $('title').classList.remove('on'); go('play'); } },
  play(dt, i) {
    const w = next(), d = w ? Math.hypot(w.at.x - lofi.pos.x, w.at.z - lofi.pos.z) : 1e9, g = G.glide; $('marks').classList.toggle('on', (G.t > 9 || G.n > 0) && !G.warm); if (!i.hold) G.fresh = true; // after a lantern, Space has to be let go once before it means something new
    if (g) { g.t += dt; const to = V(g.w.stand.x - lofi.pos.x, 0, g.w.stand.z - lofi.pos.z); if (to.length() > (g.w.exact ?? 0.25) && g.t < 5) { pose.want.copy(to).setLength(Math.min(2, to.length() * 2 + 0.4)); if (g.w.quiet && to.length() > 1.3) goRound(lofi.pos, pose.want, blocks(), reaching, dt); pose.face = null; } else { pose.want.set(0, 0, 0); pose.face = yawTo(g.w.gaze); } pose.face = g.w.turn?.() ?? pose.face; G.gaze = g.t > 0.8 ? g.w.gaze : g.w.at; pose.lift = 0; if (g.t > g.end || (g.t > g.least && (i.x || i.y))) endGlide(); return; }
    const held = guest(dt, i) || ride(dt, i); if (held) { hint('', false); G.tend = G.reach = 0; return; }
    if (land.over && !i.hold && Math.hypot(lake.at.x - lofi.pos.x, lake.at.z - lofi.pos.z) < 62) G.gaze = lake.swim.look; // the whale is about to come up
    if (door.over) { hint('The door is still open.', door.since > 40 && door.since < 47); G.tend = G.reach = 0; return; } // nothing to light in summer
    if (G.omen) omen(dt, i);
    // The nearest dark lantern. From NEAR on, holding Space is about the lantern and nothing else: he walks up to it by himself, and lights it.
    if (w && d < NEAR) {
      const reach = w.reach ?? REACH; G.gaze = w.at; hint(HOLD(w.ask ?? 'light it')); if (!i.hold || !G.fresh) { G.tend = G.reach = 0; return; }
      if (d > reach && (G.reach += dt) < (w.reach ? 4 : 2.4)) { pose.want.set(w.at.x - lofi.pos.x, 0, w.at.z - lofi.pos.z).setLength(Math.min(4.2, 1.4 + (d - reach) * 3)); goRound(lofi.pos, pose.want, blocks(), reaching, dt); pose.lift = 0.3; return; }
      pose.want.set(0, 0, 0); pose.lift = 0.8; pose.face = yawTo(w.at); if ((G.tend += dt) > 0.6) light1(w); return;
    }
    // Then the light in his own hands. After the ending it is his map. Whoever holds Space on the way to a lantern close by means the lantern.
    const now = i.hold && G.fresh, offer = G.after || G.n >= ENOUGH; G.reach = 0; if (G.after) {
      const to = w && !w.hidden && d < 14 && pose.want.lengthSq() > 0.1 && Math.abs(angle(yawTo(w.at) - Math.atan2(-pose.want.x, -pose.want.z))) < 0.8; if (!i.hold) G.meant = !to; G.idle = i.x || i.y ? 0 : (G.idle ?? 0) + dt; if (((now && G.meant) || G.map?.wants) && !G.omen) return lookIn(dt, i); return hint(HOLD('look into your hands'), !G.omen && (!G.mapped || G.idle > 9)); }
    G.tend = now && offer && !G.omen ? G.tend + dt : 0; pose.lift = now ? 0.9 : 0; pose.bow = now ? 0.5 : 0; if (now) { pose.want.multiplyScalar(0.3); G.gaze = lofi.cup; } if (G.tend > 1) return go('look');
    if (!G.n) { if (G.t < 6 || (!G.walked && G.t < 14)) hint(WALK(), G.t > 0.4); else if (G.t < 40 && (G.t < 13 || (G.walked ?? 0) < 26)) hint('Everything here froze asleep. Ten lanterns can wake it.', true); else hint('', false); }
    else if (offer) hint(HOLD('look into your hands'), !G.omen); else hint('', false);
  },
  look(dt) { if (!G.dive.in && G.t > 3.3 && dive.dist(G.t - 3.3) < Math.log(dive.seen)) { const { at, yaw } = G.dive.small; G.dive.in = true; G.wide = 1 / G.expo; lofi.put(at.x, at.z, yaw); G.dive.yaw = yaw; lend(true); } const inside = G.dive.in; G.dim = inside ? 1 : lerp(1, 0.09, smooth(1.2, 4.6, G.t)); G.expo = inside ? 1 : lerp(1, 0.5, smooth(1.4, 4.4, G.t)); pose.want.set(0, 0, 0); pose.face = G.dive.yaw; pose.lift = pose.offer = 1; pose.bow = 0.6; pose.shut = 0; G.gaze = lofi.cup; if (G.t > 3.3 + dive.long) { dive.stop(); go('sky'); } },
  sky(dt) { const t = G.t; pose.want.set(0, 0, 0); pose.face = opening.az; pose.lift = lerp(1, 0, smooth(2.4, 4.4, t)); pose.bow = lerp(0.6, 0, smooth(2.4, 3.6, t)); G.gaze = t < 2.4 ? lofi.cup : null; G.lookUp = lerp(0, 0.62, smooth(2.4, 4, t)) - 0.2 * smooth(18, 25, t); opening.play(t, dt); lofi.face.lid = lerp(1, 1.5, smooth(9, 12, t)); lofi.face.open = 0.5 * smooth(11, 12, t) * (1 - smooth(27, 29, t)); lofi.face.smile = 0.012 + 0.03 * smooth(27, 30, t); if (t > 31.5) go('mirror'); },
  mirror(dt, i) { // whatever he does, the other one does
    const t = G.t, cold = smooth(6, 9, t), idle = !i.x && !i.y && !i.hold; G.calm = 1 - cold;
    G.still = idle ? G.still + dt : 0; if (G.nod > 0 || (t > 2 && t < 8 && G.still > 0.7)) { const n0 = G.nod, n = G.nod += dt; if (idle) { pose.roll = (cam.aspect < 1 ? 0.19 : 0.32) * (smooth(0, 0.5, n) - 2 * smooth(1.5, 2.2, n) + smooth(3.3, 4, n)); for (const at of [0.55, 2.2]) if (n0 < at && n >= at) { sound.rumble(0.3, 1.8); rig.shake = Math.max(rig.shake, 0.025); } } } // to somebody who only watches, he shows it himself: he tilts his head, and the other one tilts his
    if (i.hold && t > 2) { G.shut = Math.min(1, G.shut + dt / 6.2); pose.want.set(0, 0, 0); pose.face = opening.az; } else G.shut = Math.max(0, G.shut - dt / 5); const p = G.shut; pose.shut = smooth(0, 0.5, p); pose.lift = 0.5 * smooth(0, 0.3, p); pose.bow = 0.35 * smooth(0, 0.3, p); G.gutter = cold * (1 - p); G.lookUp = 0.40 * (1 - smooth(0.7, 1, p)); if (p > 0.02 && !G.held) { G.held = true; tune(32, 64, 0.3, { v: 0.09, warm: 0.6, long: 1.8 }); opening.view([[0, [1.9, 1.2, 5.4], [1.1, 3.6, 0], 64]]); rig.show(path(opening.view([[0, [1.7, 1.2, 5.4], [1.0, 3.6, 0], 64], [3.4, [0.9, 1.0, 5.0], [0.3, 4.2, -0.2], 66], [8, [0.9, 1.0, 5.0], [0.3, 4.2, -0.2], 66]])), 1.6); } else if (p <= 0.02 && G.held) { G.held = false; hush(); rig.behind(opening.az); rig.follow(1.8); }
    hint(HOLD('keep it warm'), t > 7.2 && p < 0.06); past.push({ at: G.time, speed: lofi.vel.length(), turn: angle(lofi.yaw - opening.az), roll: pose.roll }); while (past.length > 1 && G.time - past[1].at > 0.4) past.shift(); const q = past[0], big = { want: q.speed > 0.2 ? V(-Math.sin(giant.g.yaw), 0, -Math.cos(giant.g.yaw)).multiplyScalar(q.speed) : V(), face: clamp(q.turn * 0.42, -0.6, 0.6), roll: q.roll }; opening.close(smooth(0, 1, p), dt, big); SKY.uLid.value = smooth(0.35, 0.65, p); // the moon shuts while it is still too bright to see it, and opens again in the dark
    lofi.face.lid = 1.15; lofi.face.open = 0; lofi.face.smile = 0.035; if (p >= 1) go('dark'); },
  dark(dt) { const t = G.t; pose.want.set(0, 0, 0); pose.shut = 1; pose.lift = 0.25; pose.bow = 0.3; G.gutter = 0; G.stars = smooth(0.5, 4, t); G.lookUp = 0.45 * smooth(1, 2.4, t); SKY.uLid.value = 1 - smooth(2.6, 4.4, t); S.seam = lerp(0.34, 0.20, smooth(0, 5, t)); if (t > 6) go('out'); },
  out(dt) { const t = G.t; if (t > UPTO && !G.home) { G.home = true; lend(false); G.rest = lastSpot(G.here ?? lofi.pos); lofi.put(G.rest.at.x, G.rest.at.z, G.rest.yaw); sound.breathe(0.3, 2.6); tune(128, 192, 0.3, { v: 0.15, warm: 1, long: 2 }); } pose.want.set(0, 0, 0); pose.shut = 1; pose.lift = 0.3; pose.bow = t > UPTO - 1 ? 0.45 * (1 - smooth(UPTO + 5, UPTO + 8, t)) : 0; G.gaze = t > UPTO - 1 ? lofi.cup : null; G.lookUp = 0.45 * (1 - smooth(UPTO - 1.4, UPTO - 0.6, t)); const over = t < UPTO ? smooth(UPTO - 1.5, UPTO, t) : 1 - smooth(UPTO, UPTO + 2.2, t); G.expo = 1 + 3 * over * over; G.white = 14 * (t < UPTO - 0.36 ? smooth(UPTO - 0.98, UPTO - 0.36, t) : 1 - smooth(UPTO - 0.12, UPTO + 0.66, t)) ** 4; /* the light covers everything before the camera goes through his finger */ S.seam = t < UPTO ? 0.2 + 1.2 * smooth(UPTO - 2.6, UPTO, t) : 0.12; $('title').classList.remove('on'); if (t > UPTO + 11.5) go(G.n === wonders.length ? 'thaw' : 'end'); },
  end() { pose.want.set(0, 0, 0); if (G.warm) { pose.face = opening.az; pose.lift = 0.5; G.lookUp = 0.4; return; } pose.shut = 1; pose.lift = 0.3; G.gaze = lofi.cup; },
  // All ten burn. It is warm enough now: the snow goes, first round his feet, then round every lantern, one after the other as he lit them. And the one who holds it all can open his hands for good.
  thaw(dt) {
    const t = G.t - 1; pose.want.set(0, 0, 0); if (t < 0) { G.fade = 1 - smooth(0.2, 1, G.t); pose.lift = 0.3; return; }
    if (!G.there) { G.there = true; lofi.put(...HOME, 0); lofi.yaw = opening.aim(); way.pts.length = 0; door.put(false); G.dim = G.expo = 1; Object.assign(S, CLOSED); rig.show(path(opening.view(THAW.map(k => k[1] ? k : [...k, ...LAST()]))), 0); }
    G.fade = smooth(0, 1.4, t); pose.face = opening.az; pose.lift = lerp(0.2, 0.6, smooth(MELT, MELT + 4, t)); const far = s => s <= 0 ? -1 : 1.2 * (Math.exp(0.7 * s) - 1), T = SUM.uThaw.value; G.lookUp = -0.5 * smooth(1.4, 2.6, t) * smooth(6, 4.6, t) + 0.55 * smooth(LIGHT, LIGHT + 3, t);
    if (!G.summer) { T.set(lofi.pos.x, lofi.pos.z, Math.max(1e-3, 7 * smooth(1.6, 5, t), far(t - MELT - 2)), 14); G.order.forEach((k, j) => { const w = wonders[k], s = t - MELT - 0.2 * j, u = SUM.uRings.value[j]; if (s > 0 && u.z < 0) sound.note([50, 57, 62, 66, 69, 74, 78, 81, 86, 90][j], { v: 0.15, warm: 0.9, long: 3 }); u.set(w.at.x, w.at.z, far(s)); }); if (far(t - MELT) > 2000) { G.summer = true; T.z = EVER; } }
    G.mild1 = smooth(3, 12, t); if (G.summer && t > LIGHT + 4.6) odd.bug.fly(sound, { eyes: cam.position.clone(), spot: onNose }); if (t > LIGHT) opening.warm(t - LIGHT, dt); if (t > LIGHT + 3 && !G.sang) { G.sang = true; tune(0, 192, 0.3, { v: 0.14, warm: 1, long: 2 }); } // and somebody who was asleep in there flies up to him
    if (t > LIGHT + 16.2) { G.warm = G.summer = true; T.z = EVER; G.fade = 1; G.rest = { at: lofi.pos.clone(), yaw: lofi.yaw }; go('end'); }
  },
  fall(dt, i) {
    const F = G.fall, list = valleys.list, last = list.length + dive.sAt(2.3); let n = Math.floor(F.p), s = F.p - n;
    if (F.go > 0) { if (list.length - n < 7) valleys.more(); const pace = plunge(F.p, valleys.bottom ? last - F.p : 99); F.speed = ease(F.speed, pace * (1 + 0.45 * Math.cos(TAU * (s - 0.27))), dt, 1.2 + pace); if (F.real) { if (song.i >= song.to) tune(0, 176, 0.5, { v: 0.11, warm: 0.6, long: 2 }); song.beat = lerp(0.5, 0.25, smooth(PACE, 1, F.speed)); } F.p = Math.min(last, F.p + Math.min(F.speed, (last - F.p) * 1.1) * dt); if (i.hold && F.free && F.p > IN && G.t > 2 && (F.held = (F.held ?? 0) + dt) > 0.3) { F.go = -1; hush(); sound.whoosh(0.35, 2.4); [50, 57, 62, 66, 69, 74, 78, 81].forEach((m, k) => sound.note(m, { v: 0.09, warm: 0.6, long: 2, at: 0.2 + k * 0.16 })); } else if (!i.hold) { F.held = 0; F.free = true; } } // slowest where you can see him, fastest up in the sky. free: he has let go of Space since the map
    else { F.speed = ease(F.speed, -1.1, dt, 2.5); F.p = Math.max(IN, F.p + F.speed * dt); }
    n = Math.floor(F.p); s = F.p - n; const r = Math.max(0, s < JOIN_AT ? n - 1 : n), mine = F.p < JOIN_AT; if (r !== F.real) { if (r > 8 && F.go < 0) { F.p = 9 + s; settle(8); } else settle(r); } // on the way up nobody wants to pass all of them again
    F.d = s < JOIN_AT ? dive.deepAt(s) / K : dive.deepAt(s); F.small = mine ? F.first : list[F.real] ? placeOf(list[F.real]) : null; const inside = F.small ? smooth(2.4, 0.6, F.d) : 0; G.dim = lerp(1, 0.09, inside); G.expo = lerp(1, 0.5, inside);
    pose.want.set(0, 0, 0); pose.face = lofi.yaw; pose.shut = F.go > 0 ? smooth(3.2, 9, F.d) : 0; pose.offer = 1; pose.lift = mine ? 1 : 0.6; pose.bow = mine ? 0.6 : 0.35; G.gaze = F.d < 45 && F.d > 5 ? cam.position : lofi.cup; // each of them looks up as you come, and opens his hands
    who(F.go > 0 && ((s > 0.13 && s < 0.95) || F.speed > 0.4) ? list[n - 1] : null); hint(HOLD('come back up'), F.go > 0 && G.t > 4 && F.p > IN + 0.1); if (F.go < 0 && F.p <= IN) { G.dim = G.expo = 1; settle(0); rig.show(restAt, 2); go('end'); }
  },
};

// Somebody has woken up for his light, or flies off in front of him. The camera looks on until it is over or he walks on. True while he has to stand still for it.
const guest = (dt, i) => {
  const b = odd.bug, moves = i.x || i.y || i.hold; if (!b.busy) b.seen = false; else if (!b.seen && !G.omen && (b.air || !moves)) { b.seen = true; G.guest = 1e-3; const s = b.shot(lofi, cam.position); rig.show(() => { const { p, l, fov } = s(); return { p, q: lookAt(p, l), fov }; }, b.air ? 0.8 : 1.3); }
  if (!G.guest) return false; G.guest += dt; const held = b.air && G.guest < 3.4; if (!b.busy || (moves && !held)) { G.guest = 0; rig.follow(1.2); return false; } pose.face = yawTo(b.face); G.gaze = b.face; pose.lift = 0.25; if (held) pose.want.set(0, 0, 0); return held;
};
// The seed: he holds on, and the wind takes both of them over the valley to somewhere else. True while it has him.
const ride = (dt, i) => {
  const s = odd.seed, had = s.mode, far = next(), may = !G.omen && !G.guest && !G.map && !door.over && !G.summer && !(far && far.at.distanceTo(lofi.pos) < NEAR), on = s.carry(dt, i, { lofi, pose, sound, sparks, breath: GROUND.breath, may, known: wonders.filter(w => w.lit > 0).map(w => w.name) }), f = lofi.face;
  if (s.mode === 'loose') { if (had !== 'loose') G.blow = Math.ceil(G.phase / TAU) * TAU; G.phase += (G.blow - G.phase) * (1 - Math.exp(-dt * 2.2)); G.gaze = V(lofi.pos.x, lofi.pos.y + 8, lofi.pos.z).addScaledVector(s.at.clone().sub(lofi.pos), 0.4); f.lid = 1.35; } // the wind waits until he has hold of it, and then breathes out
  if (s.mode === 'fly') {
    if (had !== 'fly') { const n = Math.ceil((G.note % TUNE.length) / 8) * 8, a = n + 88 > TUNE.length ? 0 : n; tune(a, a + 88, 0.29, { v: 0.12, warm: 0.7, long: 1.9 }); rig.rest = 0.2; rig.aim = null; }
    f.lid = lerp(1.5, 1.12, smooth(2, 6, G.up = had === 'fly' ? (G.up ?? 0) + dt : 0)); f.open = 0.45 * smooth(0, 0.5, G.up) * smooth(4, 2.2, G.up); f.smile = 0.012 + 0.03 * smooth(3, 5, G.up); if (rig.idle > 1.2) { const mid = V(-4, 0, -22), off = clamp(angle(yawTo(mid) - lofi.yaw), -1.5, 1.5) * 0.85 * s.air * smooth(10, 34, Math.hypot(mid.x - lofi.pos.x, mid.z - lofi.pos.z)); rig.yaw += angle(lofi.yaw + off - rig.yaw) * (1 - Math.exp(-dt * 0.9)); } // looking a little to the side, down into the valley
  }
  if (had === 'fly' && s.mode === 'off') { hush(); G.note = song.i; f.lid = 1; f.open = 0; f.smile = 0.012; rig.rest = 0.02; const [x, z] = s.STOPS[s.spot].see; rig.aim = Math.atan2(lofi.pos.x - x, lofi.pos.z - z) - 0.2; }
  return on;
};
const onNose = () => V(0.010, -0.014, -0.3253).applyMatrix4(giant.g.headAt.matrixWorld);

// Small wrong things in the sky. One after each lantern, and each is harder to explain away.
const omen = (dt, i) => {
  const o = G.omen, t = o.t += dt, once = (k, at, fn) => { if (t > at && !o[k]) { o[k] = true; fn(); } };
  if (o.n === 1) { once('a', 1.2, () => { sound.rumble(0.4, 4); rig.shake = 0.045; }); if (t > 1.5 && t < 4 && Math.random() < dt * 50) { const p = lofi.pos; sparks.spawn(V(p.x + (Math.random() - 0.5) * 18, p.y + 8 + Math.random() * 4, p.z + (Math.random() - 0.5) * 18), V(0, -1.4, 0), 2.6, 0.12 + Math.random() * 0.18, [0.15, 0.19, 0.27], -2); } G.lookUp = 0.5 * smooth(1.6, 2.4, t) * smooth(5, 4, t); if (t > 5.2) G.omen = null; }
  else if (o.n === 2) { // the moon blinks, as soon as nothing is in front of it
    const m = SKY.uMoonAt.value, tall = cam.aspect < 1, from = side => beside(side, 0.95, -4.8, yawTo(m)), near = side => beside(Math.sign(side) * (tall ? 0.25 : 0.62), tall ? 0.85 : 0.62, tall ? -4.6 : -3.4, yawTo(m)); if (!o.a && t > 1.4) { const all = blocks(), posts = wonders.map(w => w.at), crowd = side => inFront(from(side), lofi.pos, all); o.side = [-0.9, 0.9, -1.6, 1.6, -2.3, 2.3].filter(side => [from(side), near(side)].every(c => sees(c, m, { posts, H: land.H, gone: gone() }))).sort((a, b) => crowd(a) - crowd(b))[0]; if (o.side == null) { o.t = 1.4; return; } }
    once('a', 1.4, () => { // from behind him, and then close to his head, until the moon is big enough to see that it is an eye that shuts
      const a = yawTo(m), p0 = from(o.side), p1 = near(o.side), low = p => { p.y = Math.max(p.y, land.H(p.x, p.z) + 0.42); return p; }, to = Math.sign(o.side) * (tall ? -0.06 : -0.55), [down, fov] = tall ? [0.95, 27] : [0.55, 19]; o.face = a; G.free = false; hint('', false);
      rig.show(t => { const e = smooth(0.3, 2.6, t), p = low(p0.clone().lerp(p1, e)), l = p.clone().addScaledVector(V(m.x, m.y, m.z).sub(p).normalize(), 10); return { p, q: lookAt(p, l.add(V(Math.cos(a) * to * e, -lerp(2.3, down, e), -Math.sin(a) * to * e))), fov: lerp(58, fov, e) }; }, 1.5); });
    if (o.a) { pose.face = o.face; pose.want.set(0, 0, 0); } G.lookUp = 0.55 * smooth(1.4, 2.2, t) * smooth(8.4, 7.6, t); G.calm = smooth(1.6, 2.4, t) * smooth(8, 6.5, t); SKY.uLid.value = Math.max(wink(t, 4.1, 1.9), wink(t, 5.9, 1.5)); once('b', 4.2, () => { sound.tone({ f: 62, slideTo: 41, v: 0.3, a: 0.02, d: 0.6, wet: 0.7 }); }); once('c', 5.98, () => { sound.tone({ f: 66, slideTo: 43, v: 0.24, a: 0.02, d: 0.5, wet: 0.7 }); }); if (t > 7.8 || (t > 6.9 && (i.x || i.y))) { SKY.uLid.value = 0; G.lookUp = 0; G.free = true; const w = ahead(); if (w) rig.behind(yawTo(w.at)); rig.follow(1.8); G.omen = null; } }
  else if (o.n === 3) { once('a', 1.2, () => { sound.rumble(0.6, 5); rig.shake = 0.07; }); S.seam = 0.42 * smooth(1.6, 2.6, t) * smooth(8.5, 5.5, t); S.from = 640 * smooth(1.5, 4.8, t); G.lookUp = 0.5 * smooth(1.6, 2.4, t) * smooth(6, 5, t); if (t > 8.6) { S.seam = 0; S.from = 3000; G.omen = null; } }
  else { S.seam = 0; once('a', 0.8, () => { sound.breathe(0.35, 2.6); }); if (t > 2.4) G.omen = null; }
};

// ---------- where he may walk ----------
const going = { side: 0, free: 0 }, reaching = { side: 0, free: 0 }, keepIn = (p, v, always) => {
  keepOut(p, blocks(always)); const r = Math.hypot(p.x, p.z); if (r > ROAM) { const k = Math.min(r - ROAM, 0.2) / r; p.x -= p.x * k; p.z -= p.z * k; }
};
lofi.onStep = s => { const onIce = lake.lit > 3 && Math.hypot(s.x - SPOT.whale[0], s.z - SPOT.whale[1]) < 17, green = door.over || G.summer || (GROUND.uGrow.value > 0.3 && Math.hypot(s.x - SPOT.door[0], s.z - SPOT.door[1]) < 15); sound.step(onIce ? 'ice' : green ? 'grass' : 'snow', 0.5 + 0.4 * Math.min(1, s.speed / 3)); G.walked = (G.walked ?? 0) + 1;
  if (!onIce && !green) { prints.add(s.x, s.z, s.yaw, s.side, 0.9); for (let k = 0; k < 3; k++) sparks.spawn(V(s.x, land.H(s.x, s.z) + 0.06, s.z), V((Math.random() - 0.5) * 0.9, 0.4 + Math.random() * 0.6, (Math.random() - 0.5) * 0.9), 0.5, 0.1, [0.05, 0.06, 0.085], -1.8); }
  if (G.state === 'mirror' && s.speed > 0.5) { sound.tone({ f: 46, slideTo: 32, v: 0.3, a: 0.02, d: 0.5, at: 0.35, wet: 0.5 }); rig.shake = Math.max(rig.shake, 0.03); } else if (s.speed > 2 && ++G.step % 2 === 0 && G.n) { const k = G.note++ % TUNE.length; if (k % 8 === 0) sound.chord(CHORDS[k / 8]); sound.note(TUNE[k], { v: 0.05 + 0.014 * Math.min(G.n, 5), warm: 0.2 + 0.15 * Math.min(G.n, 5), long: 1.3 }); } };

// ---------- lanterns ----------
// All of them, and the light in his hands, as they look from one camera. Gives back the one he stands closest to.
const lamps = (dt, camera, cup = lofi.cup, ember = G.state === 'play' ? 1 : 0.4, coal = 0) => { // ember: how bright the dark ones still are. coal: and how red
  const T = U.uTime.value, L = SKY.uLamp.value, cold = G.gutter ?? 0, s = by.ship, l = by.light, t = by.tree; let best = null;
  wonders.forEach((w, k) => { if (w.lit > 0) w.lit += dt; const low = 1 - cold * (0.55 + 0.35 * Math.sin(T * 13 + k * 3)); w.lantern.set(w.lit > 0 ? smooth(0, 1.2, w.lit) * low * (w.soft ?? 1) : 0, camera, 0.2, ember * (w.hidden ? smooth(26, 9, w.at.distanceTo(camera.position)) : 1), coal); w.update(dt, T, camera, sparks, sound, lofi); L[k < 8 ? k + 1 : k + 6].set(w.at.x, w.at.y, w.at.z, w.lantern.power * 1.6); const q = w.lantern.power / (6 + w.at.distanceToSquared(lofi.pos)); if (!best || q > best.q) best = { q, w }; });
  L[0].set(cup.x, cup.y, cup.z, 0.42 * G.glow * (1 - 0.8 * lofi.shut)); L[9].set(s.under?.x ?? 0, s.under?.y ?? 0, s.under?.z ?? 0, (s.warm ?? 0) * 5); L[10].set(l.top.x, l.top.y, l.top.z, l.beam * 3); L[11].set(t.crown.x, t.crown.y, t.crown.z, 2.6 * smooth(3, 7, t.lit)); const c = by.carousel; L[12].set(c.top.x, c.top.y, c.top.z, 3.6 * c.warm); L[13].set(c.herd.x, c.herd.y + 2.6, c.herd.z, 1.7 * c.running); return best;
};

// ---------- every frame ----------
const topAt = new THREE.Matrix4(), one = V(), crown = (p, q) => { lofi.group.updateWorldMatrix(false, false); topAt.multiplyMatrices(lofi.group.matrixWorld, lofi.headAt.matrix).decompose(p, q, one); p.add(V(0, 0.285, 0.05).applyQuaternion(q)); }; // the top of his head
const step = (dt, i = input.read()) => {
  U.uTall.value = view.size[1]; U.uTime.value += dt; G.time += dt; G.t += dt; const T = U.uTime.value; pose.want.set(0, 0, 0); pose.face = null; pose.shut = pose.lift = pose.bow = pose.roll = pose.offer = pose.lean = pose.twist = 0; pose.spin = false; pose.tel = pose.air = null; G.gaze = null;
  i.press = i.y > 0.5 && !G.ahead; if (i.y > 0.5) G.ahead = true; else if (i.y < 0.3) G.ahead = false; // press: he has just now pushed forward
  if (G.focus && !i.hold) { if (!input.touch) document.querySelector(G.focus)?.focus({ preventScroll: true }); G.focus = null; }
  G.stroll = G.free && !G.glide && lofi.vel.lengthSq() > 9 ? (G.stroll ?? 0) + dt : 0; // how long he has been walking without a break: then he takes longer steps
  if (G.free && !G.glide && (i.x || i.y)) { const c = rig.yaw; pose.want.set(-Math.sin(c) * i.y + Math.cos(c) * i.x, 0, -Math.cos(c) * i.y - Math.sin(c) * i.x).multiplyScalar(G.after ? lerp(5.4, 8.2, smooth(0.5, 3, G.stroll)) : lerp(4.5, 5.9, smooth(1.5, 5, G.stroll))); /* after the ending he knows the way */ goRound(lofi.pos, pose.want, blocks(), going, dt); door.guide(pose.want); }
  if (sound.on === false && (i.taps.length || i.hold)) sound.start(); beats[G.state]?.(dt, i); mapping(dt); dive.same = G.after && (G.state === 'play' || (G.state === 'fall' && G.fall.p < JOIN_AT));
  const tel = by.phone; tel.hold(dt, pose, lofi, G.glide?.w === tel); tel.rings = G.state === 'play' && !door.over && (!G.glide || G.glide.w === tel) && !(G.omen?.n === 2 && G.omen.a);
  if (G.summer && G.state !== 'thaw') opening.stay(dt); land.over = door.over || G.summer; if (!odd.seed.held) keepIn(lofi.pos, lofi.vel); lofi.update(dt, pose); if (!odd.seed.held) door.walk(dt); { const [{ p: a }, { p: b }] = lofi.feet; FEET.value.set(a.x, a.z, b.x, b.z); } lofi.own.uLong.value = lerp(0.072, 0.040, smooth(1.3, 0.45, cam.position.distanceTo(lofi.cup))); // shorter fur right in front of the camera, or its layers show
  { // his head turns to whatever matters
    let yaw = 0, pitch = G.lookUp; if (G.gaze) { const a = angle(yawTo(G.gaze) - lofi.yaw), d = Math.hypot(G.gaze.x - lofi.pos.x, G.gaze.z - lofi.pos.z); if (Math.abs(a) < 1.9) { yaw = clamp(a, -0.95, 0.95); pitch += clamp(Math.atan2(G.gaze.y - lofi.pos.y - 1.75, Math.max(d, 0.5)), -0.55, 0.75); } }
    lofi.lookYaw = ease(lofi.lookYaw, yaw, dt, 3.5); lofi.lookPitch = ease(lofi.lookPitch, pitch, dt, 3.5); const f = lofi.face; f.look.set(-Math.sin(clamp(yaw - lofi.lookYaw, -0.5, 0.5)), clamp(pitch - lofi.lookPitch, -0.3, 0.3) + (G.gaze === lofi.cup ? -0.25 : 0), -1).normalize(); f.update(dt);
  }

  if (G.state === 'play') way.add(lofi.pos.x, lofi.pos.z);
  { const g = SUM.uGate.value, sees = SUM.uGateBox.value.w > 0.5 && !door.eye, to = V(g.x, cam.position.y, g.y).sub(cam.position), far = to.length(), f = V(0, 0, -1).applyQuaternion(cam.quaternion).setY(0).normalize(); const on = SUM.uSide.value !== 0 || SUM.uThaw.value.z > 0 || (sees && far < 90 && to.dot(f) > -2), much = [0.4, 0.55, 0.75][view.level] ?? 1; woods.update(on, much); leaves(on); by.tree.green.material.uniforms.uH.value = shade.leaves.material.uniforms.uH.value = view.size[1]; meadow.update(on && (door.eye || far < 60 || SUM.uThaw.value.z > 0), door.eye || !sees ? V().copy(cam.position).addScaledVector(f, 14) : V(g.x, 0, g.y).addScaledVector(to.normalize(), 17), // through the door only what lies behind it is seen
     ([0.3, 0.42, 0.6, 0.8][view.level] ?? 1) * smooth(110, 40, cam.position.y) * (1 - 0.6 * (G.map?.k ?? 0)), S.day, view.size[1], cam.position, f); }
  // The wind is somebody breathing: out over the valley, and in again. When he picks up the telephone it holds its breath, and goes on at the other end of the line.
  G.held1 = ease(G.held1 ?? 0, tel.still ? 1 : 0, dt, tel.still ? 6 : 3.5); G.phase = tel.still && G.held1 > 0.97 ? 0 : (G.phase ?? 0) + dt * 0.72; const breath = GROUND.breath = tel.breath = Math.sin(G.phase) * (1 - G.held1), gust = smooth(0.42, 0.85, 0.5 + 0.5 * noise(T * 0.21, 3, 3)), cold = G.gutter ?? 0, quiet = G.state === 'sky' ? 1 - 0.75 * smooth(0, 1.5, G.t) : 1 - 0.85 * G.calm; G.wind = ease(G.wind, (0.35 + 0.3 * gust) * quiet + cold * 1.3 + 0.55 * tel.gale + 0.35 * odd.seed.air, dt, 1.5); U.uGust.value = 0.2 + G.wind * 0.8; lofi.own.uBlow.value.set(Math.sin(lofi.yaw), 0, Math.cos(lofi.yaw)).multiplyScalar(-breath * G.wind * 0.8);
  const N = snow.uniforms, flow = breath * (2.5 + 9 * G.wind); N.uAt.value.copy(cam.position).add(V(0, 0, -9).applyQuaternion(cam.quaternion)); N.uTravel.value -= dt * flow; N.uWind.value = -flow; N.uAmt.value = (0.55 + 0.6 * G.wind) * (1 - G.mild) * (G.state === 'sky' ? 1 - 0.9 * smooth(1, 4, G.t) : S.open > 0.3 ? 0.15 + cold * 0.6 : 1); N.uLight.value.set(lofi.cup.x, lofi.cup.y, lofi.cup.z, 0.5 * (1 - pose.shut)); snow.m.visible = !(G.state === 'look' && G.t > 2.5) && !(G.state === 'fall' && (G.fall.d < 1.2 || G.fall.d > 45));

  // Ice and grass keep no footprints
  for (const [w, r, t0, t1] of [[lake, 18, 0.6, 3.2], [by.door, 15, 5, 9]]) if (w.lit > t0 && !w.swept) { const k = 1 - smooth(t0, t1, w.lit); for (const p of prints.list) if (Math.hypot(p.x - w.at.x, p.z - w.at.z) < r) prints.set(p, Math.min(p.show, 0.9 * k)); w.swept = k <= 0; }

  { const c = by.yetis; c.raise = G.state === 'sky' ? smooth(12, 16, G.t) : G.state === 'mirror' ? 1 - smooth(0.3, 0.6, G.shut) : G.state === 'thaw' ? smooth(LIGHT + 6, LIGHT + 10, G.t) : G.state === 'end' && G.warm ? 1 : 0; if (c.raise > 0) c.toward = giant.eye(); } // they hold their lights up to him
  by.carousel.friendly = G.state === 'play'; // the horses run where he is
  { const b = by.tree.birds; b.az = opening.az; b.day = (G.summer && G.state !== 'thaw') || door.eye; b.crowd = G.state === 'sky' ? (G.t > 17.5 ? 2 : G.t > 4.3 ? 1 : 0) : G.state === 'mirror' ? (G.shut < 0.42 ? 2 : 0.5) : (G.state === 'thaw' && G.t > LIGHT + 6) || (G.state === 'end' && G.warm) ? 2 : 0; if (by.tree.lit > 12 && !G.glide) b.guest = crown; }
  // Lanterns, and the light in his hands
  const flick = 1 + 0.06 * Math.sin(T * 9) * Math.sin(T * 5.1), pulse = G.n >= ENOUGH && G.state === 'play' && !(G.after && G.mapped) ? 0.5 + 0.5 * Math.sin(T * 3.2) : 0, much = Math.min(G.n, 5), glow = G.glow = (0.55 + 0.08 * much + 0.45 * pulse) * flick * (1 - 0.35 * cold * Math.random()) * G.dim, best = lamps(dt, cam);
  lampLight.position.copy(best.w.at); lampLight.intensity = best.w.lantern.power * 5.5 * (1 - (G.over ?? 0)); const leak = 1 - 0.8 * lofi.shut; cupLight.position.copy(lofi.cup).add(V(0, 0.03, 0)); cupLight.intensity = 0.8 * glow * leak; lofi.own.uWarm.value.set(0, -0.72, -0.69, 0.62 * glow * leak); lofi.own.uLeak.value.set(lofi.cup.x, lofi.cup.y, lofi.cup.z, glow * (0.12 + 1.1 * lofi.shut));
  SKY.uFeel.value = ease(SKY.uFeel.value, G.after ? 1.2 : much * 0.16, dt, 0.4); SKY.uRidge.value = ease(SKY.uRidge.value, G.after ? 1 : by.light.lit > 9 || tel.lit > 13 ? 0.35 : 0, dt, tel.gale ? 1.2 : 0.4); GROUND.uFoot.value.copy(lofi.pos); sparks.update(dt, view.size[1]);

  const moved = sky.pose(S); { const gone = G.state === 'mirror' || (G.summer && G.state !== 'thaw'); sky.frost(dt, moved, G.state === 'sky' || G.state === 'thaw' ? opening.fallen : gone ? 60 : 0); sky.pts.material.uniforms.uK.value = gone ? 0 : G.stars; } light(); if (SKY.uSunK.value > 0) sky.shade(); if (giant.root.visible) giant.face.update(dt);
  { const on = G.state === 'play' && !G.glide, c = by.yetis.at; odd.update(dt, T, { cam, sparks, sound, lofi, breath, warm: G.summer || door.eye || (G.state === 'thaw' && G.t > LIGHT), known: G.after ? 1 : 0, spot: giant.root.visible ? onNose : null, sits: G.summer && G.state !== 'thaw', tall: view.size[1], sprouts: G.state === 'thaw' ? smooth(LIGHT - 1, LIGHT + 5, G.t) : 1 }); const leaps = G.summer && lake.swim.act === 'leap' && lake.swim.up; opening.look = odd.bug.eyed ? odd.bug.group.position : leaps ? lake.swim.look : null; opening.wow = ease(opening.wow ?? 0, leaps ? 1 : 0, dt, 4); rig.goals = on ? wonders.filter(w => !w.lit && !w.hidden).map(w => w.at) : []; rig.over = on ? Math.max(cam.aspect < 1 ? 0.3 : 0, 1.5 * smooth(11.5, 8.5, Math.hypot(lofi.pos.x - c.x, lofi.pos.z - c.z))) : 0; } // in the crowd it looks over their heads
  { const a = odd.seed.air, e = 1 - Math.exp(-dt * 1.3); rig.aloft = odd.seed.held; rig.dist += (lerp(5.1, 14, a) - rig.dist) * e; rig.side += (lerp(0.62, 1.2, a) - rig.side) * e; rig.up += (lerp(1.5, 5, a) - rig.up) * e; } // in the air it is further away, to have all of the seed in the picture
  rig.update(dt, i, odd.seed.held || (G.free && !G.glide && pose.want.lengthSq() > 0.1)); door.look(dt, !(G.state === 'play' || (G.state === 'look' && !G.dive.in))); by.yetis.mesh.castShadow = !door.eye; if (G.state === 'mirror' && !G.held && rig.idle > 1.2) rig.yaw += angle(opening.az - rig.yaw) * (1 - Math.exp(-dt * 0.7));
  { const to = (G.state === 'end' && G.fit) || WHOLE; G.small = ease(G.small, to.k, dt, 1.6); G.slide = ease(G.slide, to.d, dt, 1.6); if (G.small < 0.9995) cam.fov = Math.atan(Math.tan(cam.fov * Math.PI / 360) / G.small) * 360 / Math.PI; cam.view = Math.abs(G.slide) > 1e-4 ? { enabled: true, fullWidth: 1, fullHeight: 1, offsetX: 0, offsetY: -G.slide, width: 1, height: 1 } : null; }
  G.aside = ease(G.aside, LOW.matches && (G.state === 'end' || (G.state === 'out' && G.t > UPTO + 4)) ? 1 : 0, dt, 1.2); cam.filmOffset = -35 * ASIDE * G.aside * Math.tan(cam.fov / 360 * Math.PI) * cam.aspect; // slides the picture sideways without turning it (to three.js the film is 35 wide)
  const F = G.state === 'fall' ? G.fall : null, inside = G.state === 'look' && G.dive.in, high = inside ? G.dive.d : F ? F.d : 0, near = G.state === 'look' || G.map || G.state === 'shut' || (G.state === 'wake' && G.t < 3) || (G.state === 'out' && G.t > UPTO) || door.along(cam.position) ** 2 + door.off(cam.position) ** 2 < 6; cam.near = F ? clamp(F.d * 0.04, 0.03, 0.5) : near ? (inside ? 0.5 : 0.03) : 0.12; view.sky.uNear.value = cam.near; dive.deep = inside;
  // The thread of light: the way whoever lives there went. In the valley round the camera, and in the one that is in somebody's hands there. Not in your own.
  { const b = valleys.below, there = (d, k = d > 500 ? 0.7 * smooth(Math.log(9000), Math.log(500), Math.log(d)) : lerp(0.7, 1, smooth(Math.log(500), Math.log(40), Math.log(d)))) => k; if (G.state === 'look' && b) { const at = G.dive.small.at, k = (G.t - 2.6) / 9.8; trails.off(inside ? 'in' : 'out'); trails.set(inside ? 'out' : 'in', b, at, k, 1, G.dive.d); } else if (G.state === 'sky' && trails.out && G.t < 3.2) trails.set('out', b, G.dive.small.at, 1, 1 - smooth(0.2, 3, G.t), 6);
    else if (G.map) { const M = G.map; trails.off('out'); trails.set('in', M.small, M.small.at, M.run, 1, HIGH(), M.small.summer); }
    else if (F) { const s = F.small, o = F.real ? valleys.list[F.real - 1] : s === F.first ? null : F.first; if (o) trails.set('out', o, o.at, o.own ? 1 : there(F.d), smooth(3.5, 16, F.d), F.d, !!o.summer); else trails.off('out'); if (s && F.d < 3) trails.set('in', s, s.at, s.own ? 1 : there(F.d * K), 1, F.d * K, !!s.summer); else trails.off('in'); } else if (trails.out || trails.in) trails.off(); }
  dive.held(glow * lerp(0.9, 0.7, lofi.shut), dt, inHands()); sky.mesh.visible = sky.pts.visible = high < 190; if (high >= 190) giant.root.visible = false;
  if (G.state === 'look' && !inside) dive.draw(smooth(1.4, 3.6, G.t), G.dive.d, 1 / G.expo, dress(G.dive.small)); else if (F?.small && F.d < 3) dive.draw(smooth(3, 1, F.d), F.d * K, 1 / G.expo, dress(F.small), F.small.own ? smooth(0.96, 0.66, F.d * K / HIGH()) : undefined); else if (G.map) dive.draw(smooth(0.42, 0.8, G.map.k), cam.position.distanceTo(lofi.cup) * K, 1 / G.expo, dress(G.map.small), 0); else if (dive.disc.visible) dive.stop();
  lofi.own.uCut.value.set(lofi.cup.x, lofi.cup.y, lofi.cup.z, dive.disc.visible ? 0.118 : 0); // no fur of his arms standing in the valley
  G.wide = ease(G.wide, 1, dt, 1.6); SKY.uScope.value = G.scope = G.glide || G.omen ? smooth(3.3, 2.5, Math.log(rig.last)) : ease(G.scope, 0, dt, 3);
  const from = cam.position.distanceTo(lofi.pos), every = view.fur * (from > 40 ? 8 : from > 14 ? 4 : from > 2.6 ? 2 : 1); lofi.thin(every); giant.g.thin(view.level < 2 ? 3 : view.fur); view.shade(G.glide ? G.glide.w.at : lofi.pos, G.glide ? 62 : high > 40 || inside || odd.seed.air > 0.05 ? 90 : 34, 900, 0.06); sky.pts.material.uniforms.uPx.value = view.size[1] / 720; grade.uFade.value = G.fade; grade.uWhite.value = G.white ?? 0;

  G.over = ease(G.over ?? 0, door.over ? 1 : 0, dt, 2); const over = G.mild = ease(G.mild, door.over || G.summer ? 1 : G.state === 'thaw' ? G.mild1 ?? 0 : 0, dt, 2); if (sound.on && over > 0.4 && (G.bird = (G.bird ?? 0.4) - dt) < 0) { G.bird = 0.5 + 2.4 * Math.random(); sound.bird(over); }
  const bed = { dark: 0.3, out: 0.4, end: 0.4, fall: 0.35 }[G.state] ?? (0.6 + 0.35 * cold) * (1 - 0.5 * (G.map?.k ?? 0)); // wind and breath stay under the music, except when it gets cold
  if (sound.on) sing(dt); if (sound.on) sound.mix(dt, { phone: tel.near * Math.abs(breath) * (1 - over), wind: clamp(G.wind, 0, 1) * bed * (1 - 0.72 * over) * (1 - G.held1), gust: gust * quiet * (1 - 0.7 * over), giant: (0.3 + 0.12 * much + 0.35 * tel.gale) * quiet * bed * 0.85 * (1 - over) * (1 - G.held1), phase: G.phase, fire: best.w === tel ? 0.03 : best.q * 6 + 0.05, pad: G.state === 'shut' ? 0 : 0.12 + 0.08 * much + 0.2 * S.open + (G.home && !G.free ? 0.2 : 0), choir: opening.choir * (G.state === 'sky' || G.state === 'mirror' || G.state === 'thaw' ? 0.8 : 0), bright: 0.12 * much + 0.5 * S.open, falls: Math.max(by.water.near, over / (1 + (Math.hypot(cam.position.x - SPOT.water[0], cam.position.z - SPOT.water[1]) / 15) ** 2)) * bed });
  $('hold').classList.toggle('on', input.touch && (G.state === 'shut' || G.state === 'mirror' || (G.state === 'fall' && G.fall.go > 0) || (G.state === 'play' && G.free && !G.glide))); // only when holding it does something
};

// ---------- run ----------
// The first time something is drawn costs far more than the next. So the title's few things come first, and all the rest is drawn once behind it (warm.js).
lightHidesNothing(scene); const warm = makeWarm(view, scene), want = params.get('level'), whole = params.has('hold') || params.has('at'); // whole: everything before the loading screen goes, for tests and for going straight into the middle
// The level for two valleys at once is found by timing them, always in the picture the title shows, with all of his fur close up. Elsewhere the same two take only half as long, and it would come out too fine. TWO: how many ms they may take there. The heaviest moments take a quarter longer, and have to fit into the 16 ms of one frame.
const TWO = 13, two = () => {
  const p = cam.position.clone(), q = cam.quaternion.clone(), f = cam.fov, a = closeUp(), put = (p, q, f) => { cam.position.copy(p); cam.quaternion.copy(q); cam.fov = f; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); }; put(a.p, lookAt(a.p, a.l), cam.aspect < 1 ? a.fov * 1.25 : a.fov); lofi.thin(view.fur);
  let l = LEVEL.one; while (want == null && l > 1) { if (view.level !== l) view.level = l; const ms = view.cost(8, () => dive.draw(1, 500, 1), TWO), w = LEVELS[l].work; LEVEL.found.push(['two', l, Math.round(ms * 10) / 10]); if (ms <= TWO) break; do l--; while (l > 1 && ms * LEVELS[l].work / w > TWO * 1.04); } // past the levels that can't be it
  LEVEL.two = l; if (view.level !== LEVEL.one) view.level = LEVEL.one; put(p, q, f); dive.stop(); LEVEL.sure = true;
};
const skip = n => { G.n = 0; G.order = wonders.map((_, k) => k).slice(0, n); for (const w of wonders.slice(0, n)) { w.lit = 60; w.called = w.cracked = true; G.n++; marks[G.n - 1].classList.add('lit'); } rig.follow(0); };
const START = { shut: () => go('shut'), play: () => { go('play'); rig.follow(0); rig.behind(0); }, many: () => { START.play(); skip(+(params.get('lit') ?? 4)); }, after: () => { START.many(); G.after = true; }, look: () => { START.many(); go('look'); }, sky: () => { START.many(); go('sky'); }, mirror: () => { START.many(); opening.aim(); opening.run++; G.state = 'sky'; G.t = 31; opening.play(31, 0.01); go('mirror'); rig.k = 0; }, dark: () => { START.mirror(); G.shut = 1; opening.close(1, 0.01); go('dark'); }, out: () => { START.dark(); SKY.uLid.value = 0; G.stars = 1; S.seam = 0.2; go('out'); }, end: () => { START.out(); G.t = UPTO + 11.4; rig.show(restAt, 0); }, fall: () => { START.many(); G.after = true; go('fall'); }, thaw: () => { START.play(); skip(wonders.length); G.after = true; G.kept = G.n; go('thaw'); }, summer: () => { START.thaw(); G.there = true; lofi.put(...HOME, 0); lofi.yaw = opening.aim(); G.warm = true; season(true); go('play'); rig.follow(0); } };
const W = { THREE, V, G, odd, S, U, SKY, SUM, EVER, view, scene, cam, lofi, giant, sky, land, meadow, woods, shade, trails, door, rig, wonders, by, sound, input, opening, dive, valleys, blocks, skySpot, lastSpot, restAt, step, go, start: START, light1, LEVEL, warm, two, paused: params.has('hold') }; if (DEV || params.has('fps')) window.W = W;
if (params.has('at')) await Promise.race([asked, new Promise(r => setTimeout(r, 2500))]); // straight into the middle: then the answer has to be there already
(START[params.get('at')] ?? START.shut)();
const meter = params.has('fps') ? $('fps') : null; let last = 0, slow = 0, calm = 0, turn = 0, seen = 0, n = 0, busy = 0;
// What is still missing: as fast as it goes while the title stands there, nothing while he wakes, and then quickly whenever nothing moves and no key is down. If he never stands still it goes on in small bites, because the wonders need the first part soon and his hands the second after the fourth lantern. The timing at the end takes a tenth of a second, so it always waits until he stands still. He has to for a look into his hands.
let bite = 0, after = 0; const behind = () => {
  const title = G.state === 'shut', stands = G.state === 'play' && !G.glide && !G.map && !odd.seed.held && lofi.vel.lengthSq() < 0.01, still = stands && !input.hold && rig.idle > 0.3, every = title ? 1 : still ? 2 : warm.need ? 3 : G.state === 'wake' ? 0 : !warm.second ? 5 : G.n > 2 ? 12 : 0;
  if (!warm.left && warm.second) { if (!document.hidden && (title || still || (stands && G.n > 3))) { two(); after = 3; } } else if (every && ++bite % every === 0 && warm.next()) after = 3; // after: so many frames say nothing about how fast this machine is
};
const frame = now => {
  requestAnimationFrame(frame); const both = twoAtOnce() ? 1 : 0; if (W.paused || now - last < (Math.min(LEVEL.stay[both], LEVEL.most) - 0.5) * LEVEL.tick) return; if (++turn % 120 === 0) screen(); const dt = Math.min(G.state === 'shut' ? 0.2 : 0.05, (now - last) / 1000 || 0.016), gap = now - last; last = now; const t0 = performance.now(); if (!LEVEL.sure) behind(); step(dt); view.draw(); busy += performance.now() - t0; seen += gap; n++;
  if (after > 0) after--; else if (gap < 120) slow = gap > 24 ? slow + gap : Math.max(0, slow - gap * 0.5); if (slow > 1400 && view.level > 0) { if (view.cost(8, null, 15) > 15) { plainer(); slow = -1500; } else slow = -8000; } // a browser held at 30 fps would not get better with a plainer picture
  if (LEVEL.stay[both] < LEVEL.most && after === 0 && gap < 120) { LEVEL.late[both] = Math.max(0, LEVEL.late[both] + (gap > LEVEL.tick * 1.5 ? 1 : -0.15)); if (LEVEL.late[both] > 24) LEVEL.stay[both] = LEVEL.most; }
  calm = gap > 24 ? 0 : calm + gap; if (calm > 30000 && LEVEL.one < LEVEL.best && LEVEL.again > 0 && G.state === 'play' && !input.hold && !G.glide && !G.map && lofi.vel.lengthSq() < 0.01) { LEVEL.again--; LEVEL.one++; suit(); calm = 0; after = 3; } // it was only slow for a moment, because of something else: half a minute later it gets its finer picture back, while he stands still
  if (meter && seen > 500) { meter.textContent = `${Math.round(n * 1000 / seen)} fps, ${(busy / n).toFixed(1)} ms of work, ${view.size.join(' x ')} on ${view.full.join(' x ')}, level ${view.level}, ${view.renderer.info.render.triangles.toLocaleString()} triangles`; seen = n = busy = 0; }
};
if (DEV) W.dev = (await import('./dev.js')).makeDev(W);
step(0.016, { x: 0, y: 0, dx: 0, dy: 0, hold: false, taps: [] }); await warm.begin([...land.meshes, lofi.group, snow.m, dive.halo.m], k => far(0.55 + 0.45 * k)); view.cost(3);
// The finest picture this machine has the time for. The heaviest places take a sixth longer than the title. Above level 3 it has to keep up with a fast screen, too.
screen(); { const most = input.touch ? 3 : LEVELS.length - 1, room = Math.min(12, LEVEL.tick * 0.85), fits = (l, ms) => { if (view.level !== l) view.level = l; const took = view.cost(8, null, ms); LEVEL.found.push([l, Math.round(took * 10) / 10]); return took <= ms; }; let l = 3; view.both();
  if (want != null) l = +want; else if (fits(3, 13)) while (l < most && fits(l + 1, room)) l++; else do l--; while (l > 0 && !fits(l, 13)); if (view.level !== l) view.level = l;
  LEVEL.one = LEVEL.two = LEVEL.best = l; view.settle(); warm.rest(lofi.pos, ...view.samples); warm.jobs.push(sky.shade); if (whole) { await warm.all(); two(); } suit(); view.cost(1); }
$('load').classList.add('done'); W.ready = true; requestAnimationFrame(t => { last = t - 17; frame(t); });
// Opened in a tab behind another one it isn't drawn at all, so it uses that time to get everything ready
const unseen = new MessageChannel(), prepare = () => { if (document.hidden && (warm.left || !warm.second) && !W.paused) unseen.port2.postMessage(0); }; unseen.port1.onmessage = () => { if (!document.hidden) return; if (warm.next(50)) prepare(); else setTimeout(prepare, 30); }; document.addEventListener('visibilitychange', prepare); prepare();
