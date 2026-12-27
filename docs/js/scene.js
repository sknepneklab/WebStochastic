// A scene is everything needed to set up the page: space, landscape, noise, targets, drive, view.
// Examples, saved files and the page itself all use this one format.
//
// The friction of a bead is 1. So D is the strength of the noise and also the temperature, and energies are in the same unit.

export const FORMAT = 'webstochastic-scene';
export const VERSION = 1;

export function defaultScene() {
  return {
    format: FORMAT,
    version: VERSION,
    id: 'free',
    label: 'Free exploration',
    bumps: [],                     // made with the mouse: [[place, width, height], ...], added to the landscape on a line
    system: { space: 'line', beads: 2000, seed: 1, start: 'point', place: 0, placeY: 0, width: 0, low: -2.4, high: 2.4, ends: 'walls' },
    landscape: { shape: 'double', height: 4, stiffness: 1, tilt: 0, twist: 0, formula: 'E*(x^2 - 1)^2 - f*x' },
    noise: { kind: 'white', strength: 1, other: 1, memory: 0.5, where: 'same', contrast: 0.7, rule: 'ito' },
    target: { where: 'none', left: -1, right: 1, reset: 0, x: 1, y: 0, radius: 0.3, dimensions: 3, distance: 2 },
    drive: { kind: 'none', strength: 0.3, period: 10, from: 0, to: 3, soft: 1, stiff: 1, duration: 2, rest: 1, best: false, back: false, again: false, barrier: 8, force: 5 },
    method: { scheme: 'heun', step: 0.002, between: true, grows: false, speed: 6 },
    hand: { width: 0.25 },
    view: { density: true, law: true, balance: true, beads: true, paths: true, arrows: false, graph: 'none', background: 'paper' },
  };
}

// Limits of every number. The controls use them, and so does the check of a loaded file.
export const LIMITS = {
  system: { beads: [1, 100000], seed: [0, 1000000], place: [-100, 100], placeY: [-100, 100], width: [0, 20], low: [-100, 99], high: [-99, 100] },
  landscape: { height: [-50, 50], stiffness: [-50, 100], tilt: [-50, 50], twist: [-20, 20] },
  noise: { strength: [0.001, 100], other: [0.001, 100], memory: [0.01, 100], contrast: [-0.8, 0.8] },
  target: { left: [-100, 100], right: [-100, 100], reset: [0, 100], x: [-100, 100], y: [-100, 100], radius: [0.05, 50], dimensions: [1, 3], distance: [0.06, 100] },
  drive: { strength: [0, 50], period: [0.05, 10000], from: [-50, 50], to: [-50, 50], soft: [0.01, 200], stiff: [0.01, 200], duration: [0.02, 10000], rest: [0, 1000], barrier: [0, 40], force: [0, 50] },
  method: { step: [0.00001, 0.1], speed: [1, 2000] },
  hand: { width: [0.02, 10] },
};
const WHOLE = { system: ['beads', 'seed'], target: ['dimensions'], method: ['speed'] };

const CHOICES = {
  system: { space: ['line', 'plane', 'space'], start: ['point', 'equilibrium', 'even'], ends: ['walls', 'open'] },
  landscape: { shape: ['flat', 'trap', 'double', 'hill', 'waves', 'ring', 'formula'] },
  noise: { kind: ['white', 'coloured', 'telegraph', 'inertia'], where: ['same', 'slope', 'middle'], rule: ['ito', 'stratonovich', 'third'] },
  target: { where: ['none', 'left', 'right', 'both'] },
  drive: { kind: ['none', 'wave', 'trap', 'bit', 'hand'] },
  method: { scheme: ['heun', 'splitting', 'leimkuhler', 'euler'] },
  view: { background: ['paper', 'white', 'black'], graph: ['none', 'arrivals', 'waiting', 'share', 'sides', 'spread', 'mean', 'byNoise', 'byReset', 'byPlace', 'byWave', 'work', 'byTime', 'turning'] },
};
/** Shapes that make sense in each space */
export const SHAPES = { line: ['flat', 'trap', 'double', 'hill', 'waves', 'formula'], plane: ['flat', 'trap', 'double', 'ring', 'formula'], space: ['flat'] };

export const GROUPS = ['system', 'landscape', 'noise', 'target', 'drive', 'method', 'hand', 'view'];
export const clone = (value) => JSON.parse(JSON.stringify(value));

