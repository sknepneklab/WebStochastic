// From a scene to an engine. The worker uses this, and so do the tests.

import { RULES, energyOf, profileOf } from './landscape.js';
import { ends, stepsPerTick } from './scene.js';

/** Functions of the engine that can fail return what went wrong, or an empty text. */
export const check = (problem) => { if (problem) throw new Error(problem); };

const POINTS = 800;                // places at which the landscape on a line is given to the engine
const FAR = 6;                     // the landscape beyond an open side, in widths of the picture
const SIDE = 160;                  // the same in a plane, for each direction

/** How far the landscape has to be known, as { from, to }. Beads can leave through an open side, and there the landscape goes on: for
 *  six times the width of the picture, or until it is so high that no bead gets there. Over even ground this is not needed,
 *  because outside of its table the engine keeps the force as it is at the end. */
export function reach(scene, U = energyOf(scene)) {
  const { low, high, ends: sides } = scene.system, wide = high - low, step = wide / 50, e = ends(scene);
  if (sides !== 'open' || (scene.landscape.shape === 'flat' && !scene.bumps.length)) return { from: low, to: high, all: true };
  const least = Math.min(...Array.from({ length: 401 }, (_, i) => U(low + (wide * i) / 400))), top = least + 40 * Math.max(scene.noise.strength, scene.landscape.height);
  const walk = (x, way) => {
    for (let i = 0; i < 50 * FAR; i++) {
      const u = U(x + way * step);
      if (!Number.isFinite(u) || U(x) > top) break;
      x += way * step;
    }
    return x;
  };
  return { from: e.leftEnd === 'open' ? walk(low, -1) : low, to: e.rightEnd === 'open' ? walk(high, 1) : high, all: false };
}

/** The landscape as a table, a little beyond where it is needed: { from, to, values } */
export function tableOf(scene, f = energyOf(scene)) {
  const { from: a, to: b } = reach(scene), more = 0.1 * (scene.system.high - scene.system.low), from = a - more, to = b + more, points = Math.round((POINTS * (to - from)) / (12 * more));
  const values = Array.from({ length: points + 1 }, (_, i) => f(from + ((to - from) * i) / points));
  if (!values.every(Number.isFinite)) throw new Error('The landscape is not a number everywhere between both sides of the picture.');
  return { from, to, values };
}

/** Settings of the engine: [kind, settings] */
export function setupOf(scene) {
  const { system: s, noise, target: t, drive: d, method: m } = scene, common = { beads: s.beads, seed: s.seed, every: stepsPerTick(scene), between: m.between };
  if (s.space === 'space') return ['space', { dimensions: t.dimensions, beads: s.beads, seed: s.seed, D: noise.strength, radius: t.radius, distance: t.distance, tick: m.step, grows: m.grows }];
  if (s.space === 'plane') {
    const half = (s.high - s.low) / 2, u = 1.1 * half, U = energyOf(scene), at = (i) => u * ((2 * i) / SIDE - 1);
    const landscape = Array.from({ length: (SIDE + 1) ** 2 }, (_, k) => U(at(k % (SIDE + 1)), at(Math.floor(k / (SIDE + 1)))));
    if (!landscape.every(Number.isFinite)) throw new Error('The landscape is not a number everywhere in the box.');
    if (s.start === 'equilibrium') throw new Error('In a plane, beads start at one place or evenly.');
    return ['plane', { ...common, half, u, points: SIDE, landscape, Dx: noise.strength, Dy: noise.other, cells: 128, even: s.start === 'even', x: s.place, y: s.placeY, width: s.width, target: t.where !== 'none', tx: t.x, ty: t.y, radius: t.radius, dt: m.step }];
  }
  const { from, to, values } = tableOf(scene), profile = profileOf(scene), e = ends(scene), wide = s.high - s.low;
  // Short cells for the density are needed wherever the landscape has some shape. This must not change while the beads move.
  const more = ['waves', 'formula'].includes(scene.landscape.shape) ? FAR * wide : 0, left = e.leftEnd === 'open' ? e.left - more : e.left, right = e.rightEnd === 'open' ? e.right + more : e.right;
  if (!(e.left < e.right) || e.left < s.low - 1e-9 || e.right > s.high + 1e-9) throw new Error('The targets have to be in the picture, the left one to the left of the right one.');
  // The density of beads with only two pushes has very sharp edges, which need short cells. With two values it is also quick to calculate.
  const fine = noise.kind === 'telegraph' ? 2400 : 400, cells = Math.max(400, Math.min(8000, Math.round((fine * (right - left)) / wide)));
  // With a memory, all beads that start at one point would move as a few sharp lines. The density cannot show them, so the group has a small width.
  return ['line', {
    ...common, lo: s.low, hi: s.high, left, right, left_end: e.leftEnd, right_end: e.rightEnd,
    u0: from, u1: to, landscape: values, profile: profile ? tableOf(scene, profile).values : [], rule: RULES[noise.rule],
    D: noise.strength, motion: noise.kind, memory: noise.memory, width: Math.max(s.width, noise.kind === 'white' ? 0 : 0.15 * Math.sqrt(noise.strength * noise.memory)), cells, start: s.start, place: s.place,
    reset: t.where === 'none' ? 0 : t.reset, dt: m.step, grows: m.grows, scheme: m.scheme,
    drive: { kind: d.kind, strength: d.strength, period: d.period, c0: d.from, c1: d.to, k0: d.soft, k1: d.stiff, duration: d.duration, rest: d.rest, best: d.best, back: d.back, again: d.again, barrier: d.barrier, force: d.force },
  }];
}

export function make(engine, scene) { check(engine.make(...setupOf(scene))); }
/** Other settings for the same beads */
export function apply(engine, scene) { check(engine.change(setupOf(scene)[1])); }
