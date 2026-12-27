// The parts of the page that work without a page: scenes, examples, files, graphs, and the worker with all of its commands.
//
//   node tests/page.mjs [group ...]

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { EXAMPLES } from '../docs/examples/index.js';
import { reach, tableOf } from '../docs/js/build.js';
import { LANDSCAPES, energyOf } from '../docs/js/landscape.js';
import { REFERENCES } from '../docs/js/references.js';
import { SHAPES, clone, defaultScene, hasTarget, isStaged, readScene, restarts, signature, useSpace } from '../docs/js/scene.js';
import { GRAPHS, History, Results, fillGraph, graphsFor } from '../docs/js/ui/graphs.js';
import { near, ok, runGroups, sceneOf, startWorker } from './common.mjs';

const worker = await startWorker(), { send, until } = worker;
const status = () => worker.frame.status;
const refusedBy = (promise) => promise.then(() => '', (error) => error.message);
const refused = (action) => { try { action(); } catch (error) { return error.message; } return ''; };
const buttonsOf = (e) => e.guide.sections.flatMap((s) => s.tries ?? []);
/** Scenes of an example: at the start, and after each button of its guide, one after the other as on the page */
function* scenesOf(e) {
  let scene = sceneOf({}, e.scene);
  yield ['the start', scene];
  for (const t of buttonsOf(e)) yield [t.label, scene = sceneOf(t.set ?? {}, scene)];
}

