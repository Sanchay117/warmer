// What else was on his palms when he closed his hands. Nobody has to find any of it, and nothing counts it.
import { ODD } from './plan.js';
import { makeFlake } from './flake.js';
import { makeBug } from './bug.js';
import { makeSeed } from './seed.js';
import { makeHair } from './hair.js';

export const makeOdd = (scene, land) => {
  const flake = makeFlake(scene, land, ODD.flake), bug = makeBug(scene, land, ODD.bug), seed = makeSeed(scene, land), hair = makeHair(scene, land), all = [flake, bug, seed, hair];
  return { all, flake, bug, seed, hair,
    block: warm => all.flatMap(o => warm ? o.summer ?? [] : o.block), // what he can't walk through: in summer other things
    // warm: it is summer where the camera is, and what melts throws no shadow there. known: 1 once he has seen who holds all of this. tall: how many pixels high the picture is. sprouts: how far the seed has grown
    update(dt, T, { cam, sparks, sound, lofi, breath, warm, known, spot, sits, tall, sprouts }) { flake.mesh.castShadow = !warm; flake.update(dt, cam, sparks, sound, lofi, breath, warm); bug.own.uKnown.value = known; bug.update(dt, T, cam, sparks, sound, lofi, warm, spot, sits); seed.update(dt, T, { cam, sparks, sound, breath, warm, tall, sprouts }); hair.update(dt, cam, sound, lofi, breath); } };
};
