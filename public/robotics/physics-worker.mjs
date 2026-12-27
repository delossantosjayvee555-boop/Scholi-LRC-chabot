import R from '/vendor/rapier/rapier.mjs';
import { run } from './program.mjs';
import { physicsWorld } from './sim.mjs';

const ready = R.init();
onmessage = async ({data: {mission, tree, design, strength}}) => {
  await ready;
  const world = physicsWorld(R, mission, design, strength);
  try { postMessage(run(tree, mission, world)); }
  finally { world.free(); }
};
