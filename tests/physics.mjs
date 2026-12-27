// Everything that the guides say about numbers, checked with the scenes of the guides themselves.
//
//   node tests/physics.mjs [group ...]

import { EXAMPLES } from '../docs/examples/index.js';
import { amplitude, dragWork, leastWork } from '../docs/js/ui/graphs.js';
import { engineOf, near, ok, runGroups, runUntil, sceneOf } from './common.mjs';

const guide = (id) => EXAMPLES.find((e) => e.id === id);
/** The scene after pressing a button of a guide */
const after = (id, label, more = {}) => {
  const e = guide(id), t = label && e.guide.sections.flatMap((s) => s.tries ?? []).find((b) => b.label === label);
  if (label && !t) throw new Error(`${id} has no button “${label}”`);
  return sceneOf({ ...t?.set, ...more }, sceneOf({}, e.scene));
};
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
const error = (list) => { const m = mean(list);  return Math.sqrt(mean(list.map((x) => (x - m) ** 2)) / list.length); };
/** Runs until all have arrived. Returns their times and the last status. */
function arrive(scene, longest = Infinity) {
  const engine = engineOf(scene), times = [];
  while (engine.status().alive > 0 && engine.status().time < longest) {
    engine.run(20);
    const list = engine.arrivals();
    for (let i = 0; i < list.length; i += 2) times.push(list[i]);
  }
  return { times, theory: engine.theory(), status: engine.status(), engine };
}
/** Density from the Fokker-Planck equation as a function of the place */
function densityOf(engine) {
  const edges = engine.edges(), cells = engine.density();
  return (x) => { let i = 0;  while (i + 2 < edges.length && edges[i + 1] <= x) i++;  return cells[i + 1] / (edges[i + 1] - edges[i]); };
}
function work(scene) {
  const engine = engineOf(scene), runs = [];
  while (engine.status().stage < 4) {
    engine.run(20);
    runs.push(...engine.runs());
  }
  return { runs, engine };
}

