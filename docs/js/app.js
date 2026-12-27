// The state of the page and everything that can be done to it.
//
// The scene holds all settings, and the worker holds the beads. A change of a setting goes through change(), which updates
// the scene and tells whoever needs to know. Parts of the page listen with on().

import { EXAMPLES } from '../examples/index.js';
import { tableOf } from './build.js';
import { EngineClient } from './engine-client.js';
import { energyOf, profileOf } from './landscape.js';
import { FORMAT, VERSION, clone, defaultScene, hasTarget, isStaged, readScene, restarts, signature, useSpace } from './scene.js';
import { makeTools } from './tools/index.js';
import { $, clock, download, format, h } from './ui/dom.js';
import { History, Results, amplitude } from './ui/graphs.js';
import { icon } from './ui/icons.js';
import { Viewer } from './view/viewer.js';

const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

export class App {
  constructor() {
    this.listeners = new Map();
    this.scene = defaultScene();
    this.frame = null;
    this.running = false;
    this.history = new History();
    this.results = new Results();
    this.shares = {};                       // share that has arrived, from the last run in each dimension: { 1: [[time, share], ...] }
    this.curves = new Map();
    this.#forget();
    this.live = new Set();                  // functions that refresh numbers in the panels
    this.shownGraphs = new Set();
    this.useTools();
    this.viewer = new Viewer($('stage'), this);
    this.engine = new EngineClient({
      onFrame: (frame) => this.#receive(frame),
      onCrash: (message) => this.notice(message, true),
    });
    this.on('drawn', () => {
      this.engine.drawn();
      this.#refresh();
    });
  }

  on(event, listener) {
    if (!this.listeners.has(event)) this.listeners.set(event, []);
    this.listeners.get(event).push(listener);
  }

  /** Whether the last frame belongs to the space in the scene. While another one is loaded, the old beads are still there. */
  get current() { return !!this.frame && this.frame.space === this.scene.system.space; }

  emit(event, detail) {
    for (const listener of this.listeners.get(event) ?? []) listener(detail);
  }

  // ----------------------------------------------------------------- frames