/** Fill a partial scene up with defaults and check it. Throws with a reason the user can read. */
export function readScene(source) {
  if (!source || typeof source !== 'object' || Array.isArray(source)) throw new Error('This file does not contain a scene.');
  if (source.format !== FORMAT) throw new Error(`This is not a ${FORMAT} file.`);
  if (source.version !== VERSION) throw new Error(`Version ${source.version} of the scene format is not supported.`);
  const scene = defaultScene();
  for (const key of ['id', 'label']) if (typeof source[key] === 'string') scene[key] = source[key].slice(0, 120);
  if (['plane', 'space'].includes(source.system?.space)) useSpace(scene, source.system.space);
  for (const group of GROUPS) {
    const given = source[group] ?? {};
    if (typeof given !== 'object') throw new Error(`"${group}" is not a group of settings.`);
    for (const [key, value] of Object.entries(given)) {
      if (!Object.hasOwn(scene[group], key)) throw new Error(`Unknown setting: ${group}.${key}`);
      const expected = typeof scene[group][key];
      if (typeof value !== expected) throw new Error(`${group}.${key} should be a ${expected}.`);
      const limits = LIMITS[group]?.[key];
      if (limits && !(value >= limits[0] && value <= limits[1])) throw new Error(`${group}.${key} must be between ${limits[0]} and ${limits[1]}.`);
      if (WHOLE[group]?.includes(key) && !Number.isInteger(value)) throw new Error(`${group}.${key} must be a whole number.`);
      const choices = CHOICES[group]?.[key];
      if (choices && !choices.includes(value)) throw new Error(`${group}.${key} must be one of: ${choices.join(', ')}.`);
      scene[group][key] = expected === 'string' ? value.slice(0, 400) : value;
    }
  }
  if (source.bumps !== undefined) {
    if (!Array.isArray(source.bumps) || source.bumps.length > 400 || !source.bumps.every((b) => Array.isArray(b) && b.length === 3 && b.every(Number.isFinite) && b[1] > 0)) throw new Error('The list of bumps is not in order.');
    scene.bumps = clone(source.bumps);
  }
  const { system: s, landscape, noise } = scene;
  if (!SHAPES[s.space].includes(landscape.shape)) throw new Error(`This landscape does not exist here: ${landscape.shape}.`);
  if (!(s.high - s.low >= 0.1)) throw new Error('The right side has to be to the right of the left side.');
  if (s.space !== 'line' && (noise.kind !== 'white' || noise.where !== 'same' || scene.drive.kind !== 'none')) throw new Error('Other kinds of noise, and drives, exist only on a line.');
  return scene;
}

/** Change the space, and with it everything that makes no sense for the new one. */
export function useSpace(scene, space) {
  const usual = defaultScene();
  for (const group of ['system', 'landscape', 'noise', 'target', 'drive', 'method']) scene[group] = usual[group];
  scene.bumps = [];
  scene.view.graph = 'none';
  scene.system.space = space;
  if (space === 'plane') Object.assign(scene.system, { low: -2.5, high: 2.5, place: -1, width: 0.05 });
  if (space === 'space') {
    scene.landscape.shape = 'flat';
    Object.assign(scene.target, { where: 'right', radius: 1, distance: 2 });
    Object.assign(scene.method, { step: 0.02, grows: true, speed: 1 });
    scene.view.graph = 'share';
  }
}

// What a scene means

const TICK = 8;                    // steps of the beads for each step of the Fokker-Planck equation
export const stepsPerTick = ({ target, drive }) => (target.reset > 0 || drive.kind !== 'none' ? TICK / 2 : TICK);
export const hasTarget = ({ system, target }) => system.space === 'space' || target.where !== 'none';
/** Both ends for a bead on a line */
export function ends({ system: s, target: t }) {
  const other = s.ends === 'open' ? 'open' : 'wall', left = t.where === 'left' || t.where === 'both', right = t.where === 'right' || t.where === 'both';
  return { left: left ? t.left : s.low, right: right ? t.right : s.high, leftEnd: left ? 'target' : other, rightEnd: right ? 'target' : other };
}
export const isStaged = ({ drive }) => drive.kind === 'trap' || drive.kind === 'bit';

/** Whether a change of this setting needs a new start. Arrivals, work and answers to a wave belong to one set of settings, so they always do. */
export function restarts(scene, group, key) {
  if (group === 'view' || group === 'hand' || (group === 'method' && key === 'speed')) return false;
  return group === 'system' || group === 'target' || group === 'drive' || hasTarget(scene) || !['none', 'hand'].includes(scene.drive.kind) || key === 'kind' || key === 'where' || (key === 'shape' && scene.system.ends === 'open') || (scene.noise.where !== 'same' && key === 'contrast');
}

/** All that decides about a result, without the settings named, such as 'noise.strength'. Two runs with the same text can be compared. */
export function signature(scene, ...without) {
  const { bumps, system, landscape, noise, target, drive } = clone(scene), all = { bumps, system, landscape, noise, target, drive };
  for (const path of ['system.beads', 'system.seed', ...without]) {
    const [group, key] = path.split('.');
    delete all[group][key];
  }
  return JSON.stringify(all);
}
