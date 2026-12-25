// What else was on his palms when he closed his hands. Nobody has to find any of it, and nothing counts it.
import { ODD } from './plan.js';
import { makeFlake } from './flake.js';

export const makeOdd = (scene, land) => {
  const flake = makeFlake(scene, land, ODD.flake), all = [flake];
  return { all, flake,
    block: warm => all.flatMap(o => warm ? o.summer ?? [] : o.block), // what he can't walk through: in summer other things
    // warm: it is summer where the camera is, and what melts throws no shadow there
    update(dt, { cam, sparks, sound, lofi, breath, warm }) { flake.mesh.castShadow = !warm; flake.update(dt, cam, sparks, sound, lofi, breath, warm); } };
};