  #forget() {
    this.history.clear();
    this.arrivals = { times: [], sides: { left: 0, right: 0 } };
    this.runs = [];
    this.periods = 0;
    this.pace = null;
  }

  #receive(frame) {
    const first = frame.system !== this.frame?.system, { status: s, arrivals } = frame, { scene } = this;
    if (first) {
      this.#keepShare();
      this.#forget();
      this.edges = frame.edges;
      this.theory = frame.theory;
    }
    this.frame = frame;
    for (let i = 0; i < arrivals.length; i += 2) {
      this.arrivals.times.push(arrivals[i]);
      this.arrivals.sides[arrivals[i + 1] ? 'right' : 'left']++;
    }
    this.history.add({ ...s, gone: s.left + s.right, arrived: this.arrivals.times.length, wentRight: this.arrivals.sides.right });
    for (const run of frame.runs ?? []) this.#keepRun(run);
    if (scene.drive.kind === 'wave' && !first) this.#keepWave(s.time);
    this.#measurePace(s.time);
    this.viewer.show(frame, first);
    if (first) this.emit('system');
    if (frame.stopped) {
      this.setRunning(false);
      this.notice(frame.stopped, true);
    }
    if (frame.finished) this.#finish();
    this.emit('frame', frame);
  }

  /** Keep how many have arrived, to compare one, two and three dimensions. */
  #keepShare() {
    const { rows } = this.history, d = this.frame?.positions && this.shareOf;
    if (d && rows.length > 10) this.shares[d] = rows.filter((_, i) => i % Math.ceil(rows.length / 200) === 0).map((r) => [r.time, r.gone]);
    this.shareOf = this.scene.system.space === 'space' ? this.scene.target.dimensions : 0;
  }

  /** Work of one run of a protocol, with the free energy from Jarzynski's equation */
  #keepRun({ back, work, time }) {
    const D = this.scene.noise.strength, least = work.reduce((a, b) => Math.min(a, b), Infinity), sum = mean(Array.from(work, (w) => Math.exp((least - w) / D)));
    const run = { back, work, time, mean: mean(Array.from(work)), free: least - D * Math.log(sum) };
    if (back) run.free = -run.free;
    this.runs.push(run);
    if (this.runs.length > 20) this.runs.shift();
    if (!back) this.results.add('work', this.scene, { mean: run.mean, free: run.free });
  }

  /** How well the beads follow a wave, measured over each period but the first */
  #keepWave(time) {
    const { period } = this.scene.drive, n = Math.floor(time / period);
    if (n <= this.periods) return;
    this.periods = n;
    if (n < 2) return;
    const { rows } = this.history, law = amplitude(rows, (r) => r.cells_mean, period), beads = amplitude(rows, (r) => r.mean, period);
    if (!Number.isFinite(law)) return;
    const old = this.results.like('wave', this.scene).at(-1);
    if (old) old.value = { law, beads };                      // the latest period is the best one
    else this.results.add('wave', this.scene, { law, beads });
  }

  #finish() {
    this.setRunning(false);
    const { scene, arrivals: { times, sides }, theory } = this, n = times.length;
    if (hasTarget(scene)) {
      const m = mean(times), error = Math.sqrt(mean(times.map((t) => (t - m) ** 2)) / n);
      if (scene.system.space === 'line') this.results.add('arrival', scene, { time: m, error, right: sides.right / n });
      const exact = theory?.time > 0 ? ` The exact mean is ${format(theory.time)}.` : '';
      this.notice(`All ${n} beads have arrived. Their mean time is ${format(m)} ± ${format(error, 1)}.${exact}`);
    } else if (this.runs.length) {
      const run = this.runs.findLast((r) => !r.back);
      this.notice(`The run is over. The mean work on a bead was ${format(run.mean)}.`);
    }
  }

  /** Time in the model for each second */
  #measurePace(time) {
    const now = performance.now(), from = this.pace;
    if (!from || time < from.time || !this.running) this.pace = { time, now, value: NaN };
    else if (now - from.now > 500) this.pace = { time, now, value: (1000 * (time - from.time)) / (now - from.now) };
  }

  /** Numbers and graphs are for reading, so a few times per second is enough. */
  #refresh(now = performance.now()) {
    if (this.running && now - (this.refreshed ?? 0) < 160) return;
    this.refreshed = now;
    for (const refresh of this.live) if (!refresh()) this.live.delete(refresh);
    for (const graph of this.shownGraphs) {
      if (graph.element.isConnected) {
        graph.used = true;
        graph.refresh();
      } else if (graph.used) this.shownGraphs.delete(graph);
    }
    this.emit('refresh');
  }

  /** Exact mean times and sides for other values of one setting: [[time, right], ...], or null until the worker has answered */
  curve(path, values) {
    const key = `${path}|${values[0]}|${values.at(-1)}|${signature(this.scene, path)}`;
    if (!this.curves.has(key)) {
      if (this.curves.size > 60) this.curves.clear();
      this.curves.set(key, null);
      this.engine.send('curve', { scene: clone(this.scene), path, values }).then((list) => {
        this.curves.set(key, list);
        this.#refresh(Infinity);
        this.refreshed = 0;
      }, () => {});
    }
    return this.curves.get(key);
  }

  forgetResults() {
    this.results.list = [];
    this.shares = {};
    this.#refresh(Infinity);
    this.refreshed = 0;
  }

  // ---------------------------------------------------------------- running

  setRunning(running) {
    this.running = running;
    this.pace = null;
    this.emit('running');
  }

  /** Whether there is nothing left to wait for */
  get over() { return this.current && ((hasTarget(this.scene) && this.frame.status.alive === 0) || (isStaged(this.scene) && this.frame.status.stage === 4)); }

  async run() {
    if (this.running) return;
    if (this.over && !(await this.build(this.scene.system.seed + 1))) return;           // the same again, with other random numbers
    this.notice(null);
    this.setRunning(true);
    await this.engine.send('run');
  }

  async pause() {
    if (!this.running) return;
    this.setRunning(false);
    await this.engine.send('pause');
  }

  toggle() { return this.running ? this.pause() : this.run(); }

  async step() {
    this.setRunning(false);
    await this.try(() => this.engine.send('step', { ticks: 1 }));
  }

  /** Do something that can be refused, and show the reason if it is. Returns true on success. */
  async try(action) {
    try {
      this.notice(null);
      await action();
      return true;
    } catch (error) {
      this.notice(error.message, true);
      return false;
    }
  }

  // --------------------------------------------------------------- settings

  /** Change one setting. The panel is drawn again if other controls depend on it. */
  change(group, key, value) {
    if (this.scene[group][key] === value) return;
    if (key === 'space') return this.changeSpace(value);
    if (group === 'drive' && key === 'kind') return this.changeDrive(value);
    const before = this.scene[group][key];
    this.scene[group][key] = value;
    if (group === 'system' && key === 'high' && this.scene.system.space === 'plane') this.scene.system.low = -value;
    if (group === 'noise' && key === 'kind' && value !== 'white') this.scene.noise.where = 'same';
    if (!this.#readable()) {
      this.scene[group][key] = before;
      this.sidebar.renderPanel();
      return;
    }
    if (group === 'view') {
      if (key === 'background') this.viewer.readTheme();
      this.show();
      this.viewer.invalidate();
      if (key === 'graph') this.emit('graph');
    } else if (group === 'method' && key === 'speed') this.show();
    else if (restarts(this.scene, group, key)) this.reset();
    else if (group !== 'hand') {
      this.viewer.sceneChanged();
      this.#sendSettings();
    }
    if (typeof value !== 'number') this.sidebar.renderPanel();
  }

  /** A typed landscape can be wrong. Then the reason is shown, and the old one stays. */
  #readable() {
    try {
      if (this.scene.system.space === 'line') tableOf(this.scene);
      else if (!Number.isFinite(energyOf(this.scene)(0.1, 0.1))) throw new Error('The landscape is not a number everywhere.');
      return true;
    } catch (error) {
      this.notice(error.message, true);
      return false;
    }
  }

  async changeSpace(space) {
    useSpace(this.scene, space);
    await this.#another();
  }

  /** Each kind of drive needs a landscape and a start of its own. */
  async changeDrive(kind) {
    const { scene } = this, usual = defaultScene();
    scene.drive.kind = kind;
    scene.noise = { ...scene.noise, kind: 'white', where: 'same' };
    scene.target.where = 'none';
    scene.bumps = [];
    Object.assign(scene.system, { ends: 'walls', start: kind === 'none' || kind === 'hand' ? 'point' : 'equilibrium', place: 0, width: 0 });
    if (kind === 'trap' || kind === 'hand') {
      Object.assign(scene.landscape, { shape: 'flat', tilt: 0 });
      Object.assign(scene.system, { low: -4, high: 7, start: 'equilibrium' });
    } else if (scene.landscape.shape === 'flat' || kind === 'bit') {
      Object.assign(scene.landscape, { shape: 'double', height: usual.landscape.height });
      Object.assign(scene.system, { low: usual.system.low, high: usual.system.high });
    }
    scene.view.graph = { trap: 'work', bit: 'work', wave: 'mean', hand: 'none', none: 'none' }[kind];
    await this.#another();
  }

  async #another() {
    this.scene.id = 'free';
    this.emit('scene');
    await this.build();
    this.sidebar.renderPanel();
  }

  /** Several settings at once, and a new start. A run goes on. */
  async put(set) {
    const before = clone(this.scene), { running } = this;
    for (const [path, value] of Object.entries(set)) {
      const [group, key] = path.split('.');
      this.scene[group][key] = value;
    }
    this.good ??= before;
    if ((await this.build()) && running) await this.run();
    this.emit('tools');
    this.sidebar.renderPanel();
  }

  /** Sliders can fire faster than the worker answers, so only the latest settings are sent. */
  async #sendSettings() {
    this.unsent = true;
    if (this.sending) return;
    this.sending = true;
    while (this.unsent) {
      this.unsent = false;
      await this.try(() => this.engine.send('settings', { scene: clone(this.scene) }));
    }
    this.sending = false;
  }

  /** Tell the worker what the picture needs, and how fast to go. */
  async show() { await this.try(() => this.engine.send('show', clone({ view: this.scene.view, method: this.scene.method }))); }

  // ------------------------------------------------------------------ beads

  /** Make the beads described by the scene. If that is refused, the old settings come back. seed: other random numbers, just this time */
  async build(seed = this.scene.system.seed) {
    this.setRunning(false);
    const scene = clone(this.scene);
    scene.system.seed = seed;
    try {
      await this.engine.send('create', { scene });
      if (seed !== this.scene.system.seed) this.scene.system.seed = seed;
      this.good = clone(this.scene);
      this.notice(null);
      this.#warn();
      return true;
    } catch (error) {
      if (this.good) this.scene = { ...clone(this.good), view: this.scene.view };
      this.viewer.sceneChanged();
      this.notice(error.message, true);
      this.sidebar.renderPanel();
      return false;
    }
  }

  /** The time step has to be short where the landscape is steep. */
  #warn() {
    const { stiffness } = this.frame?.status ?? {};
    if (stiffness > 0.6) this.notice(`This landscape is too steep for the time step. ${format((0.25 / stiffness) * this.scene.method.step, 1)} would be better. You find it on the Noise tab.`, true);
  }

  /** Start again in the same way, running if it was running. */
  async reset() {
    const { running } = this;
    if (!(await this.build())) return;
    if (running) await this.run();
  }

  async openExample(id) {
    const example = EXAMPLES.find((e) => e.id === id) ?? EXAMPLES[0];
    await this.loadScene({ format: FORMAT, version: VERSION, ...example.scene, id: example.id, label: example.label });
    const url = new URL(location.href);
    if (example.id === EXAMPLES[0].id) url.searchParams.delete('example');
    else url.searchParams.set('example', example.id);
    history.replaceState(null, '', url);
  }

  async loadScene(source) {
    this.scene = readScene(source);
    this.good = null;
    this.viewer.following = true;
    this.viewer.readTheme();
    this.emit('scene');
    await this.build();
    this.sidebar.renderPanel();
  }

  /** One of the buttons in the guide. set changes settings, fresh starts again, and run does anything else. */
  async attempt({ set = {}, fresh = true, run, start = true }) {
    await this.try(async () => {
      const scene = clone(this.scene), { space } = scene.system;
      if (set['system.space'] && set['system.space'] !== space) useSpace(scene, set['system.space']);
      for (const [path, value] of Object.entries(set)) {
        const [group, key] = path.split('.');
        if (key) scene[group][key] = value;
        else scene[group] = clone(value);
      }
      const other = scene.drive.kind !== this.scene.drive.kind || scene.system.space !== space, size = `${scene.system.low}|${scene.system.high}` !== `${this.scene.system.low}|${this.scene.system.high}`;
      this.scene = readScene(scene);
      if (other) this.emit('scene');
      else {
        this.emit('graph');
        this.emit('tools');
      }
      if (size) this.viewer.following = true;
      if (fresh) {
        if (!(await this.build())) return;
      } else {
        this.viewer.sceneChanged();
        await this.#sendSettings();
      }
      await run?.(this);
      if (start) await this.run();
    });
    this.sidebar.renderPanel();
  }

  // --------------------------------------------------------- the landscape by hand

  /** The hill or valley that is being made is the last one in the list. part: the hand still holds it. */
  shapeBump(bump, part) {
    if (this.shaping) this.scene.bumps.pop();
    this.scene.bumps.push(bump);
    this.shaping = part;
    this.viewer.picture.frozen = part;
    this.viewer.sceneChanged();
    if (!restarts(this.scene, 'landscape', 'height')) this.#sendSettings();
    else if (!part) this.reset();
    if (!part) this.sidebar.renderPanel();
  }

  dropBump() {
    if (!this.scene.bumps.length) return;
    this.scene.bumps.pop();
    this.shaping = this.viewer.picture.frozen = false;
    this.#landscapeChanged();
  }

  clearBumps() {
    this.scene.bumps = [];
    this.#landscapeChanged();
  }

  #landscapeChanged() {
    this.viewer.sceneChanged();
    if (restarts(this.scene, 'landscape', 'height')) this.reset();
    else this.#sendSettings();
    this.sidebar.renderPanel();
  }

  hold(place) {
    const { low, high } = this.scene.system;
    this.engine.send('hand', { place: Math.min(high, Math.max(low, place)) });
    if (!this.running) this.run();
  }

  // ------------------------------------------------------------------ tools

  useTools() {
    const { id } = this.tool ?? {};
    this.tool?.cancel?.();
    this.tools = makeTools(this);
    this.tool = this.tools.find((t) => t?.id === id) ?? this.tools[0];
  }

  useTool(tool) {
    this.tool.cancel?.();
    this.tool = tool;
    this.viewer.invalidate();
    this.emit('tool');
    this.showCaption();
  }

  paint(ink, viewer) {
    if (!this.tool.paint) return;
    ink.save();
    this.tool.paint(ink, viewer);
    ink.restore();
  }

  // --------------------------------------------------------------- messages

  /** A message over the picture; null takes it away. */
  notice(text, problem = false) {
    const box = $('notice');
    box.hidden = !text;
    box.classList.toggle('is-problem', problem);
    if (text) box.replaceChildren(h('span', {}, text), h('button', { type: 'button', class: 'notice__close', 'aria-label': 'Close message', onclick: () => this.notice(null) }, '×'));
  }

  showCaption() {
    const box = $('caption');
    box.hidden = !this.tool.help;
    if (this.tool.help) box.replaceChildren(h('strong', {}, this.tool.label), h('span', {}, this.tool.help));
  }

  // ----------------------------------------------------------------- export

  fileName(what, extension) { return `webstochastic-${this.scene.id === 'free' ? this.scene.system.space : this.scene.id}-${what}.${extension}`; }

  /** factor: how many times more pixels than on screen */
  savePicture(factor = 1) {
    const { picture, ratio } = this.viewer.compose(factor), ink = picture.getContext('2d'), { theme } = this.viewer, line = this.describe();
    ink.scale(ratio, ratio);
    ink.font = `11px ${theme.font}`;
    ink.textAlign = 'right';
    ink.textBaseline = 'bottom';
    ink.fillStyle = theme.ink(0.75);
    ink.fillText(line, picture.width / ratio - 12, picture.height / ratio - 5);
    picture.toBlob((blob) => download(this.fileName('picture', 'png'), blob), 'image/png');
  }

  #saveTable(what, names, rows) { download(this.fileName(what, 'csv'), `${[names, ...rows].map((row) => row.join(',')).join('\n')}\n`, 'text/csv'); }

  saveHistory() {
    const { rows } = this.history;
    if (!rows.length) return;
    const names = Object.keys(rows[0]);
    this.#saveTable('series', names, rows.map((row) => names.map((name) => row[name])));
  }

  saveArrivals() { this.#saveTable('arrivals', ['time'], Array.from(this.arrivals.times).sort((a, b) => a - b).map((t) => [t])); }

  /** Work on each bead in the last run of a protocol, there and back */
  saveWork() {
    const there = this.runs.findLast((r) => !r.back), back = this.runs.findLast((r) => r.back);
    if (there) this.#saveTable('work', back ? ['there', 'back'] : ['there'], Array.from(there.work, (w, i) => (back ? [w, back.work[i]] : [w])));
  }

  /** What is in each cell of the Fokker-Planck equation, per length or area */
  saveDensity() {
    const { frame: { density }, edges, scene: { system: { space, high } } } = this;
    if (space === 'plane') {
      const n = Math.sqrt(density.length), size = (2 * high) / n, at = (i) => -high + (i + 0.5) * size;
      this.#saveTable('density', ['x', 'y', 'density'], Array.from(density, (p, k) => [at(k % n), at(Math.floor(k / n)), p / (size * size)]));
    } else this.#saveTable('density', ['from', 'to', 'density'], Array.from({ length: edges.length - 1 }, (_, i) => [edges[i], edges[i + 1], density[i + 1] / (edges[i + 1] - edges[i])]));
  }

  savePositions() {
    const { positions } = this.frame, d = { line: 1, plane: 2, space: 3 }[this.scene.system.space];
    this.#saveTable('beads', ['x', 'y', 'z'].slice(0, d), Array.from({ length: positions.length / d }, (_, i) => [...positions.subarray(d * i, d * i + d)]));
  }

  /** All settings, and the landscape as a table for programs that do not know our formulas */
  file() {
    const scene = { ...clone(this.scene), id: 'free' };
    if (scene.system.space === 'line') {
      const { from, to, values } = tableOf(scene);
      const profile = profileOf(scene);
      scene.table = { from, to, energy: values.map((u) => Number(u.toPrecision(10))), ...(profile ? { profile: tableOf(scene, profile).values.map((d) => Number(d.toPrecision(10))) } : {}) };
    }
    return scene;
  }

  /** The main settings in one line, for a picture */
  describe() {
    const { scene: { noise, target: t, system: s }, frame: { status } } = this;
    return ['Noise Explorer', `D = ${format(noise.strength)}`, ...(noise.kind === 'white' ? [] : [`memory ${format(noise.memory)}`]), ...(s.space === 'space' ? [`${t.dimensions}D`] : []), `t = ${clock(status.time)}`].join(' · ');
  }

  setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('noiseExplorer.theme', theme); } catch { /* storage can be switched off */ }
    $('themeToggleBtn').innerHTML = icon(theme === 'dark' ? 'theme-light' : 'theme-dark', 18);
    this.viewer.readTheme();
    this.#refresh();
  }
}
