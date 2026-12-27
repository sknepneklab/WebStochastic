// The graphs of the page and the record of values behind them.
//
// Colours have a meaning: the first is for beads, the second for the Fokker-Planck equation, and the third, dashed, for a formula.

import { hasTarget, isStaged, signature } from '../scene.js';
import { h } from './dom.js';
import { LineGraph } from './graph.js';

const MOST = 1500;                 // samples kept; beyond that every second one is dropped
const BEADS = 0, LAW = 1, FORMULA = 2;

/** Values against time, thinned out as a run gets long. */
export class History {
  constructor() { this.clear(); }

  clear() {
    this.every = 1;
    this.count = 0;
    this.rows = [];
  }

  add(row) {
    if (row.time === this.rows.at(-1)?.time) {              // paused, or something changed at the same instant
      this.rows[this.rows.length - 1] = row;
      return;
    }
    if (this.count++ % this.every) return;
    this.rows.push(row);
    if (this.rows.length < MOST) return;
    this.rows = this.rows.filter((_, i) => i % 2 === 0);
    this.every *= 2;
  }

  column(read) { return { x: this.rows.map((row) => row.time), y: this.rows.map(typeof read === 'function' ? read : (row) => row[read]) }; }
}

/** Results of whole runs. They are kept when settings change, so that runs can be compared. */
export class Results {
  constructor() { this.list = []; }

  add(kind, scene, value) {
    this.list.push({ kind, scene: structuredClone(scene), honest: scene.method.between, value });
    if (this.list.length > 400) this.list.shift();
  }

  /** Results of runs that differ from this scene only in the settings with these names */
  like(kind, scene, ...paths) {
    const wanted = signature(scene, ...paths);
    return this.list.filter((r) => r.kind === kind && signature(r.scene, ...paths) === wanted);
  }

  points(kind, scene, path, read, ...more) {
    const [group, key] = path.split('.'), list = this.like(kind, scene, path, ...more).sort((a, b) => a.scene[group][key] - b.scene[group][key]);
    const some = (honest, tone, label) => { const own = list.filter((r) => r.honest === honest);  return { x: own.map((r) => r.scene[group][key]), y: own.map((r) => read(r.value)), dots: true, points: true, tone, label }; };
    return [some(true, BEADS), some(false, FORMULA)].filter((s) => s.x.length);
  }
}

// ------------------------------------------------------------------- formulas

/** Mean square distance of free beads */
export function freeSpread(scene, t) {
  const { system, noise, target } = scene, D = noise.strength;
  if (system.space === 'plane') return 2 * (D + noise.other) * t;
  if (system.space === 'space') return 2 * target.dimensions * D * t;
  return noise.kind === 'white' ? 2 * D * t : 2 * D * (t + noise.memory * Math.expm1(-t / noise.memory));
}

/** Mean work to drag a trap of constant stiffness k over a distance in the time T: with constant speed, and in the best way */
export const dragWork = (k, distance, T) => (distance / T) ** 2 * (T + Math.expm1(-k * T) / k);
export const leastWork = (k, distance, T) => (k * distance * distance) / (k * T + 2);

/** How far the mean place follows a slow and weak push, if there are only two valleys and jumps between them */
export function twoValleys({ landscape: { height: E }, drive: { strength, period } }, D) {
  const rate = (Math.sqrt(8 * E * 4 * E) / Math.PI) * Math.exp(-E / D), w = (2 * Math.PI) / period;          // both ways together
  return ((strength / D) * rate) / Math.hypot(rate, w);
}

/** How strongly a value follows cos(ωt), over the last whole period */
export function amplitude(rows, read, period) {
  const end = rows.at(-1)?.time, own = rows.filter((r) => r.time >= end - period), w = (2 * Math.PI) / period;
  if (own.length < 20) return NaN;
  let c = 0, s = 0, all = 0;
  for (let i = 1; i < own.length; i++) {
    const dt = own[i].time - own[i - 1].time, t = 0.5 * (own[i].time + own[i - 1].time), v = 0.5 * (read(own[i]) + read(own[i - 1]));
    c += v * Math.cos(w * t) * dt;
    s += v * Math.sin(w * t) * dt;
    all += dt;
  }
  return (2 * Math.hypot(c, s)) / all;
}

const free = ({ system: s, landscape: l, bumps }) => s.space === 'space' || (l.shape === 'flat' && l.tilt === 0 && !bumps.length);
const spaced = (from, to, n) => Array.from({ length: n }, (_, i) => from * (to / from) ** (i / (n - 1)));

