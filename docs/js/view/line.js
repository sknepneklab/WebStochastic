// The picture for beads on a line. Three bands have the same axis for the place: the density, the landscape with the beads
// on it, and the paths of a few beads, with the present at the top.

import { balance, energyOf, heights, profileOf } from '../landscape.js';
import { ends, hasTarget } from '../scene.js';
import { format } from '../ui/dom.js';
import { niceTicks, tickLabel } from '../ui/graph.js';

const LEFT = 60, RIGHT = 62, TOP = 46, BOTTOM = 38, GAP = 14;
const SAMPLES = 480;               // places at which the landscape is drawn
const BINS = 90;
const DRAWN = 5000;                // beads drawn at most
const ROWS = 420;                  // moments kept for the paths

export class LinePicture {
  constructor(viewer) {
    this.viewer = viewer;
    this.from = -1;
    this.to = 1;
  }

  get app() { return this.viewer.app; }

  begin() {
    this.rows = [];
    this.high = 0;
    this.sceneChanged();
  }

  /** The landscape is another one. The range of energies is that of the whole landscape, with all that a drive will add. */
  sceneChanged() {
    const { scene } = this.app, { drive: d, noise: { strength: D } } = scene;
    try { this.U = energyOf(scene); } catch { return; }                       // the message comes from the engine
    this.ends = ends(scene);
    this.profile = profileOf(scene);
    this.table = null;
    if (this.frozen) return;
    const trap = (c, k) => ({ a0: (k * c * c) / 2, a1: -k * c, a2: k / 2 });
    const pushes = d.kind === 'wave' ? [{ a1: d.strength }, { a1: -d.strength }] : d.kind === 'trap' ? [trap(d.from, d.soft), trap(d.to, d.stiff)] : d.kind === 'hand' ? [trap(d.from, d.soft)]
      : d.kind === 'bit' ? [{ a0: d.barrier, a2: -2 * d.barrier }, { a1: -d.force }] : [{}];
    const { low, high } = scene.system, all = pushes.map(({ a0 = 0, a1 = 0, a2 = 0 }) => heights((x) => this.U(x) + a0 + a1 * x + a2 * x * x, low, high));
    const least = Math.min(...all.map((h) => h.least)), pass = Math.max(...all.map((h) => h.pass)), most = Math.max(...all.map((h) => h.most));
    const top = Math.min(most, least + Math.max(6 * D, 1.7 * (pass - least)));
    this.energies = [least, Math.max(top, least + 0.5 * D)];
  }

  add({ paths }) {
    const wide = 1 + 12;
    const n = Math.min(12, this.app.scene.system.beads), row = 1 + n;
    for (let i = 0; i + row <= paths.length; i += row) {
      const values = new Float32Array(wide).fill(NaN);
      values.set(paths.subarray(i, i + row));
      this.rows.push(values);
    }
    if (this.rows.length <= ROWS) return;
    // Where steps grow with time, the whole time stays in view
    if (this.app.scene.method.grows) this.rows = this.rows.filter((_, i) => i % 2 === 0 || i === this.rows.length - 1);
    else this.rows = this.rows.slice(-ROWS);
  }

  // ------------------------------------------------------------------ view

  resize(width, height) {
    this.width = width;
    this.height = height;
    this.table = null;
  }

  fit() {
    const { low, high } = this.app.scene.system, more = this.app.scene.system.ends === 'open' ? 0.04 * (high - low) : 0.02 * (high - low);
    this.from = low - more;
    this.to = high + more;
    this.table = null;
  }

  get zoomed() {
    const { low, high } = this.app.scene.system, more = this.app.scene.system.ends === 'open' ? 0.08 : 0.04;
    return ((1 + more) * (high - low)) / (this.to - this.from);
  }

  /** Part of the picture at the right that is left free for a graph */
  get right() { return RIGHT + (this.viewer.covered && this.width - this.viewer.covered > 520 ? this.viewer.covered - RIGHT + 20 : 0); }
  X(x) { return LEFT + ((x - this.from) / (this.to - this.from)) * (this.width - LEFT - this.right); }
  place(sx) { return this.from + ((sx - LEFT) / (this.width - LEFT - this.right)) * (this.to - this.from); }

  zoomAt(sx, sy, factor) {
    const x = this.place(sx), { low, high } = this.app.scene.system, wide = Math.min(6 * (high - low), Math.max((high - low) / 200, (this.to - this.from) / factor)), part = (x - this.from) / (this.to - this.from);
    this.from = x - part * wide;
    this.to = this.from + wide;
    this.table = null;
  }