await runGroups({
  texts() {
    ok(new Set(EXAMPLES.map((e) => e.id)).size === EXAMPLES.length, 'examples have different names');
    for (const e of EXAMPLES) {
      ok(!refused(() => [...scenesOf(e)]), `${e.id}: ${refused(() => [...scenesOf(e)])}`);
      ok(e.label && e.guide.intro, `${e.id}: a name and a first sentence`);
      for (const { title, body = [], list = [], tries = [] } of e.guide.sections) ok(title && body.length + list.length + tries.length > 0, `${e.id}: a section with content`);
      for (const key of e.guide.references ?? []) ok(REFERENCES[key], `${e.id}: reference ${key}`);
    }
    for (const [key, [text, doi]] of Object.entries(REFERENCES)) ok(text.length > 40 && /^10\.\d{4,}\//.test(doi), `reference ${key}`);
  },

  async buttons() {                                          // every button of every guide leads to beads that move
    for (const e of EXAMPLES) for (const [label, scene] of scenesOf(e)) {
      const problem = await refusedBy((async () => {
        await send('create', { scene });
        await send('step', { ticks: Math.min(scene.method.speed, 20) });
      })());
      const { frame } = worker, sum = frame.density.reduce((a, b) => a + b, 0);
      ok(!problem && Object.values(frame.status).every(Number.isFinite), `${e.id}, ${label}: ${problem}`);
      ok(!(frame.status.stiffness > 0.7), `${e.id}, ${label}: the step is short enough`);
      if (scene.system.space !== 'space') near(sum, 1, 2e-4, `${e.id}, ${label}: the density adds up to one`);
      const g = GRAPHS[scene.view.graph];
      ok(scene.view.graph === 'none' || g?.needs(scene), `${e.id}, ${label}: the graph fits`);
    }
  },

  async running() {
    const scene = sceneOf({ 'system.beads': 500, 'method.speed': 10 });
    await send('create', { scene });
    ok(!worker.frame.running && status().time === 0, 'it waits at the start');
    await send('run');
    const { frames } = worker;
    await until((f) => f.status.time >= 2);
    ok(worker.frames - frames >= 10, 'a frame after every ten ticks');
    ok(worker.frame.paths.length > 0, 'with a piece of the paths');
    await send('settings', { scene: sceneOf({ 'noise.strength': 2 }, scene) });
    ok(worker.frame.running, 'new settings do not stop it');
    await send('pause');
    const { steps } = status();
    await new Promise((r) => { setTimeout(r, 60); });
    ok(status().steps === steps, 'pause');
    await send('step', { ticks: 3 });
    ok(status().steps > steps && !worker.frame.running, 'some steps');

    await send('create', { scene: sceneOf({ 'system.beads': 20000, 'method.speed': 1000 }) });
    await send('run');
    const from = performance.now(), start = worker.frames;
    await until(() => worker.frames >= start + 5);
    ok(performance.now() - from < 1000, `frames come often, whatever the speed: ${((performance.now() - from) / 5).toFixed(0)} ms`);
    await send('pause');

    const target = sceneOf({ 'system.beads': 300, 'system.place': 0, 'landscape.shape': 'flat', 'target.where': 'both', 'target.left': -0.5, 'target.right': 0.5, 'method.speed': 20 });
    let arrived = 0, theory;
    worker.listen((f) => {
      arrived += f.arrivals.length / 2;
      theory ??= f.theory;
    });
    await send('create', { scene: target });
    await send('run');
    const last = await until((f) => f.finished);
    worker.listen(() => {});
    ok(arrived === 300 && last.status.alive === 0 && !last.running, 'a run ends when the last bead has arrived, and each arrival is told once');
    near(theory.time, 0.125, 1e-4, 'the exact mean time comes with the first frame');

    const staged = sceneOf({ 'system.beads': 300, 'system.start': 'equilibrium', 'system.low': -4, 'system.high': 5, 'landscape.shape': 'flat', 'drive.kind': 'trap', 'drive.to': 1, 'drive.duration': 0.5, 'drive.rest': 0.5, 'drive.back': true });
    await send('create', { scene: staged });
    const runs = [];
    worker.listen((f) => runs.push(...(f.runs ?? [])));
    await send('run');
    await until((f) => f.finished);
    worker.listen(() => {});
    ok(runs.length === 2 && !runs[0].back && runs[1].back && runs[0].work.length === 300, 'there and back');
  },

  async commands() {
    const hand = sceneOf({ 'system.beads': 2000, 'system.start': 'equilibrium', 'system.low': -5, 'system.high': 5, 'landscape.shape': 'flat', 'drive.kind': 'hand' });
    await send('create', { scene: hand });
    await send('step', { ticks: 20 });
    await send('hand', { place: 2 });
    await send('step', { ticks: 1500 });
    near(status().cells_mean, 2, 0.01, 'the beads follow the hand');
    ok(status().work > 0, 'and this takes work');

    const escape = sceneOf({}, EXAMPLES.find((e) => e.id === 'escape').scene), list = await send('curve', { scene: escape, path: 'noise.strength', values: [0.5, 1, 2] });
    near(list[1][0], 17.3162, 0.02, 'mean time from the curve');
    ok(list[0][0] > 800 && list[2][0] < 3, 'and with other noise');
    const sides = sceneOf({}, EXAMPLES.find((e) => e.id === 'sides').scene), places = await send('curve', { scene: sides, path: 'system.place', values: [-0.4, 0, 0.5, 3] });
    near(places[0][1], 0.3, 1e-3, 'gone to the right from −0.4');
    near(places[2][1], 0.75, 1e-3, 'and from 0.5');
    ok(Number.isNaN(places[3][1]), 'a start that is not possible has no answer');
  },

  async far() {                                              // beads that leave the picture through an open side
    const waves = sceneOf({ 'landscape.shape': 'waves', 'landscape.height': 1, 'landscape.tilt': 6, 'system.low': -1, 'system.high': 1, 'system.ends': 'open', 'system.place': 0, 'system.beads': 200, 'method.speed': 40 }), known = reach(waves);
    ok(Math.abs(known.to - 13) < 1e-9 && known.from > -13, `the landscape goes on outside: ${known.from} to ${known.to}`);
    await send('create', { scene: waves });
    await send('run');
    const last = await until((f) => f.stopped || f.status.time > 20);
    ok(/far away/.test(last.stopped), 'the run ends where the landscape is not known any more');
    for (const [set, all] of [[{ 'landscape.shape': 'flat' }, true], [{ 'landscape.shape': 'waves', 'system.ends': 'walls' }, true], [{ 'landscape.shape': 'trap', 'landscape.stiffness': 5 }, false]]) {
      const scene = sceneOf({ 'system.ends': 'open', ...set }), r = reach(scene), { from, to, values } = tableOf(scene), U = energyOf(scene);
      ok(r.all === all && from < r.from && to > r.to && values.length < 13000, `${scene.landscape.shape}: a table of ${values.length}`);
      near(values[7], U(from + (7 * (to - from)) / (values.length - 1)), 1e-9 * (1 + Math.abs(values[7])), 'and it is right');
    }
    // Changes during a run, also where the landscape goes on
    for (const shape of ['waves', 'flat', 'hill']) {
      const scene = sceneOf({ 'landscape.shape': shape, 'system.ends': 'open', 'system.beads': 100 });
      await send('create', { scene });
      for (const set of [{ 'landscape.height': 6 }, { 'landscape.tilt': 2 }, { 'noise.strength': 3 }, { bumps: [[0.5, 0.2, -3]] }]) {
        const problem = await refusedBy(send('settings', { scene: sceneOf(set, scene) }));
        ok(!problem, `${shape}, changed ${Object.keys(set)}: ${problem}`);
      }
      ok(restarts(scene, 'landscape', 'shape'), 'another shape needs a new start there');
    }
  },

  async graphs() {                                           // every graph, with and without data
    const spy = { set(series, options) { this.series = series;  this.options = options; } };
    for (const e of EXAMPLES) for (const [label, scene] of scenesOf(e)) {
      const history = new History(), results = new Results(), arrivals = { times: [], sides: { left: 0, right: 0 } }, runs = [];
      const app = { scene, history, results, arrivals, runs, shares: {}, theory: null, frame: null, current: false, curve: () => null };
      for (const [name, spec] of graphsFor(scene)) ok(!refused(() => fillGraph(spec, spy, app)), `${e.id}, ${label}: ${name} without data`);
      worker.listen((f) => {
        for (let i = 0; i < f.arrivals.length; i += 2) { arrivals.times.push(f.arrivals[i]);  arrivals.sides[f.arrivals[i + 1] ? 'right' : 'left']++; }
        history.add({ ...f.status, gone: f.status.left + f.status.right, arrived: arrivals.times.length, wentRight: arrivals.sides.right });
      });
      await send('create', { scene });
      for (let k = 0; k < 4; k++) await send('step', { ticks: 5 });
      worker.listen(() => {});
      Object.assign(app, { frame: worker.frame, current: true, theory: worker.frame.theory, edges: worker.frame.edges, curve: (path, values) => values.map(() => [1, 0.5]) });
      const work = Float32Array.from({ length: 50 }, (_, i) => i / 10);
      runs.push({ back: false, work, time: 1, mean: 2.45, free: 1 });
      if (scene.drive.back) runs.push({ back: true, work, time: 1, mean: 2.45, free: 1 });
      results.add('work', scene, { mean: 2, free: 1 });
      results.add('arrival', scene, { time: 1, error: 0.1, right: 0.5 });
      results.add('wave', scene, { law: 0.2, beads: 0.2 });
      for (const [name, spec] of graphsFor(scene)) {
        const problem = refused(() => fillGraph(spec, spy, app));
        ok(!problem, `${e.id}, ${label}: ${name}: ${problem}`);
        ok(spy.series.every((s) => s.x.length === s.y.length), `${name}: as many x as y`);
        const key = typeof spec.key === 'function' ? spec.key(scene) : spec.key;
        ok(!key || key.length > Math.max(-1, ...spy.series.filter((s) => s.tone !== undefined).map((s) => s.tone)) || spy.series.some((s) => s.points), `${name}: the key has a word for every colour`);
      }
    }
    const history = new History();
    for (let t = 0; t < 5000; t++) history.add({ time: t });
    ok(history.rows.length < 1600 && history.rows[0].time === 0 && history.rows.at(-1).time > 4900, 'a long run is thinned out');
    const results = new Results(), a = sceneOf({ 'noise.strength': 1 }), b = sceneOf({ 'noise.strength': 2 }), c = sceneOf({ 'landscape.height': 1 });
    for (const s of [a, b, c]) results.add('arrival', s, { time: 1 });
    ok(results.like('arrival', a, 'noise.strength').length === 2, 'only runs that differ in one setting are compared');
    ok(signature(a, 'noise.strength') === signature(b, 'noise.strength') && signature(a) !== signature(b), 'and this is what a signature says');
  },

  async refusals() {
    await send('create', { scene: sceneOf({ 'system.beads': 77 }) });
    const problem = await refusedBy(send('create', { scene: sceneOf({ 'target.where': 'both', 'target.left': 1, 'target.right': -1 }) }));
    ok(problem && status().alive === 77, `targets in the wrong order, and the old beads stay: ${problem}`);
    ok(await refusedBy(send('create', { scene: sceneOf({ 'target.where': 'right', 'target.right': -1.5, 'system.place': 0 }) })), 'a start behind the target');
    for (const text of ['', 'x +', 'x * alert(1)', 'log(x)', 'constructor', '1/(x-x)']) ok(await refusedBy(send('create', { scene: sceneOf({ 'landscape.shape': 'formula', 'landscape.formula': text }) }).catch((e) => { throw e; })) || refused(() => sceneOf({ 'landscape.shape': 'formula', 'landscape.formula': text })), `the formula “${text}”`);
    for (const [what, change] of Object.entries({
      format: (x) => { x.format = 'x'; }, version: (x) => { x.version = 9; }, number: (x) => { x.noise.strength = -1; }, whole: (x) => { x.system.seed = 1.5; }, word: (x) => { x.system.start = 'magic'; }, type: (x) => { x.view.beads = 'yes'; },
      unknown: (x) => { x.view.sound = true; }, bumps: (x) => { x.bumps = [[1, 2]]; }, order: (x) => { x.system.low = 3;  x.system.high = 1; }, shape: (x) => { x.landscape.shape = 'ring'; },
    })) {
      const bad = clone(defaultScene());
      change(bad);
      ok(refused(() => readScene(bad)), `a scene with a wrong ${what} is refused`);
    }
    for (const space of ['plane', 'space', 'line']) {
      const scene = defaultScene();
      useSpace(scene, space);
      ok(!refused(() => readScene(scene)), `a change to ${space} leaves a good scene`);
      for (const shape of space === 'space' ? [] : SHAPES[space]) {
        const s = sceneOf({ 'system.space': space, 'landscape.shape': shape });
        ok(LANDSCAPES[space][shape] && Number.isFinite(energyOf(s)(0.3, 0.2)), `${space}: ${shape}`);
      }
    }
  },

  async saving() {                                           // the same settings give the same run, bead by bead
    for (const id of ['shape', 'arrive', 'again', 'find', 'turn', 'memory']) {
      const scene = sceneOf({}, EXAMPLES.find((e) => e.id === id).scene), places = [];
      for (const s of [scene, readScene(JSON.parse(JSON.stringify({ ...scene, table: { from: 0 } })))]) {
        await send('create', { scene: s });
        await send('step', { ticks: 30 });
        places.push(Array.from(worker.frame.positions).join());
      }
      ok(places[0] === places[1] && places[0].length > 100, `${id}: the same run from a file`);
    }
    ok(!hasTarget(defaultScene()) && !isStaged(defaultScene()), 'the usual scene has no target and no drive');
  },

  files() {
    const root = new URL('../docs/', import.meta.url), html = readFileSync(new URL('index.html', root), 'utf8');
    for (const [, path] of html.matchAll(/(?:src|href)="(\.?\/?[^":#]+)"/g)) ok(existsSync(new URL(path, root)), path);
    ok(existsSync(new URL('assets/beads.py', root)) && existsSync(new URL('.nojekyll', root)), 'the script, and the file for GitHub Pages');
    const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1])), icons = readFileSync(new URL('js/ui/icons.js', root), 'utf8');
    for (const name of readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.js'))) {
      const at = new URL(name, root), text = readFileSync(at, 'utf8');
      for (const [, path] of text.matchAll(/^(?:import|export) .*from '(\..*)';$/gm)) ok(existsSync(new URL(path, at)), `${name} needs ${path}`);
      for (const [, icon] of text.matchAll(/\bicon(?:\(|: )'([a-z-]+)'/g)) ok(icons.includes(`'${icon}':`) || icons.includes(`${icon}:`), `${name} needs the icon ${icon}`);
      for (const [, id] of text.matchAll(/\$\('([^']+)'\)/g)) ok(ids.has(id), `${name} needs #${id}`);
      const own = text.replace(/^\s*(\/\/|\*).*$/gm, '').replace(/(Shell|SAMoS|Vertex Model|Field) Explorer/g, '');
      ok(!/\bshells?\b|thomson|tissue|vertex|vertices|nematic|bubble/i.test(own), `${name} has nothing left from its siblings`);
    }
  },
});
process.exit();
