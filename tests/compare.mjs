// Writes scenes and the densities that the engine finds with the Fokker-Planck equation, for tests/compare.py.
//
//   node tests/compare.mjs folder [case ...]

import { mkdirSync, writeFileSync } from 'node:fs';
import { tableOf } from '../docs/js/build.js';
import { profileOf } from '../docs/js/landscape.js';
import { engineOf, runUntil, sceneOf } from './common.mjs';

const folder = process.argv[2];
mkdirSync(folder, { recursive: true });
const from = { 'system.place': -1, 'system.low': -2.2, 'system.high': 2.2, 'landscape.shape': 'double', 'landscape.height': 2 };
const CASES = {                                            // settings, and how long
  white: [from, 0.6],
  reshaped: [{ ...from, bumps: [[0.4, 0.3, -3]] }, 1],
  slope: [{ 'system.low': -1, 'system.high': 1, 'system.start': 'even', 'landscape.shape': 'flat', 'noise.where': 'slope', 'noise.contrast': 0.7, 'noise.rule': 'ito' }, 1],
  third: [{ 'system.low': -1, 'system.high': 1, 'system.place': -0.5, 'system.width': 0.1, 'landscape.shape': 'flat', 'noise.where': 'middle', 'noise.contrast': 0.6, 'noise.rule': 'third' }, 0.3],
  coloured: [{ ...from, 'system.width': 0.1, 'noise.kind': 'coloured', 'noise.memory': 0.5 }, 1],
  telegraph: [{ ...from, 'system.width': 0.2, 'noise.kind': 'telegraph', 'noise.memory': 0.3 }, 1],
  heavy: [{ ...from, 'system.width': 0.1, 'noise.kind': 'inertia', 'noise.memory': 0.5 }, 1],
  arriving: [{ ...from, 'target.where': 'right', 'target.right': 1 }, 3],
  doors: [{ ...from, 'system.place': 0.2, 'target.where': 'both', 'target.left': -1, 'target.right': 0.8 }, 0.3],
  again: [{ 'system.ends': 'open', 'system.low': -3, 'system.high': 1.5, 'system.place': 0, 'landscape.shape': 'flat', 'target.where': 'right', 'target.right': 1, 'target.reset': 2.5 }, 1],
  coloured_arriving: [{ ...from, 'system.width': 0.1, 'noise.kind': 'coloured', 'noise.memory': 0.3, 'target.where': 'right', 'target.right': 1 }, 4],
};
for (const [name, [set, time]] of Object.entries(CASES)) {
  if (process.argv.length > 3 && !process.argv.includes(name)) continue;
  const scene = sceneOf({ ...set, 'system.beads': 20000, 'method.step': 0.002 }), engine = engineOf(scene), { from: a, to: b, values } = tableOf(scene), profile = profileOf(scene);
  runUntil(engine, time);
  const s = engine.status();
  writeFileSync(`${folder}/${name}.json`, JSON.stringify({
    scene: { ...scene, table: { from: a, to: b, energy: values, ...(profile ? { profile: tableOf(scene, profile).values } : {}) } },
    time: s.time, edges: Array.from(engine.edges()), density: Array.from(engine.density()), left: s.left, right: s.right,
  }));
}