/** Bars as one line that goes up and down like stairs. Heights are per length and per item in all. */
export function stairs(values, all, bins, from, to) {
  const count = new Float64Array(bins), wide = (to - from) / bins, x = [], y = [];
  for (const v of values) if (v >= from && v <= to) count[Math.min(bins - 1, Math.floor((v - from) / wide))]++;
  for (let i = 0; i < bins; i++) {
    x.push(from + i * wide, from + (i + 1) * wide);
    y.push(count[i] / (all * wide), count[i] / (all * wide));
  }
  return { x: [from, ...x, to], y: [0, ...y, 0] };
}

/** The value of a list of rows at any time */
function at(rows, read, t) {
  let a = 0, b = rows.length - 1;
  if (t >= rows[b].time) return read(rows[b]);
  while (b - a > 1) { const m = (a + b) >> 1;  if (rows[m].time <= t) a = m; else b = m; }
  const u = (t - rows[a].time) / (rows[b].time - rows[a].time || 1);
  return read(rows[a]) + u * (read(rows[b]) - read(rows[a]));
}

// --------------------------------------------------------------------- graphs

const KEY = ['beads', 'Fokker–Planck'];
/** The names of the lines, for a graph that has several */
export function graphKey(spec, scene) {
  const names = typeof spec.key === 'function' ? spec.key(scene) : spec.key;
  return names && h('div', { class: 'graph__key' }, ...names.map((name) => h('span', { hidden: !name }, h('i'), name)));
}

const axes = (yName, more = {}) => ({ xLabel: 'time', xName: 'time', yLabel: yName, yName, ...more });
const both = (app, beads, law) => [{ ...app.history.column(beads), tone: BEADS, label: 'beads' }, ...(law ? [{ ...app.history.column(law), tone: LAW, label: 'equation' }] : [])];
const share = (row) => row.gone;
const line = (scene) => scene.system.space === 'line';

/** Whether a trap of constant stiffness is moved over flat ground: then the mean work is known exactly */
const evenDrag = ({ drive: d, landscape, bumps }) => d.kind === 'trap' && d.soft === d.stiff && d.to !== d.from && landscape.shape === 'flat' && !bumps.length;

/** A result of whole runs against one setting, with the exact curve if there is one */
function against(app, graph, kind, path, values, read, curve, options = {}, ...more) {
  const exact = curve ? app.curve(path, values) : null, lines = exact ? [{ x: values, y: exact.map(curve), tone: LAW }] : [];
  graph.set([...lines, ...app.results.points(kind, app.scene, path, read, ...more)], { marks: [{ x: app.scene[path.split('.')[0]][path.split('.')[1]], name: 'now' }], ...options });
}