  pan(dx) {
    const by = (dx / (this.width - LEFT - this.right)) * (this.to - this.from);
    this.from -= by;
    this.to -= by;
    this.table = null;
  }

  // --------------------------------------------------------------- drawing

  /** Height of the landscape at a place on screen, in pixels from the left side of the picture */
  #sample() {
    const h = (this.to - this.from) / SAMPLES;
    this.table = { h, u: Float64Array.from({ length: SAMPLES + 1 }, (_, i) => this.U(this.from + i * h)) };
  }

  #energy(x, { a0 = 0, push: a1 = 0, a2 = 0 }) {
    if (!this.table) this.#sample();                          // the pointer can come before the next drawing
    const { h, u } = this.table, s = Math.max(0, Math.min(SAMPLES - 1e-6, (x - this.from) / h)), i = Math.floor(s);
    return u[i] + (s - i) * (u[i + 1] - u[i]) + a0 + x * (a1 + a2 * x);
  }

  #bands() {
    const { view } = this.app.scene, list = [['density', view.density || view.law ? 0.33 : 0], ['landscape', 0.4], ['paths', view.paths ? 0.27 : 0]].filter(([, part]) => part), room = this.height - TOP - BOTTOM - GAP * (list.length - 1), all = list.reduce((sum, [, part]) => sum + part, 0), bands = {};
    let y = TOP;
    for (const [name, part] of list) {
      bands[name] = [y, y + (room * part) / all];
      y = bands[name][1] + GAP;
    }
    return bands;
  }

  draw(under, ink) {
    const { frame, theme } = this.viewer;
    if (!frame || !this.U) return;
    if (!this.table) this.#sample();
    const bands = (this.bands = this.#bands()), a = LEFT, b = this.width - this.right, s = frame.status;
    this.Y = (u) => { const [y0, y1] = bands.landscape;  return y1 - 4 - ((u - this.energies[0]) / (this.energies[1] - this.energies[0])) * (y1 - y0 - 14); };
    ink.font = `11px ${theme.font}`;
    ink.lineJoin = 'round';

    for (const [y0, y1] of Object.values(bands)) {
      ink.fillStyle = theme.ink(0.03);
      ink.fillRect(a, y0, b - a, y1 - y0);
    }
    const within = (list, action) => {
      ink.save();
      ink.beginPath();
      for (const [y0, y1] of list) ink.rect(a, y0, b - a, y1 - y0);
      ink.clip();
      action();
      ink.restore();
    };
    if (bands.density) within([bands.density], () => this.#density(ink, bands.density, s));
    within([bands.landscape], () => this.#landscape(ink, bands.landscape, s));
    if (bands.paths) within([bands.paths], () => this.#paths(ink, bands.paths));
    within(Object.values(bands), () => this.#places(ink, bands));
    this.#axes(ink, bands, a, b);
    this.#key(ink, bands);
  }

  /** Beads in each bin, and what the Fokker-Planck equation says, both as a part of all beads per length */
  #density(ink, [y0, y1], s) {
    const { frame, theme } = this.viewer, { view } = this.app.scene, { positions, density: cells } = frame, { edges } = this.app;
    // Bars begin and end exactly where the beads have to stop, so that the outermost ones are not half empty
    const { target: t, system } = this.app.scene, on = hasTarget(this.app.scene), low = on && t.where !== 'right' ? t.left : system.low, high = on && t.where !== 'left' ? t.right : system.high;
    const wide = (high - low) / Math.max(1, Math.round((BINS * (high - low)) / (this.to - this.from))), from = low + Math.floor((this.from - low) / wide) * wide, bins = new Float64Array(Math.ceil((this.to - from) / wide));
    for (const x of positions) {
      const i = Math.floor((x === high ? x - wide / 2 : x) / wide - from / wide);
      if (i >= 0 && i < bins.length) bins[i]++;
    }
    let most = 0;
    for (let i = 0; i < bins.length; i++) most = Math.max(most, bins[i] /= positions.length * wide);
    const line = [];
    for (let i = 0; i + 1 < edges.length; i++) {
      const x = 0.5 * (edges[i] + edges[i + 1]);
      if (edges[i + 1] < this.from || edges[i] > this.to) continue;
      line.push([x, cells[i + 1] / (edges[i + 1] - edges[i])]);
    }
    const even = view.balance && !hasTarget(this.app.scene) ? this.#balance(s) : null;
    if (even) most = Math.max(most, even.most);
    const law = line.reduce((m, [, p]) => Math.max(m, p), 0);
    most = Math.max(most, view.law ? Math.min(law, 3 * most) : 0) || 1;
    // The scale follows slowly, so that the picture is calm
    this.high = !this.high || most > this.high ? most : Math.max(most, 0.94 * this.high);
    const Y = (p) => y1 - 1 - (p / (1.1 * this.high)) * (y1 - y0 - 6);
    this.P = (y) => ((y1 - 1 - y) / (y1 - y0 - 6)) * 1.1 * this.high;
    if (view.density) {
      ink.fillStyle = theme.bead(0.42);
      const w = this.X(this.from + wide) - this.X(this.from);
      bins.forEach((p, i) => { if (p) ink.fillRect(this.X(from + i * wide) + 0.5, Y(p), Math.max(1, w - 1), y1 - Y(p)); });
    }
    const curve = (points, style, width, dash = []) => {
      ink.beginPath();
      points.forEach(([x, p], i) => ink[i ? 'lineTo' : 'moveTo'](this.X(x), Math.max(y0 - 50, Y(p))));
      ink.strokeStyle = style;
      ink.lineWidth = width;
      ink.setLineDash(dash);
      ink.stroke();
      ink.setLineDash([]);
    };
    if (even) curve(even.points, theme.ink(0.55), 1.5, [6, 4]);
    if (view.law) curve(line, theme.law(1), 2);
  }

  #balance(s) {
    const { scene } = this.app, key = `${JSON.stringify([scene.landscape, scene.bumps, scene.noise, scene.system.low, scene.system.high, scene.system.ends, scene.drive.kind, scene.drive.barrier])}|${s.a0}|${s.push}|${s.a2}`;
    if (this.even?.key !== key) {
      const b = balance(scene, s);
      this.even = { key, b: b && { points: Array.from(b.x, (x, i) => [x, b.p[i]]), most: Math.max(...b.p) } };
    }
    return this.even.b;
  }

  #landscape(ink, [y0, y1], s) {
    const { frame, theme } = this.viewer, { scene } = this.app, { h } = this.table, L = this.X(this.ends.left), R = this.X(this.ends.right);
    const trace = () => {
      ink.beginPath();
      for (let i = 0; i <= SAMPLES; i++) {
        const x = this.from + i * h;
        ink[i ? 'lineTo' : 'moveTo'](this.X(x), Math.max(y0 - 60, Math.min(y1 + 60, this.Y(this.#energy(x, s)))));
      }
    };
    trace();
    ink.lineTo(this.X(this.to), y1);
    ink.lineTo(this.X(this.from), y1);
    ink.closePath();
    ink.fillStyle = theme.ink(0.09);
    ink.fill();
    if (this.profile) {                                      // where the noise is stronger, the strip is darker
      const n = 60, most = 1 + Math.abs(scene.noise.contrast);
      for (let i = 0; i < n; i++) {
        const x = this.ends.left + ((i + 0.5) / n) * (this.ends.right - this.ends.left);
        ink.fillStyle = theme.law(0.75 * (this.profile(x) / most) ** 1.5);
        ink.fillRect(L + (i / n) * (R - L), y0, (R - L) / n + 0.5, 9);
      }
      ink.fillStyle = theme.ink(0.7);
      ink.textAlign = 'left';
      ink.textBaseline = 'top';
      ink.fillText('strength of the noise', L + 6, y0 + 12);
    }
    trace();
    ink.strokeStyle = theme.ink(0.75);
    ink.lineWidth = 1.75;
    ink.stroke();
    if (scene.view.beads) {
      const { positions } = frame, n = Math.min(positions.length, DRAWN), size = n > 3000 ? 2 : n > 300 ? 2.5 : 4, pile = Math.min(13, 1 + n / 60);
      ink.fillStyle = theme.bead(n > 1000 ? 0.55 : 0.8);
      ink.beginPath();
      for (let i = this.#marked(n); i < n; i++) {
        const x = positions[i];
        if (!(x >= this.from && x <= this.to)) continue;
        ink.rect(this.X(x) - size / 2, this.Y(this.#energy(x, s)) - size - ((i * 7919) % 97) / 97 * pile, size, size);
      }
      ink.fill();
      for (let i = 0; i < this.#marked(n); i++) {
        const x = positions[i];
        if (!(x >= this.from && x <= this.to)) continue;
        ink.beginPath();
        ink.arc(this.X(x), this.Y(this.#energy(x, s)) - 5, 5, 0, 7);
        ink.fillStyle = theme.marked[i];
        ink.fill();
        ink.strokeStyle = theme.paper(1);
        ink.lineWidth = 1.25;
        ink.stroke();
      }
    }
  }

  /** Beads that have a colour of their own */
  #marked(n) { return Math.min(3, n); }

  #paths(ink, [y0, y1]) {
    const { theme } = this.viewer, { rows } = this;
    if (rows.length < 2) return;
    const now = rows.at(-1)[0], { grows } = this.app.scene.method, step = (now - rows[0][0]) / (rows.length - 1), span = grows ? Math.max(1e-9, now) : Math.max(1e-9, step * Math.max(rows.length, ROWS));
    const Y = (t) => y0 + 2 + ((now - t) / span) * (y1 - y0 - 2);
    this.T = (y) => now - ((y - y0 - 2) / (y1 - y0 - 2)) * span;
    const some = this.#marked(12);
    for (let k = 11; k >= 0; k--) {
      ink.beginPath();
      const stops = [];
      for (let i = 0, drawing = false; i < rows.length; i++) {
        const x = rows[i][1 + k];
        if (Number.isNaN(x)) {
          if (drawing) stops.push(rows[i - 1]);
          drawing = false;
          continue;
        }
        ink[drawing ? 'lineTo' : 'moveTo'](this.X(x), Y(rows[i][0]));
        drawing = true;
      }
      ink.strokeStyle = k < some ? theme.marked[k] : theme.ink(0.16);
      ink.lineWidth = k < some ? 1.6 : 1;
      ink.stroke();
      if (k >= some) continue;
      for (const row of stops) {                             // it has arrived
        const at = Math.abs(row[1 + k] - this.ends.left) < Math.abs(row[1 + k] - this.ends.right) && this.ends.leftEnd === 'target' ? this.ends.left : this.ends.right;
        ink.beginPath();
        ink.arc(this.X(at), Y(row[0]), 4, 0, 7);
        ink.fillStyle = theme.marked[k];
        ink.fill();
      }
    }
  }

  /** Walls, targets and the start */
  #places(ink, bands) {
    const { theme } = this.viewer, { scene } = this.app, { left, right, leftEnd, rightEnd } = this.ends, all = Object.values(bands), y0 = all[0][0], y1 = all.at(-1)[1];
    for (const [x, end, side] of [[left, leftEnd, -1], [right, rightEnd, 1]]) {
      if (end === 'open') continue;
      const sx = this.X(x), far = side < 0 ? this.X(this.from) : this.X(this.to);
      ink.fillStyle = end === 'target' ? theme.target(0.13) : theme.ink(0.1);
      ink.fillRect(Math.min(sx, far), y0, Math.abs(far - sx), y1 - y0);
      ink.beginPath();
      ink.moveTo(sx, y0);
      ink.lineTo(sx, y1);
      ink.strokeStyle = end === 'target' ? theme.target(1) : theme.ink(0.45);
      ink.lineWidth = end === 'target' ? 2.5 : 1.5;
      ink.stroke();
      if (end !== 'target') continue;
      const [t0] = bands.landscape, inside = Math.abs(far - sx) > 74, beads = this.#arrived(side);
      ink.textAlign = (side > 0) === inside ? 'left' : 'right';
      ink.textBaseline = 'top';
      const at = sx + ((side > 0) === inside ? 7 : -7);
      ink.font = `600 13px ${theme.font}`;
      ink.fillStyle = theme.target(1);
      ink.fillText(`${format(100 * beads)}%`, at, t0 + 16);
      ink.font = `11px ${theme.font}`;
      ink.fillText('arrived', at, t0 + 32);
    }
    if (scene.system.start === 'point' && scene.drive.kind !== 'hand') {
      const sx = this.X(scene.system.place), y = bands.landscape[1];
      ink.beginPath();
      ink.moveTo(sx, y - 9);
      ink.lineTo(sx - 5, y);
      ink.lineTo(sx + 5, y);
      ink.closePath();
      ink.fillStyle = theme.ink(0.8);
      ink.fill();
    }
  }

  #arrived(side) {
    const { sides } = this.app.arrivals, all = this.app.scene.system.beads;
    return (side > 0 ? sides.right : sides.left) / all;
  }

  #axes(ink, bands, a, b) {
    const { theme } = this.viewer, bottom = Object.values(bands).at(-1)[1];
    ink.strokeStyle = theme.ink(0.3);
    ink.lineWidth = 1;
    ink.beginPath();
    for (const [, y] of Object.values(bands)) {
      ink.moveTo(a, Math.round(y) + 0.5);
      ink.lineTo(b, Math.round(y) + 0.5);
    }
    ink.stroke();
    ink.fillStyle = theme.ink(0.65);
    ink.textAlign = 'center';
    ink.textBaseline = 'top';
    for (const x of niceTicks(this.from, this.to, (b - a) / 80)) ink.fillText(tickLabel(x), this.X(x), bottom + 6);
    ink.fillText('place x', (a + b) / 2, bottom + 21);
    ink.textAlign = 'right';
    ink.textBaseline = 'middle';
    const [y0, y1] = bands.landscape;
    for (const u of niceTicks(this.energies[0], this.energies[1], (y1 - y0) / 34)) if (this.Y(u) > y0 + 4) ink.fillText(tickLabel(u), a - 6, this.Y(u));
    if (bands.paths && this.rows.length > 1) {
      const [p0, p1] = bands.paths, low = this.T(p1), high = this.T(p0);
      for (const t of niceTicks(Math.max(0, low), high, (p1 - p0) / 34)) {
        const y = p0 + 2 + ((high - t) / (high - low)) * (p1 - p0 - 2);
        if (y > p0 + 5 && y < p1 - 3) ink.fillText(tickLabel(t), a - 6, y);
      }
    }
    ink.textAlign = 'center';
    for (const [name, text] of [['density', 'density'], ['landscape', 'energy'], ['paths', 'time']]) {
      if (!bands[name]) continue;
      ink.save();
      ink.translate(14, (bands[name][0] + bands[name][1]) / 2);
      ink.rotate(-Math.PI / 2);
      ink.fillText(text, 0, 0);
      ink.restore();
    }
  }

  /** What the bars and the lines are, above the picture */
  #key(ink) {
    const { theme } = this.viewer, { scene } = this.app, { view } = scene, even = view.balance && !hasTarget(scene) && this.even?.b, kind = scene.noise.kind;
    const list = [view.density && ['beads', theme.bead(0.6), 'bar'], view.law && [this.width < 480 ? 'equation' : 'Fokker–Planck equation', theme.law(1), 'line'], even && [kind === 'coloured' || kind === 'telegraph' ? 'equilibrium with white noise' : 'equilibrium', theme.ink(0.55), 'dash']].filter(Boolean);
    let x = LEFT;
    ink.textAlign = 'left';
    ink.textBaseline = 'middle';
    ink.font = `12px ${theme.font}`;
    for (const [text, colour, how] of list) {
      if (x > LEFT && x + ink.measureText(text).width > this.width - 60) break;             // no room for more on a phone
      ink.strokeStyle = ink.fillStyle = colour;
      if (how === 'bar') ink.fillRect(x, 22, 12, 11);
      else {
        ink.lineWidth = 2;
        ink.setLineDash(how === 'dash' ? [6, 4] : []);
        ink.beginPath();
        ink.moveTo(x, 28);
        ink.lineTo(x + 20, 28);
        ink.stroke();
        ink.setLineDash([]);
      }
      x += how === 'bar' ? 18 : 26;
      ink.fillStyle = theme.ink(0.85);
      ink.fillText(text, x, 28);
      x += ink.measureText(text).width + 20;
    }
  }

  // --------------------------------------------------------------- pointer

  look(sx, sy) {
    const x = this.place(sx), inside = !!this.bands && sx >= LEFT && sx <= this.width - this.right && sy >= TOP && sy <= this.height - BOTTOM;
    const band = inside ? Object.entries(this.bands).find(([, [y0, y1]]) => sy >= y0 && sy <= y1)?.[0] : null;
    return { sx, sy, x, y: 0, inside, band };
  }

  /** Energy per pixel, for tools that lift the landscape */
  get perPixel() {
    const [y0, y1] = this.bands.landscape;
    return (this.energies[1] - this.energies[0]) / (y1 - y0 - 14);
  }

  describe({ x, band }) {
    const { frame } = this.viewer, { edges, scene } = this.app, rows = [['Energy', format(this.#energy(x, frame.status))]];
    let i = 0;
    while (i + 2 < edges.length && edges[i + 1] < x) i++;
    rows.push(['Density', format(frame.density[i + 1] / (edges[i + 1] - edges[i]))]);
    if (this.profile) rows.push(['Noise D(x)', format(scene.noise.strength * this.profile(x))]);
    return [`x = ${format(x)}`, band === 'paths' ? [] : rows];
  }
}