await runGroups({
  one() {
    for (const [label, D] of [['Five thousand beads', 1], ['Four times the noise', 4]]) {
      const engine = engineOf(after('one', label, { 'system.beads': 20000 }));
      for (const t of [1, 4]) {
        runUntil(engine, t);
        const { away, cells_spread, time } = engine.status();
        near(cells_spread ** 2, 2 * D * time, 2e-3 * D * time, `${label}: the equation spreads as 2Dt`);
        near(away, 2 * D * time, 0.05 * D * time, 'and so do the beads');
      }
    }
  },

  arrive() {
    const { times, theory } = arrive(after('arrive', 'Times of arrival'));
    near(theory.time, 1.5, 1e-4, 'the mean time is 1.5');
    near(mean(times), 1.5, 4 * error(times), 'for the beads as well');
    ok(times.filter((t) => t < 1.5).length > 0.6 * times.length, 'most beads come earlier');
    const seen = arrive(after('arrive', 'Look between steps', { 'system.beads': 20000 })), missed = arrive(after('arrive', 'Do not look between steps', { 'system.beads': 20000 }));
    near(mean(seen.times), 1.5, 4 * error(seen.times), 'long steps, with a look between them');
    ok(mean(missed.times) > 1.5 + 6 * error(missed.times), `without it, beads arrive too late: ${mean(missed.times)}`);
    const open = after('arrive', 'No wall'), { status, theory: never, engine } = arrive(open, 200);
    ok(never.time < 0, 'without a wall there is no mean time');
    near((1 - status.right) * Math.sqrt(Math.PI * status.time), 1, 0.01, 'and those on the way become fewer as 1/√t');
    near(engine.status().alive / open.system.beads, 1 - status.right, 0.02, 'beads too');
  },

  escape() {
    for (const [D, exact] of [[1, 17.316], [0.5, 875]]) near(engineOf(after('escape', '', { 'noise.strength': D, 'system.beads': 1 })).theory().time, exact, 1e-3 * exact, `mean time for D = ${D}`);
    const { times, theory } = arrive(after('escape', 'D = 1.5', { 'system.beads': 4000 }));
    near(mean(times), theory.time, 4 * error(times), 'beads and exact time for D = 1.5');
    const late = times.filter((t) => t > theory.time), on = late.map((t) => t - theory.time);
    near(mean(on), theory.time, 4 * error(on) + 0.05 * theory.time, 'who has waited for long has to wait just as long again');
  },

  sides() {
    for (const [label, right] of [['Start at −0.4', 0.3], ['Start at 0.5', 0.75], ['On the top', 0.5]]) {
      const { status, theory, engine } = arrive(after('sides', label));
      near(theory.right, right, 1e-3, label);
      near(status.right, theory.right, 2e-3, 'followed in time');
      ok(engine.status().alive === 0, 'all have left');
    }
    const left = engineOf(after('sides', 'A little to the left')).theory().right, right = engineOf(after('sides', 'A little to the right')).theory().right;
    ok(left < 0.25 && right > 0.75, `a small step from the top decides nearly everything: ${left}, ${right}`);
    ok(engineOf(after('sides', 'A steady push')).theory().right > 0.6, 'with a push the casino wins');
  },

  again() {
    const time = (r) => engineOf(after('again', '', { 'target.reset': r, 'system.beads': 1 })).theory().time;
    near(time(2.54), 1.5441, 2e-3, 'the best mean time');
    ok(time(2.3) > time(2.54) && time(2.8) > time(2.54), 'and the best rate');
    ok(time(0.3) > 2 && time(20) > 3, 'both others are clearly worse');
    const { times } = arrive(after('again', 'About right: r = 2.5', { 'system.beads': 10000 }));
    near(mean(times), time(2.5), 4 * error(times), 'beads');
  },

  find() {
    const left = (label, time, beads = 4000) => { const e = engineOf(after('find', label, { 'system.beads': beads }));  while (e.status().time < time) e.run(5);  const s = e.status();  return [1 - s.left, s.alive / beads]; };
    const [one, oneBeads] = left('In one dimension', 1e4), [two, twoBeads] = left('In two dimensions', 1e6), [three, threeBeads] = left('In three dimensions', 1e4), [half] = left('Half as large, in 3D', 1e4);
    ok(one < 0.01 && oneBeads < 0.015, `in one dimension everyone arrives: ${one}`);
    near(1 / two, 11, 0.6, 'in two, one of eleven is on the way after a million');
    near(twoBeads, two, 0.02, 'beads');
    near(three, 0.5, 0.01, 'in three, half of them never come back');
    near(threeBeads, three, 0.035, 'beads');
    near((1 - three) / (1 - half), 2, 0.03, 'a target twice as large catches twice as many');
  },

  memory() {
    const settle = (label, more) => { const e = engineOf(after('memory', label, more));  runUntil(e, 12);  return e; };
    const white = settle('White noise').status(), slow = settle('With a memory of 1').status(), heavy = settle('A heavy bead in the trap').status();
    near(white.cells_spread, 1, 0.01, 'white noise in the trap');
    near(slow.cells_spread, Math.SQRT1_2, 0.01, 'with a memory it looks colder');
    near(heavy.cells_spread, 1, 0.01, 'a heavy bead is where a light one is');
    const edge = densityOf(settle('Only two values, memory 1.5')), middle = densityOf(settle('Only two values, memory 0.2')), v = Math.sqrt(1 / 1.5);
    ok(edge(0.97 * v) > 1.5 * edge(0) && edge(1.03 * v) < 1e-3, 'run and tumble with a long memory: at the edges');
    ok(middle(0) > 1.2 * middle(1.5), 'with a short one: in the middle');
    const walls = { 'landscape.shape': 'flat', 'system.low': -2, 'system.high': 2, 'view.graph': 'none' }, even = densityOf(settle('', { ...walls })), crowd = densityOf(settle('With a memory', walls));
    near(even(1.95) / even(0), 1, 0.02, 'white noise between walls is even');
    ok(crowd(1.98) > 1.5 * crowd(0), `a memory collects beads at the walls: ${crowd(1.98) / crowd(0)}`);
    const free = engineOf(after('memory', 'A heavy bead, free', { 'system.beads': 20000 }));
    runUntil(free, 0.1);
    const early = free.status();
    runUntil(free, 0.2);
    near(free.status().away / early.away, (free.status().time / early.time) ** 2, 0.5, 'a heavy bead flies at first');
  },

  help() {
    const answers = [0.6, 1, 1.8, 3, 7].map((D) => {
      const e = engineOf(after('help', '', { 'noise.strength': D, 'system.beads': 10 })), rows = [];
      while (e.status().time < 30) { e.run(5);  rows.push(e.status()); }
      return amplitude(rows, (r) => r.cells_mean, 10);
    });
    console.log(`        answer to the push: ${answers.map((a) => a.toFixed(3)).join(' ')}`);
    ok(answers[2] === Math.max(...answers) && answers[2] > 2 * answers[0] && answers[2] > 2 * answers[4], 'noise helps, but not too much of it');
  },

  place() {
    for (const [label, power] of [['Where it begins: Itô', 1], ['In the middle: Stratonovich', 0.5], ['Where it ends', 0]]) {
      const e = engineOf(after('place', label)), D = (x) => 1 + 0.7 * x;
      runUntil(e, 5);
      const p = densityOf(e);
      near(p(-0.8) / p(0.8), (D(0.8) / D(-0.8)) ** power, 0.03, label);
      const x = e.positions(), beads = x.filter((a) => a < 0).length / x.length, law = x.length && e.density().slice(1, 201).reduce((a, b) => a + b, 0);
      near(beads, law, 0.025, 'beads at the left');
    }
  },

  drag() {
    const { runs: [run] } = work(after('drag', 'In a time of 2')), w = Array.from(run.work), part = w.filter((x) => x < 0).length / w.length;
    near(mean(w), dragWork(1, 3, 2), 4 * error(w), 'mean work');
    ok(part > 0.03 && part < 0.2, `for a few it is negative: ${part}`);
    const best = Array.from(work(after('drag', 'With least work')).runs[0].work);
    near(mean(best), leastWork(1, 3, 2), 4 * error(best), 'the least work');
    ok(mean(best) < mean(w) - 0.1, 'is less');
    ok(dragWork(1, 3, 10) < 1, 'less than 1 kT is possible');
    const { runs: [there, back] } = work(after('drag', 'There and back, and stiffer')), F = Math.log(4) / 2, exp = (r) => Array.from(r.work, (x) => Math.exp(-x));
    near(F, 0.69, 0.005, 'the free energy');
    near(mean(exp(there)), Math.exp(-F), 4 * error(exp(there)) + 0.01, 'Jarzynski, there');
    near(mean(exp(back)), Math.exp(F), 5 * error(exp(back)) + 0.05, 'and back');
    // Both curves cross at the free energy
    const near0 = (r, sign) => Array.from(r.work).filter((x) => Math.abs(sign * x - F) < 0.25).length / r.work.length;
    near(near0(there, 1) / near0(back, -1), 1, 0.15, 'Crooks: both curves cross there');
  },

  bit() {
    const cost = (label, more) => { const { runs, engine } = work(after('bit', label, more)), e = engine.density(), d = engine.edges();  let left = 0;  for (let i = 0; d[i + 1] <= 0; i++) left += e[i + 1];  return [mean(Array.from(runs[0].work)), left, error(Array.from(runs[0].work))]; };
    const fast = cost('In a hurry: 5'), usual = cost('20'), slow = cost('Slowly: 80', { 'system.beads': 1500 }), weak = cost('A weak push');
    console.log(`        work: ${[fast, usual, slow, weak].map(([w, left, e]) => `${w.toFixed(3)} ± ${e.toFixed(3)} (${(100 * left).toFixed(1)}% at the left)`).join(', ')}`);
    ok(fast[0] > usual[0] && usual[0] > slow[0] && slow[0] > Math.LN2 - 3 * slow[2], 'patience brings it closer to ln 2');
    ok(usual[1] < 0.03 && slow[1] < 0.03, 'the bit is erased');
    ok(weak[0] < Math.LN2 && weak[1] > 0.2, 'a weak push is cheaper but does not erase it');
  },

  turn() {
    for (const [label, wanted] of [['Hot along x', -0.6 * 0.9], ['Hot along y', 0.6 * 0.9], ['The same temperature', 0], ['A straight valley', 0]]) {
      const e = engineOf(after('turn', label));
      runUntil(e, 12);
      near(e.status().cells_turning, wanted, 0.02, label);
    }
  },

  waves() {                                                  // a tilted periodic landscape, far outside of the picture as well
    const scene = after('free', 'Waves on a slope', { 'system.beads': 200 }), e = engineOf(scene), { height: E, tilt: f } = scene.landscape, U = (x) => (E * (1 - Math.cos(2 * Math.PI * x))) / 2 - f * x;
    let sum = 0;
    for (let i = 0; i < 500; i++) for (let j = 0; j < 400; j++) sum += Math.exp(U((i + 0.5) / 500) - U((i + 0.5) / 500 - (j + 0.5) / 400)) / 2e5;
    runUntil(e, 40);
    const a = e.status();
    runUntil(e, 80);
    const b = e.status();
    ok(b.cells_mean > 20, 'the beads are far away');
    near((b.cells_mean - a.cells_mean) / (b.time - a.time), (1 - Math.exp(-f)) / sum, 3e-4, 'they drift at a steady speed');
  },
});
