// Landscapes: the energy of a bead at every place. And the strength of the noise at every place, where it is not the same.

import { Formulas } from './math/formula.js';
import { ends } from './scene.js';

const { PI, cos, exp, log, sqrt } = Math;
const NAMES = ['E', 'k', 'f', 'c'];

/** Ready-made landscapes. uses: settings that they depend on. html: the formula for reading */
export const LANDSCAPES = {
  line: {
    flat: { label: 'Flat', uses: ['tilt'], html: '<i>U</i> = −<i>f x</i>', make: ({ tilt: f }) => (x) => -f * x },
    trap: { label: 'Trap', uses: ['stiffness', 'tilt'], html: '<i>U</i> = <i>k x</i>²/2 − <i>f x</i>', make: ({ stiffness: k, tilt: f }) => (x) => (k * x * x) / 2 - f * x },
    double: { label: 'Two valleys', uses: ['height', 'tilt'], html: '<i>U</i> = <i>E</i> (<i>x</i>² − 1)² − <i>f x</i>', make: ({ height: E, tilt: f }) => (x) => E * (x * x - 1) ** 2 - f * x },
    hill: { label: 'One hill', uses: ['height', 'tilt'], html: '<i>U</i> = <i>E</i> exp(−4<i>x</i>²) − <i>f x</i>', make: ({ height: E, tilt: f }) => (x) => E * exp(-4 * x * x) - f * x },
    waves: { label: 'Waves', uses: ['height', 'tilt'], html: '<i>U</i> = <i>E</i> (1 − cos 2π<i>x</i>)/2 − <i>f x</i>', make: ({ height: E, tilt: f }) => (x) => (E * (1 - cos(2 * PI * x))) / 2 - f * x },
    formula: { label: 'Your own formula', uses: ['height', 'stiffness', 'tilt'], make: (l) => compile(l, ['x']) },
  },
  plane: {
    flat: { label: 'Flat', uses: ['tilt'], html: '<i>U</i> = −<i>f x</i>', make: ({ tilt: f }) => (x) => -f * x },
    trap: { label: 'Trap', uses: ['stiffness', 'twist'], html: '<i>U</i> = <i>k</i> (<i>x</i>² + <i>y</i>²)/2 + <i>c x y</i>', make: ({ stiffness: k, twist: c }) => (x, y) => (k * (x * x + y * y)) / 2 + c * x * y },
    double: { label: 'Two valleys', uses: ['height', 'stiffness', 'tilt'], html: '<i>U</i> = <i>E</i> (<i>x</i>² − 1)² + <i>k y</i>² − <i>f x</i>', make: ({ height: E, stiffness: k, tilt: f }) => (x, y) => E * (x * x - 1) ** 2 + k * y * y - f * x },
    ring: { label: 'Ring', uses: ['height', 'tilt'], html: '<i>U</i> = <i>E</i> (<i>r</i>² − 1)² − <i>f x</i>', make: ({ height: E, tilt: f }) => (x, y) => E * (x * x + y * y - 1) ** 2 - f * x },
    formula: { label: 'Your own formula', uses: ['height', 'stiffness', 'tilt', 'twist'], make: (l) => compile(l, ['x', 'y']) },
  },
};

function compile({ formula, height, stiffness, tilt, twist }, variables) {
  const all = new Formulas([...variables, ...NAMES]), run = all.compile([all.read(formula)], variables, NAMES), values = [height, stiffness, tilt, twist], out = [0];
  return (...x) => {
    run(...variables.map((_, i) => x[i]), values, out);
    return out[0];
  };
}

/** The energy as a function of x, or of x and y. What a drive adds is not in it. */
export function energyOf(scene) {
  const { system: { space }, landscape, drive, bumps } = scene;
  if (space === 'plane') return LANDSCAPES.plane[landscape.shape].make(landscape);
  const base = drive.kind === 'bit' ? (x) => drive.barrier * x ** 4 : LANDSCAPES.line[landscape.shape].make(landscape);
  if (!bumps.length) return base;
  return (x) => bumps.reduce((sum, [at, width, height]) => sum + height * exp(-(((x - at) / width) ** 2) / 2), base(x));
}

/** The noise at a place as a part of D, or null if it is the same everywhere */
export function profileOf({ system: { low, high }, noise: { where, contrast: c } }) {
  if (where === 'same') return null;
  const middle = (low + high) / 2, half = (high - low) / 2;
  return where === 'slope' ? (x) => 1 + (c * (x - middle)) / half : (x) => 1 - c * exp(-(((x - middle) / (0.35 * half)) ** 2));
}

export const RULES = { ito: 0, stratonovich: 0.5, third: 1 };

/** The density in equilibrium: { x, p } between both ends, or null if there is none. push: what a drive adds, a0 + a1 x + a2 x² */
export function balance(scene, { a0 = 0, push: a1 = 0, a2 = 0 } = {}, n = 400) {
  const { left, right, leftEnd, rightEnd } = ends(scene), U = energyOf(scene), D = scene.noise.strength, profile = profileOf(scene);
  if (leftEnd === 'target' || rightEnd === 'target') return null;
  const more = leftEnd === 'open' ? right - left : 0, from = left - more, h = (right - left + 2 * more) / n, x = Array.from({ length: n + 1 }, (_, i) => from + i * h);
  const u = x.map((v) => (U(v) + a0 + v * (a1 + v * a2)) / D);
  if (!u.every(Number.isFinite)) return null;
  let phi = u;
  if (profile) {
    const d = x.map(profile), alpha = RULES[scene.noise.rule];
    phi = [0];
    for (let i = 0; i < n; i++) phi.push(phi[i] + (u[i + 1] - u[i]) / sqrt(d[i] * d[i + 1]));
    phi = phi.map((v, i) => v + (1 - alpha) * log(d[i]));
  }
  const least = phi.reduce((a, b) => Math.min(a, b)), w = phi.map((v) => exp(least - v));
  if (more && Math.max(w[0], w[n]) > 1e-4) return null;                 // nothing holds the beads together
  const sum = h * w.reduce((a, b, i) => a + (i === 0 || i === n ? b / 2 : b), 0);
  return { x, p: w.map((v) => v / sum) };
}

/** The highest place that has to be crossed, above the deepest valley between both ends. For the size of the picture, and for hints. */
export function heights(U, from, to, n = 400) {
  const u = Array.from({ length: n + 1 }, (_, i) => U(from + ((to - from) * i) / n));
  const least = u.reduce((a, b) => Math.min(a, b)), most = u.reduce((a, b) => Math.max(a, b));
  let pass = least;
  for (let i = 1; i < n; i++) if (u[i] >= u[i - 1] && u[i] > u[i + 1]) pass = Math.max(pass, u[i]);
  return { least, most, pass };
}