// needs: a condition on the scene without which the graph says nothing
export const GRAPHS = {
  arrivals: {
    label: 'When beads arrive', needs: hasTarget, key: KEY,
    make: () => new LineGraph('Arrivals per time', axes('part per time', { xLabel: 'time of arrival', wait: 'No bead has arrived yet' })),
    fill: (graph, app) => {
      const { arrivals: { times }, history: { rows }, scene: { system: { beads } } } = app;
      if (times.length < 5 || rows.length < 3) return graph.set([]);
      const sorted = Float64Array.from(times).sort(), to = 1.05 * sorted[Math.floor((app.theory?.time > 0 ? 0.985 : 0.8) * (sorted.length - 1))], bins = Math.max(8, Math.min(40, Math.round(Math.sqrt(times.length) / 1.5)));
      const n = Math.min(80, rows.length), x = Array.from({ length: n }, (_, i) => ((i + 0.5) * to) / n), h2 = to / n / 2;
      graph.set([{ ...stairs(sorted, beads, bins, 0, to), tone: BEADS }, { x: x.filter((t) => t < rows.at(-1).time), y: x.map((t) => (at(rows, share, t + h2) - at(rows, share, t - h2)) / (2 * h2)), tone: LAW }]);
    },
  },
  waiting: {
    label: 'Share still on the way', needs: hasTarget, key: KEY,
    make: () => new LineGraph('Share of beads that have not arrived, against time', axes('still on the way', { logY: true })),
    fill: (graph, app) => {
      const long = !(app.theory?.time > 0), least = 0.5 / app.scene.system.beads, clean = ({ x, y }) => ({ x, y: y.map((v) => (v > least ? v : NaN)) });
      graph.set([{ ...clean(app.history.column((r) => 1 - r.gone)), tone: LAW, label: 'equation' }, { ...clean(app.history.column((r) => r.alive / app.scene.system.beads)), tone: BEADS, label: 'beads' }], { logX: long, logY: true });
    },
  },
  share: {
    label: 'Share that has arrived', needs: hasTarget, key: KEY,
    make: () => new LineGraph('Share of beads that have arrived, against time', axes('arrived', { logX: true, least: 0.05 })),
    fill: (graph, app) => {
      const { target: t, system: { space } } = app.scene, old = Object.entries(app.shares).filter(([d]) => space === 'space' && Number(d) !== t.dimensions).map(([d, rows]) => ({ x: rows.map((r) => r[0]), y: rows.map((r) => r[1]), past: true, name: `${d}D` }));
      graph.set([...old, ...both(app, (r) => 1 - r.alive / app.scene.system.beads, share)], { reference: space === 'space' && t.dimensions === 3 ? { value: t.radius / t.distance, name: 'most in 3D: radius / distance' } : undefined });
    },
  },
  sides: {
    label: 'Which side they reach', needs: (s) => line(s) && s.target.where === 'both', key: KEY,
    make: () => new LineGraph('Share of the arrived beads that went to the right', axes('went right', { least: 0.2 })),
    fill: (graph, app) => graph.set([{ ...app.history.column((r) => (r.arrived > 0 ? r.wentRight / r.arrived : NaN)), tone: BEADS, label: 'beads' }, { ...app.history.column((r) => (r.gone > 1e-6 ? r.right / r.gone : NaN)), tone: LAW, label: 'equation' }], { reference: app.theory?.right >= 0 ? { value: app.theory.right, name: 'in the end' } : undefined }),
  },
  byPlace: {
    label: 'Right or left, from every start', needs: (s) => line(s) && s.target.where === 'both' && s.system.start === 'point', key: ['finished runs', 'exact'],
    make: () => new LineGraph('Share that goes to the right against the place of the start', { xLabel: 'start', xName: 'start', yLabel: 'go right', yName: 'go right', least: 1 }),
    fill: (graph, app) => {
      const { left, right } = app.scene.target;
      against(app, graph, 'arrival', 'system.place', Array.from({ length: 41 }, (_, i) => left + ((right - left) * (i + 0.5)) / 41), (v) => v.right, ([, r]) => r);
    },
  },
  byNoise: {
    label: 'Mean time and noise', needs: (s) => line(s) && hasTarget(s) && s.noise.kind === 'white' && s.drive.kind === 'none', key: ['finished runs', 'exact'],
    make: () => new LineGraph('Mean time of arrival against the strength of the noise', { xLabel: 'noise D', xName: '= D', yLabel: 'mean time', yName: 'mean time', log: true, wait: 'There is no mean time here' }),
    fill: (graph, app) => { const E = app.scene.landscape.height || 4;  against(app, graph, 'arrival', 'noise.strength', spaced(E / 7, 1.5 * E, 40), (v) => v.time, ([t]) => (t > 0 ? t : NaN)); },
  },
  byReset: {
    label: 'Mean time and starting again', needs: (s) => line(s) && hasTarget(s) && s.noise.kind === 'white' && s.drive.kind === 'none' && s.system.start === 'point', key: ['finished runs', 'exact'],
    make: () => new LineGraph('Mean time of arrival against the rate of starting again', { xLabel: 'how often they start again, r', xName: '= r', yLabel: 'mean time', yName: 'mean time', log: true }),
    fill: (graph, app) => against(app, graph, 'arrival', 'target.reset', spaced(0.05, 30, 50), (v) => v.time, ([t]) => (t > 0 ? t : NaN)),
  },
  spread: {
    label: 'How far they get', needs: (s) => s.drive.kind === 'none', key: ['beads', 'Fokker–Planck', 'free, exact'],
    make: () => new LineGraph('Mean square distance from the start, against time', axes('⟨distance²⟩', { log: true })),
    fill: (graph, app) => {
      const { scene, history: { rows } } = app, s = scene.system, x = rows.map((r) => r.time), exact = line(scene) && s.start === 'point' && !hasTarget(scene) && (s.width === 0 ? scene.noise.kind === 'white' : free(scene));
      graph.set([{ x, y: x.map((t) => freeSpread(scene, t)), tone: FORMULA, dashed: true, label: 'free' }, ...(exact ? [{ ...app.history.column((r) => r.cells_spread ** 2 + (r.cells_mean - s.place) ** 2 - s.width ** 2), tone: LAW, label: 'equation' }] : []), { ...app.history.column('away'), tone: BEADS, label: 'beads' }]);
    },
  },
  mean: {
    label: 'Mean place', needs: (s) => line(s) && !hasTarget(s), key: KEY,
    make: () => new LineGraph('Mean place against time', axes('mean place', { least: 0.05 })),
    fill: (graph, app) => {
      const push = app.scene.drive.kind === 'wave' ? app.history.column((r) => -r.push) : null, most = push ? Math.max(...app.history.rows.map((r) => Math.abs(r.cells_mean)), 1e-3) / app.scene.drive.strength : 0;
      graph.set([...(push ? [{ x: push.x, y: push.y.map((v) => v * most), past: true, dashed: true, name: 'the push' }] : []), ...both(app, 'mean', 'cells_mean')]);
    },
  },
  byWave: {
    label: 'Answer to the push, and noise', needs: (s) => s.drive.kind === 'wave', key: ['beads', 'Fokker–Planck', 'only jumps'],
    make: () => new LineGraph('How far the mean place follows the push, against the strength of the noise', { xLabel: 'noise D', xName: '= D', yLabel: 'answer', yName: 'answer', logX: true, least: 0.1, wait: 'Wait for two periods' }),
    fill: (graph, app) => {
      const { scene } = app, E = scene.landscape.height, x = spaced(E / 20, 4 * E, 60), two = scene.landscape.shape === 'double' && scene.landscape.tilt === 0 && !scene.bumps.length;
      const points = (which, tone) => app.results.points('wave', scene, 'noise.strength', (v) => v[which]).map((s) => ({ ...s, tone }));
      graph.set([...(two ? [{ x, y: x.map((D) => twoValleys(scene, D)), tone: FORMULA, dashed: true }] : []), ...points('beads', BEADS), ...points('law', LAW)], { marks: [{ x: scene.noise.strength, name: 'now' }] });
    },
  },
  work: {
    label: 'Work done on each bead', needs: isStaged, key: (s) => (s.drive.back ? ['on the way there', '−work on the way back'] : ['work']),
    make: () => new LineGraph('Distribution of the work', { xLabel: 'work W', xName: '= W', yLabel: 'part per energy', yName: 'part per energy', wait: 'The first run is not over yet' }),
    fill: (graph, app) => {
      const { runs, scene: { noise: { strength: D } } } = app, there = runs.findLast((r) => !r.back), back = runs.findLast((r) => r.back);
      if (!there) return graph.set([]);
      const all = [...there.work, ...(back ? Array.from(back.work, (w) => -w) : [])].sort((a, b) => a - b), from = all[Math.floor(0.002 * all.length)], to = all[Math.floor(0.998 * (all.length - 1))], more = 0.05 * (to - from) + 1e-6;
      const steps = (list, tone, label) => ({ ...stairs(list, list.length, Math.max(12, Math.min(44, Math.round(Math.sqrt(list.length) / 1.3))), from - more, to + more), tone, label });
      graph.set([...(back ? [steps(Array.from(back.work, (w) => -w), LAW)] : []), steps(there.work, BEADS)], { marks: [{ x: there.mean, name: 'mean' }, { x: app.scene.drive.kind === 'bit' ? D * Math.LN2 : there.free, name: app.scene.drive.kind === 'bit' ? 'ln 2' : 'ΔF' }] });
    },
  },
  byTime: {
    label: 'Mean work and time', needs: isStaged, key: (s) => ['finished runs', evenDrag(s) ? 'even speed, exact' : '', evenDrag(s) ? 'best way, exact' : s.drive.kind === 'bit' ? 'Landauer: D ln 2' : ''],
    make: () => new LineGraph('Mean work against the time that the protocol takes', { xLabel: 'time taken', xName: '= time', yLabel: 'mean work', yName: 'mean work', log: true, wait: 'The first run is not over yet' }),
    fill: (graph, app) => {
      const { scene } = app, { drive: d, noise: { strength: D } } = scene, x = d.kind === 'bit' ? [2, 200] : spaced(0.2, 40, 50), way = d.to - d.from, exact = evenDrag(scene);
      graph.set([...(exact ? [{ x, y: x.map((T) => dragWork(d.soft, way, T)), tone: LAW }, { x, y: x.map((T) => leastWork(d.soft, way, T)), tone: FORMULA, dashed: true }] : d.kind === 'bit' ? [{ x, y: x.map(() => D * Math.LN2), tone: FORMULA, dashed: true }] : []), ...app.results.points('work', scene, 'drive.duration', (v) => v.mean, 'drive.best').map((s) => ({ ...s, tone: BEADS }))], {
        marks: [{ x: d.duration, name: 'now' }],
      });
    },
  },
  turning: {
    label: 'How strongly they turn', needs: (s) => s.system.space === 'plane' && !hasTarget(s), key: KEY,
    make: () => new LineGraph('Mean torque against time', axes('torque', { least: 0.1 })),
    fill: (graph, app) => {
      const { landscape: l, noise: n } = app.scene;
      graph.set(both(app, 'turning', 'cells_turning'), { reference: l.shape === 'trap' ? { value: (-l.twist * (n.strength - n.other)) / l.stiffness, name: 'in the end' } : undefined });
    },
  },
};
/** Fills a graph, if there is data for it */
export const fillGraph = (spec, graph, app) => (app.current && spec.needs(app.scene) ? spec.fill(graph, app) : graph.set([]));
export const graphsFor = (scene) => Object.entries(GRAPHS).filter(([, spec]) => spec.needs(scene));
