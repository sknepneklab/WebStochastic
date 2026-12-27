// The tabs of the side panel.

import { EXAMPLES } from '../../examples/index.js';
import { LANDSCAPES } from '../landscape.js';
import { REFERENCES } from '../references.js';
import { SHAPES, hasTarget, isStaged, restarts } from '../scene.js';
import { controls, live, metrics } from './controls.js';
import { download, format, h } from './dom.js';
import { fillGraph, graphKey, graphsFor } from './graphs.js';

const button = (label, onclick, properties = {}) => h('button', { type: 'button', class: 'button', onclick, ...properties }, label);
const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);

export function panels(app) {
  const { slider: bare, select, checkbox, choice, section } = controls(app);
  /** A slider that starts the run again does so only when it is released. */
  const slider = (group, key, label, options) => bare(group, key, label, { onRelease: restarts(app.scene, group, key), ...options });
  const help = (html) => h('p', { class: 'help-text', html });
  const equation = (html) => h('p', { class: 'equation', html });
  const rows = (...children) => h('div', { class: `action-row${children.length === 1 ? ' action-row--single' : ''}` }, ...children);
  const status = (compute) => h('div', { class: 'model-status' }, live(app, () => (app.current ? compute(app.frame.status) : '')));
  const space = () => app.scene.system.space;
  const put = (set) => app.put(set);

  // ------------------------------------------------------------- Landscape
  function landscape(panel) {
    const { system: s, landscape: l, drive: d, bumps } = app.scene, line = s.space === 'line', wide = Math.max(1, s.high - s.low);
    const spec = LANDSCAPES[s.space]?.[l.shape], uses = (key) => spec?.uses.includes(key);
    const formula = h('textarea', { rows: '2', class: 'formula', 'aria-label': 'Formula for the energy', spellcheck: 'false', onchange: () => app.change('landscape', 'formula', formula.value) });
    formula.value = l.formula;
    panel.append(...[
      section('Where the beads are',
        select('system', 'space', 'They move', [['line', 'On a line'], ['plane', 'In a plane'], ['space', 'Freely, and look for a target in 1, 2 or 3 dimensions']])),
      s.space !== 'space' && section('Landscape',
        d.kind === 'bit' ? help('The landscape belongs to the bit. You find its settings on the Drive tab.')
          : [select('landscape', 'shape', 'Shape', SHAPES[s.space].map((key) => [key, LANDSCAPES[s.space][key].label])),
            l.shape === 'formula' ? [formula, help(`Write the energy with ${line ? '<i>x</i>' : '<i>x</i> and <i>y</i>'}, the numbers <i>E</i>, <i>k</i>, <i>f</i>${line ? '' : ', <i>c</i>'} from the sliders, and functions such as cos, exp or tanh. Press Tab when you are done.`)] : equation(spec.html),
            uses('height') && slider('landscape', 'height', 'Height <i>E</i>', { min: 0, max: 12, step: 0.1 }),
            uses('stiffness') && slider('landscape', 'stiffness', 'Stiffness <i>k</i>', { min: 0, max: 10, step: 0.1 }),
            uses('twist') && slider('landscape', 'twist', 'Slant <i>c</i>', { min: -0.9, max: 0.9, step: 0.05, hint: 'With it the valley lies askew. It has to be smaller than <i>k</i>.' }),
            uses('tilt') && slider('landscape', 'tilt', 'Steady push <i>f</i>', { min: -6, max: 6, step: 0.1 })],
        help('Beads are pushed downhill. Energies are in the same unit as the noise <i>D</i>, so with <i>D</i> = 1 they are in <i>kT</i>.')),
      line && !isStaged(app.scene) && d.kind !== 'hand' && section('With the mouse',
        help('Take the tool <b>Reshape</b> at the right of the picture and drag the landscape up or down.'),
        slider('hand', 'width', 'Width of a hill or valley', { min: 0.05, max: Math.max(0.5, wide / 8), step: 0.01 }),
        rows(button('Undo', () => app.dropBump(), { disabled: !bumps.length, title: 'Take back the last one (U)' }), button('Remove all', () => app.clearBumps(), { disabled: !bumps.length }))),
      s.space !== 'space' && section('Size of the picture',
        ...(line ? [slider('system', 'low', 'Left side', { min: -10, max: 0, step: 0.1 }), slider('system', 'high', 'Right side', { min: 0, max: 10, step: 0.1 })] : [slider('system', 'high', 'Half of the width of the box', { min: 0.5, max: 8, step: 0.1 })]),
        line && !isStaged(app.scene) && choice('system', 'ends', 'At both sides', [['walls', 'Walls'], ['open', 'Nothing']]),
        line && s.ends === 'open' && help('Beads can leave the picture and come back. They are still counted.')),
      section('In the beginning',
        s.space === 'space' ? slider('target', 'distance', 'Distance from the centre of the target', { min: 1.1, max: 10, step: 0.1 })
          : [select('system', 'start', 'Beads start', [['point', 'At one place'], ...(line ? [['equilibrium', 'In equilibrium']] : []), ['even', 'Evenly spread']]),
            s.start === 'point' && slider('system', 'place', `Place${line ? '' : ' <i>x</i>'}`, { min: s.low, max: s.high, step: 0.05 }),
            s.start === 'point' && !line && slider('system', 'placeY', 'Place <i>y</i>', { min: s.low, max: s.high, step: 0.05 }),
            s.start === 'point' && slider('system', 'width', 'Width of the group', { min: 0, max: Math.max(0.5, wide / 10), step: 0.01, hint: line && app.scene.noise.kind !== 'white' ? 'With this kind of noise, it is never smaller than 0.15 √(<i>Dτ</i>).' : undefined })],
        slider('system', 'beads', 'Number of beads', { min: 1, max: 20000, log: true, hint: 'They do not know of each other. Many beads at once are the same as one bead many times.' }),
        slider('system', 'seed', 'Number that starts the random numbers', { min: 1, max: 100, step: 1 }),
        rows(button('Another one', () => app.change('system', 'seed', 1 + Math.floor(1e5 * Math.random()))))),
    ].filter(Boolean));
  }

  // ----------------------------------------------------------------- Noise
  const EQUATIONS = {
    white: ['d<i>x</i> = −<i>U</i>′(<i>x</i>) d<i>t</i> + √(2<i>D</i>) d<i>W</i>', 'White noise pushes in a new direction at every moment. It remembers nothing. For a small bead in water at rest, <i>D</i> is the temperature.'],
    coloured: ['d<i>x</i> = [−<i>U</i>′(<i>x</i>) + <i>η</i>] d<i>t</i><br>d<i>η</i> = −<i>η</i> d<i>t</i>/<i>τ</i> + √(2<i>D</i>)/<i>τ</i> d<i>W</i>', 'Coloured noise keeps its direction for a time of about <i>τ</i>. Seen over long times, a free bead spreads as fast as with white noise.'],
    telegraph: ['d<i>x</i> = [−<i>U</i>′(<i>x</i>) ± √(<i>D</i>/<i>τ</i>)] d<i>t</i>', 'The push has only two values, right or left, and jumps between them at random. This is how some bacteria swim: they run, tumble, and run again.'],
    inertia: ['d<i>x</i> = <i>v</i> d<i>t</i><br><i>m</i> d<i>v</i> = [−<i>U</i>′(<i>x</i>) − <i>v</i>] d<i>t</i> + √(2<i>D</i>) d<i>W</i>', 'A heavy bead goes on for a while in the direction that it has. In equilibrium the places are the same as for a light one, but not how it gets there.'],
  };
  const RULES = { ito: 'Itô', stratonovich: 'Stratonovich', third: 'Towards more noise' };

  function noise(panel) {
    const { noise: n, method: m, drive: d, system: s } = app.scene, line = s.space === 'line', plane = s.space === 'plane', [text, about] = EQUATIONS[n.kind];
    panel.append(...[
      section('How beads move',
        line && d.kind === 'none' && select('noise', 'kind', 'Kind of noise', [['white', 'White noise'], ['coloured', 'Coloured noise: it has a memory'], ['telegraph', 'Only two values: run and tumble'], ['inertia', 'White noise, heavy bead']]),
        equation(line ? text : s.space === 'space' ? 'd<b><i>x</i></b> = √(2<i>D</i>) d<b><i>W</i></b>' : 'd<b><i>x</i></b> = −∇<i>U</i> d<i>t</i> + √(2<i>D</i>) d<b><i>W</i></b>'),
        help(about),
        slider('noise', 'strength', plane ? 'Noise along <i>x</i>, <i>D<sub>x</sub></i>' : 'Strength of the noise <i>D</i>', { min: 0.05, max: 10, log: true }),
        plane && slider('noise', 'other', 'Noise along <i>y</i>, <i>D<sub>y</sub></i>', { min: 0.05, max: 10, log: true, hint: 'With two different values, it is as if both directions had their own temperature.' }),
        n.kind !== 'white' && slider('noise', 'memory', n.kind === 'inertia' ? 'Mass <i>m</i>' : 'Memory <i>τ</i>', { min: 0.02, max: 5, log: true, hint: n.kind === 'inertia' ? 'The friction is 1, so this is also the time after which the bead forgets its speed.' : undefined })),
      line && n.kind === 'white' && d.kind === 'none' && section('Noise that depends on the place',
        select('noise', 'where', 'Strength of the noise', [['same', 'The same everywhere'], ['slope', 'Rises from left to right'], ['middle', 'Different in the middle']]),
        n.where !== 'same' && [
          slider('noise', 'contrast', 'Difference', { min: -0.8, max: 0.8, step: 0.05 }),
          choice('noise', 'rule', 'Rule', Object.entries(RULES).slice(0, 2)), choice('noise', 'rule', '', Object.entries(RULES).slice(2)),
          help('If the noise depends on the place, the equation alone does not say where a bead is when it gets its push: at the beginning of a step (Itô), half way (Stratonovich), or at its end. Each rule is another model.')]),
      section('Steps',
        slider('method', 'speed', 'How fast it runs', { min: 1, max: 1000, log: true, hint: 'A frame never takes much longer than 40 ms.' }),
        s.space === 'space' ? help('Free walkers need no small steps. In one and three dimensions, the chance to touch the target on the way is known exactly for steps of any length.') : [
          slider('method', 'step', 'Time for each step', { min: 0.0002, max: 0.02, log: true, hint: 'Shorter steps are more exact, and take longer.' }),
          line && n.kind === 'white' && select('method', 'scheme', 'Method', [['heun', 'Heun (usual)'], ['splitting', 'Splitting: drift, noise, drift'], ['leimkuhler', 'Leimkuhler and Matthews'], ['euler', 'Euler and Maruyama']]),
          line && n.kind === 'inertia' && help('Heavy beads move with the BAOAB splitting of Leimkuhler and Matthews.'),
          status((v) => (v.stiffness === undefined ? '' : `Where the landscape is steepest, step × curvature is ${format(v.stiffness)}. It should be well below 1.`))]),
    ].filter(Boolean));
  }

  // --------------------------------------------------------- First passage
  function arrival(panel) {
    const { target: t, system: s, drive: d } = app.scene, line = s.space === 'line', on = hasTarget(app.scene);
    panel.append(...[
      section('Target',
        line && d.kind !== 'none' && help('There are no targets while something drives the beads from outside. You can switch that off on the Drive tab.'),
        line && d.kind === 'none' && [
          select('target', 'where', 'Beads are gone when they reach', [['none', 'Nothing: there is no target'], ['right', 'A target at the right'], ['left', 'A target at the left'], ['both', 'One of two targets']]),
          (t.where === 'left' || t.where === 'both') && slider('target', 'left', 'Place of the left one', { min: s.low, max: s.high, step: 0.05 }),
          (t.where === 'right' || t.where === 'both') && slider('target', 'right', 'Place of the right one', { min: s.low, max: s.high, step: 0.05 })],
        s.space === 'plane' && [
          h('label', { class: 'checkbox' }, h('input', { type: 'checkbox', checked: on, onchange: () => put({ 'target.where': on ? 'none' : 'right' }) }), h('span', {}, 'A round target')),
          !on && help('Beads that touch it are gone. The page then measures when they arrive.'),
          on && [slider('target', 'x', 'Its place <i>x</i>', { min: s.low, max: s.high, step: 0.05 }), slider('target', 'y', 'Its place <i>y</i>', { min: s.low, max: s.high, step: 0.05 }), slider('target', 'radius', 'Its radius', { min: 0.1, max: 1.5, step: 0.05 })]],
        s.space === 'space' && [
          choice('target', 'dimensions', 'Dimensions', [[1, 'One'], [2, 'Two'], [3, 'Three']]),
          slider('target', 'radius', 'Radius of the target', { min: 0.1, max: 3, step: 0.05 })]),
      on && line && section('Starting again',
        slider('target', 'reset', 'Rate <i>r</i>', { min: 0, max: 20, step: 0.1, hint: 'Every bead goes back to its start now and then, on average <i>r</i> times per unit of time, and tries again.' })),
      on && h('section', { class: 'panel-section' }, h('h2', {}, 'So far'), metrics(app, [
        ['Arrived', () => `${app.arrivals.times.length} of ${s.beads}`],
        ['Their mean time', () => (app.arrivals.times.length ? app.arrivals.times.reduce((a, b) => a + b, 0) / app.arrivals.times.length : NaN)],
        ...(line ? [['Exact mean time, for all', () => (app.theory?.time > 0 ? app.theory.time : app.theory ? 'there is none' : '—')]] : []),
        ...(t.where === 'both' && line ? [['Went to the right', () => app.arrivals.sides.right / Math.max(1, app.arrivals.times.length)], ['Exact, for all', () => app.theory?.right ?? NaN]] : []),
      ]), help('As long as some beads are still on their way, the mean of those that have arrived is too short: the slow ones are missing.')),
      on && s.space !== 'space' && section('Between two steps',
        checkbox('method', 'between', 'Look for arrivals between two steps'),
        help('A bead can touch the target and be back before the step is over. The probability of this is known, so it can be taken into account. Without it, beads arrive too late.')),
      on && line && t.reset === 0 && s.ends === 'open' && app.scene.landscape.shape === 'flat' && app.scene.landscape.tilt === 0 && section('Long times', checkbox('method', 'grows', 'Steps grow with time'), help('Free beads need no small steps, so very long times can be reached.')),
    ].filter(Boolean));
  }

  // ----------------------------------------------------------------- Drive
  function drive(panel) {
    const { drive: d, system: s } = app.scene;
    if (space() !== 'line') return panel.append(section('Something from outside', help('Drives work for beads on a line. You can choose that on the Landscape tab.')));
    const again = () => [checkbox('drive', 'again', 'Again and again')], range = { min: s.low, max: s.high, step: 0.1 };
    panel.append(...[
      section('Something from outside',
        select('drive', 'kind', 'What it does', [['none', 'Nothing'], ['wave', 'Pushes to the right and to the left in turns'], ['trap', 'Moves a trap'], ['bit', 'Erases a bit'], ['hand', 'A trap that you move yourself']])),
      d.kind === 'wave' && section('Wave',
        equation('<i>U</i>(<i>x</i>, <i>t</i>) = <i>U</i>(<i>x</i>) − <i>A x</i> cos(2π<i>t</i>/<i>T</i>)'),
        slider('drive', 'strength', 'Strength <i>A</i>', { min: 0, max: 5, step: 0.05 }), slider('drive', 'period', 'Period <i>T</i>', { min: 0.5, max: 100, log: true })),
      d.kind === 'trap' && section('Trap',
        equation('<i>U</i>(<i>x</i>, <i>t</i>) = <i>k</i>(<i>t</i>) [<i>x</i> − <i>c</i>(<i>t</i>)]²/2'),
        slider('drive', 'from', 'Centre at the beginning', range), slider('drive', 'to', 'Centre at the end', range),
        slider('drive', 'soft', 'Stiffness at the beginning', { min: 0.2, max: 10, log: true }), slider('drive', 'stiff', 'Stiffness at the end', { min: 0.2, max: 10, log: true }),
        slider('drive', 'duration', 'Time that it takes', { min: 0.2, max: 50, log: true }), slider('drive', 'rest', 'Rest afterwards', { min: 0, max: 10, step: 0.1 }),
        choice('drive', 'best', 'How it moves', [[false, 'Even speed'], [true, 'With least work']]),
        d.best && help('The best way begins and ends with a jump. This holds for a trap whose stiffness stays the same.'),
        checkbox('drive', 'back', 'And back again'), ...again()),
      d.kind === 'bit' && section('Bit',
        help('The left valley is 0 and the right valley is 1. The barrier is taken away, everything is pushed to the right, the barrier comes back, and the push ends. Each part takes a quarter of the time.'),
        slider('drive', 'barrier', 'Height of the barrier', { min: 2, max: 15, step: 0.5 }), slider('drive', 'force', 'Strongest push', { min: 0, max: 15, step: 0.5 }),
        slider('drive', 'duration', 'Time that it takes', { min: 1, max: 200, log: true }), slider('drive', 'rest', 'Rest afterwards', { min: 0, max: 10, step: 0.1 }), ...again()),
      d.kind === 'hand' && section('Trap', slider('drive', 'soft', 'Stiffness <i>k</i>', { min: 0.2, max: 10, log: true }), help('Take the tool <b>Drag the trap</b> at the right of the picture.')),
      ['trap', 'bit', 'hand'].includes(d.kind) && h('section', { class: 'panel-section' }, h('h2', {}, 'Work and heat, on average'), metrics(app, [
        ['Work done on a bead <i>W</i>', () => app.frame?.status.work ?? NaN], ['Energy it has gained Δ<i>U</i>', () => app.frame?.status.gained ?? NaN], ['Heat it has given off, <i>W</i> − Δ<i>U</i>', () => (app.frame ? app.frame.status.work - app.frame.status.gained : NaN)],
        ...(d.kind === 'hand' ? [] : [['Free energy, from the work in the last run', () => app.runs.findLast((r) => !r.back)?.free ?? NaN]]),
      ]), help(`Work is done when the landscape changes while the bead stays where it is. ${d.kind === 'hand' ? '' : 'The free energy comes from Jarzynski’s equation, ⟨exp(−<i>W</i>/<i>D</i>)⟩ = exp(−Δ<i>F</i>/<i>D</i>). If the work differs a lot from bead to bead, a few rare beads decide, and the result scatters.'}`)),
    ].filter(Boolean));
  }

  // --------------------------------------------------------------- Display
  function display(panel) {
    const s = app.scene.system.space;
    panel.append(
      section('What to show',
        s === 'line' && checkbox('view', 'density', 'Bars: where the beads are'),
        s !== 'space' && checkbox('view', 'law', s === 'line' ? 'Fokker–Planck equation' : 'Colours: the Fokker–Planck equation'),
        s === 'line' && checkbox('view', 'balance', 'Equilibrium, where there is one'),
        checkbox('view', 'beads', 'Beads'),
        checkbox('view', 'paths', s === 'line' ? 'Paths of a few beads' : 'Paths of three beads'),
        s === 'plane' && checkbox('view', 'arrows', 'Arrows: where the density flows')),
      section('View', select('view', 'background', 'Background', [['paper', 'Paper'], ['white', 'White'], ['black', 'Black']])),
      section('Graph on the picture', select('view', 'graph', 'Show', [['none', 'None'], ...graphsFor(app.scene).map(([key, g]) => [key, g.label])])));
  }

  // -------------------------------------------------------------- Analysis
  function analysis(panel) {
    const s = app.scene.system, now = (read) => () => (app.current ? read(app.frame.status) : NaN), on = hasTarget(app.scene);
    const pair = (a, b) => now((v) => `${format(v[a])}, ${format(v[b])}`);
    if (s.space === 'line' && !on) panel.append(h('section', { class: 'panel-section' }, h('h2', {}, 'Now: beads, and equation'), metrics(app, [['Mean place', pair('mean', 'cells_mean')], ['Standard deviation', pair('spread', 'cells_spread')], ['Mean square distance from the start', now((v) => v.away)], ...(app.scene.noise.kind === 'inertia' ? [['Speed (rms)', now((v) => v.speed)]] : [])])));
    if (s.space === 'plane' && !on) panel.append(h('section', { class: 'panel-section' }, h('h2', {}, 'Now'), metrics(app, [['⟨<i>x</i>²⟩, ⟨<i>y</i>²⟩', pair('xx', 'yy')], ['⟨<i>x y</i>⟩', now((v) => v.xy)], ['Mean torque: beads, equation', pair('turning', 'cells_turning')]])));
    if (on) panel.append(h('section', { class: 'panel-section' }, h('h2', {}, 'Arrived'), metrics(app, [['Beads', () => app.arrivals.times.length / s.beads], ['Fokker–Planck equation', now((v) => v.left + v.right)]])));
    for (const [, spec] of graphsFor(app.scene)) {
      const graph = spec.make(), refresh = () => fillGraph(spec, graph, app);
      panel.append(h('section', { class: 'panel-section' }, h('h2', {}, spec.label), graph.element, ...[graphKey(spec, app.scene)].filter(Boolean)));
      app.shownGraphs.add({ element: graph.element, refresh });
      refresh();                                              // at once, because no new frame comes while the run is paused
    }
    panel.append(section('Finished runs', help('Each finished run leaves a point in graphs that compare runs. Green points are runs that did not look between two steps.'), rows(button('Forget all runs', () => app.forgetResults()))));
  }

  // ---------------------------------------------------------------- Export
  function exporting(panel) {
    const message = h('p', { class: 'help-text', role: 'status' });
    const attempt = async (action) => {
      message.textContent = '';
      try { await action(); } catch (error) { message.textContent = `Not done. ${error instanceof SyntaxError ? 'This file is not valid JSON.' : error.message}`; }
    };
    const input = h('input', {
      type: 'file', accept: 'application/json,.json', hidden: true,
      onchange: () => attempt(async () => {
        const file = input.files[0];
        input.value = '';
        if (file) await app.loadScene(JSON.parse(await file.text()));
      }),
    });
    const group = (title, about, ...children) => h('section', { class: 'panel-section' }, h('h2', {}, title), h('p', { class: 'panel-section__desc' }, about), rows(...children.filter(Boolean)));
    panel.append(
      group('Picture', 'What is on screen, as a PNG file. The large one has three times as many pixels in each direction, for print.', button('Save picture', () => app.savePicture()), button('Large picture', () => app.savePicture(3))),
      group('Tables', 'In CSV format, for the run as it is now.', button('Course of the run', () => app.saveHistory()), button('Places of the beads', () => app.savePositions()), button('Density', () => app.saveDensity()),
        hasTarget(app.scene) && button('Times of arrival', () => app.saveArrivals()), isStaged(app.scene) && button('Work', () => app.saveWork())),
      message, input,
      group('Settings', 'As a JSON file that this page can load again. The same settings give the same run, bead by bead. Nothing is stored on a server.',
        button('Save settings', () => attempt(() => download(app.fileName('scene', 'json'), JSON.stringify(app.file()), 'application/json'))), button('Load', () => input.click())),
      group('For Python', 'A short script that reads such a file and moves the beads with NumPy, on a line without a drive. It has its own random numbers and is written down once more from the equations, so it is also a place to start from for a model of your own.',
        button('Save the script', () => attempt(async () => download('beads.py', await (await fetch('./assets/beads.py')).text(), 'text/x-python')))));
  }

  // ----------------------------------------------------------------- Guide
  const rich = (tag, html, properties = {}) => h(tag, { ...properties, html });

  function guide(panel) {
    const example = EXAMPLES.find((e) => e.id === app.scene.id), s = space();
    if (example) {
      const { intro, sections, references = [] } = example.guide;
      panel.append(h('section', { class: 'panel-section guide' },
        h('h2', {}, example.label), rich('p', intro),
        ...sections.flatMap((part) => [
          h('h3', {}, part.title),
          ...(part.body ?? []).map((text) => rich('p', text)),
          part.tries && h('div', { class: 'tries' }, ...part.tries.map((t) => button(t.label, () => app.attempt(t)))),
          part.list && h('ul', {}, ...part.list.map((text) => rich('li', text))),
        ].filter(Boolean))));
      if (references.length) panel.append(sources('Further reading', references));
    }
    panel.append(h('section', { class: 'panel-section guide' },
      h('h2', {}, 'The picture'),
      ...(s === 'line' ? [
        rich('p', 'The bars at the top say how many beads are at each place. The line through them is not a fit: it comes from the <b>Fokker–Planck equation</b>, which knows nothing about single beads. In the middle, the beads sit on their landscape. Below it are the paths of twelve of them, three in colour. The present is at the top, and the past moves down.'),
      ] : s === 'plane' ? [rich('p', 'Dark blue is where many beads are, from the <b>Fokker–Planck equation</b>. The thin lines are heights of the landscape, one <i>kT</i> apart. Three beads show their paths.')]
        : [rich('p', 'All walkers start at the cross and look for the green target. Three of them show their paths. The picture zooms out as they get farther away.')]),
      h('h2', { style: 'margin-top: 18px' }, 'With the mouse'),
      h('ul', {}, ...[
        s === 'space' ? '<b>Drag</b> to turn the picture, <b>wheel</b> to zoom.' : '<b>Drag</b> to move the picture, <b>wheel</b> to zoom. With a tool in use, <b>Shift + drag</b> moves the picture.',
        ...(s === 'line' ? ['The tools at the right <b>reshape</b> the landscape, and put the <b>start</b> or the <b>target</b> somewhere else.'] : s === 'plane' ? ['The tools at the right put the <b>start</b> or the <b>target</b> somewhere else.'] : []),
      ].map((text) => rich('li', text))),
      rich('p', 'Keys: space runs or pauses, R starts again, 0 shows everything.')));
  }

  function sources(title, keys) {
    return h('section', { class: 'panel-section' }, h('h2', {}, title), h('ul', { class: 'sources' },
      ...keys.map((key) => { const [text, doi] = REFERENCES[key];  return h('li', {}, `${text}. `, link(`https://doi.org/${doi}`, `doi:${doi}`)); })));
  }

  // --------------------------------------------------------------- Credits
  function credits(panel) {
    panel.append(h('section', { class: 'panel-section guide' }, h('h2', {}, 'This page'),
      h('p', {}, h('b', {}, 'Rastko Sknepnek'), h('br'), 'University of Dundee'),
      h('p', {}, 'The page runs in your browser and sends nothing to a server. Its look is that of Field Explorer, Vertex Model Explorer, SAMoS Explorer and Shell Explorer.')),
    h('section', { class: 'panel-section guide' }, h('h2', {}, 'How it is calculated'),
      h('p', {}, 'Every run is calculated twice: once with many beads, and once with the Fokker–Planck equation. Both are written in C++ that is compiled to WebAssembly.'),
      h('p', {}, 'The usual method for the beads is that of Heun. It was chosen by comparing the exact errors of several methods, among them the splittings of Leimkuhler, Reich and Matthews. Arrivals between two steps are found with a Brownian bridge. The density is solved with finite volumes that keep the equilibrium exactly.'),
      h('p', {}, 'The files ', h('b', {}, 'notes/how-it-works.md'), ' and ', h('b', {}, 'notes/validation.md'), ' say how it is done, what was compared with exact results, and what was not.')),
    sources('Methods', ['leimkuhler2004', 'leimkuhler2013', 'gobet2000', 'scharfetter1969', 'risken1996', 'redner2001']));
  }

  return [
    { id: 'guide', label: 'Guide', icon: 'notes', render: guide },
    { id: 'landscape', label: 'Landscape', icon: 'landscape', render: landscape },
    { id: 'noise', label: 'Noise', icon: 'noise', render: noise },
    { id: 'arrival', label: 'First passage', icon: 'arrival', render: arrival },
    { id: 'drive', label: 'Drive', icon: 'drive', render: drive },
    { id: 'display', label: 'Display', icon: 'visualisation', render: display },
    { id: 'analysis', label: 'Analysis', icon: 'analysis', render: analysis },
    { id: 'export', label: 'Export', icon: 'export', render: exporting },
    { id: 'credits', label: 'Credits', icon: 'credits', render: credits },
  ];
}
