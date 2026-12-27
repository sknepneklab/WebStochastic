// The picture for beads in a plane: the density from the Fokker-Planck equation as colour, lines of equal energy, and the beads.

import { energyOf } from '../landscape.js';
import { format } from '../ui/dom.js';
import { Camera } from './camera.js';

const DRAWN = 5000, ROWS = 240, GRID = 140, LINES = 8;

export class PlanePicture {
  constructor(viewer) {
    this.viewer = viewer;
    this.camera = new Camera();
    this.image = document.createElement('canvas');
  }

  get app() { return this.viewer.app; }

  begin() {
    this.rows = [];
    this.high = 0;
    this.sceneChanged();
  }

  sceneChanged() {
    const { scene } = this.app, { noise } = scene;
    try { this.U = energyOf(scene); } catch { return; }
    this.half = (scene.system.high - scene.system.low) / 2;
    this.gap = Math.max(noise.strength, noise.other);
    this.lines = this.#contours();
  }

  add({ paths }) {
    const n = Math.min(12, this.app.scene.system.beads), row = 1 + 2 * n;
    for (let i = 0; i + row <= paths.length; i += row) this.rows.push(paths.slice(i, i + row));
    if (this.rows.length > ROWS) this.rows = this.rows.slice(-ROWS);
  }

  resize(width, height) { this.camera.resize(width, height); }
  fit() { this.camera.fit([-this.half, -this.half, this.half, this.half], 0.05, this.viewer.covered); }
  get zoomed() { return this.camera.scale / this.camera.fitted; }
  zoomAt(sx, sy, factor) { this.camera.zoomAt(sx, sy, factor); }
  pan(dx, dy) { this.camera.pan(dx, dy); }

  /** Lines on which the energy is 1, 2, 3, ... kT above the lowest place, as pieces from cell to cell */
  #contours() {
    const n = GRID, h = (2 * this.half) / n, at = (i) => -this.half + i * h, u = new Float64Array((n + 1) ** 2);
    let least = Infinity;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) least = Math.min(least, u[j * (n + 1) + i] = this.U(at(i), at(j)));
    this.least = least;
    const pieces = [];
    for (let k = 1; k <= LINES; k++) {
      const level = least + k * this.gap;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], v = c.map(([a, b]) => u[b * (n + 1) + a] - level), cuts = [];
        for (let e = 0; e < 4; e++) {
          const a = v[e], b = v[(e + 1) % 4];
          if (a > 0 === b > 0) continue;
          const t = a / (a - b), p = c[e], q = c[(e + 1) % 4];
          cuts.push([at(p[0] + t * (q[0] - p[0])), at(p[1] + t * (q[1] - p[1]))]);
        }
        for (let e = 0; e + 1 < cuts.length; e += 2) pieces.push([...cuts[e], ...cuts[e + 1]]);
      }
    }
    return pieces;
  }

  #paint() {
    const { frame, theme } = this.viewer, { density } = frame, n = Math.sqrt(density.length), { image } = this;
    if (image.width !== n) image.width = image.height = n;
    let most = 0;
    for (const p of density) if (p > most) most = p;
    this.high = !this.high || most > this.high ? most : Math.max(most, 0.95 * this.high);
    const ink = image.getContext('2d'), pixels = ink.createImageData(n, n), out = new Uint32Array(pixels.data.buffer), f = 255 / this.high;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) out[(n - 1 - j) * n + i] = theme.heat[Math.max(0, Math.min(255, (density[j * n + i] * f) | 0))];
    ink.putImageData(pixels, 0, 0);
  }

  draw(under, ink) {
    const { frame, theme } = this.viewer, { camera, app } = this, { scene } = app, { view, target: t } = scene;
    if (!frame || !this.lines) return;
    const [x0, y0] = camera.toScreen(-this.half, this.half), size = 2 * this.half * camera.scale;
    if (view.law) {
      this.#paint();
      under.imageSmoothingEnabled = true;
      under.drawImage(this.image, x0, y0, size, size);
    }
    ink.save();
    ink.beginPath();
    ink.rect(x0, y0, size, size);
    ink.clip();
    ink.beginPath();
    for (const [a, b, c, d] of this.lines) {
      ink.moveTo(...camera.toScreen(a, b));
      ink.lineTo(...camera.toScreen(c, d));
    }
    ink.strokeStyle = theme.ink(0.3);
    ink.lineWidth = 1;
    ink.stroke();
    if (view.arrows && frame.current) this.#arrows(ink, frame.current);
    if (t.where !== 'none') {
      const [sx, sy] = camera.toScreen(t.x, t.y);
      ink.beginPath();
      ink.arc(sx, sy, t.radius * camera.scale, 0, 7);
      ink.fillStyle = theme.target(0.22);
      ink.fill();
      ink.strokeStyle = theme.target(1);
      ink.lineWidth = 2.5;
      ink.stroke();
      ink.textAlign = 'center';
      ink.textBaseline = 'middle';
      ink.fillStyle = theme.target(1);
      ink.font = `600 13px ${theme.font}`;
      ink.fillText(`${format((100 * app.arrivals.times.length) / scene.system.beads)}%`, sx, sy);
    }
    if (view.beads) {
      const { positions } = frame, n = Math.min(positions.length / 2, DRAWN), size2 = n > 1000 ? 2.5 : 4;
      ink.fillStyle = view.law ? theme.ink(0.5) : theme.bead(0.7);
      ink.beginPath();
      for (let i = 3; i < n; i++) {
        const x = positions[2 * i];
        if (Number.isNaN(x)) continue;
        const [sx, sy] = camera.toScreen(x, positions[2 * i + 1]);
        ink.rect(sx - size2 / 2, sy - size2 / 2, size2, size2);
      }
      ink.fill();
    }
    if (view.paths) this.#paths(ink);
    if (scene.system.start === 'point') {
      const [sx, sy] = camera.toScreen(scene.system.place, scene.system.placeY);
      ink.strokeStyle = theme.ink(0.9);
      ink.lineWidth = 1.75;
      ink.beginPath();
      for (const [dx, dy] of [[6, 0], [0, 6]]) {
        ink.moveTo(sx - dx, sy - dy);
        ink.lineTo(sx + dx, sy + dy);
      }
      ink.stroke();
    }
    ink.restore();
    ink.strokeStyle = theme.ink(0.6);
    ink.lineWidth = 1.5;
    ink.strokeRect(x0, y0, size, size);
  }

  #paths(ink) {
    const { theme } = this.viewer, { rows, camera } = this;
    for (let k = 0; k < Math.min(3, this.app.scene.system.beads); k++) {
      ink.beginPath();
      let last = null;
      for (const row of rows) {
        const x = row[1 + 2 * k];
        if (Number.isNaN(x)) continue;
        const p = camera.toScreen(x, row[2 + 2 * k]);
        ink[last ? 'lineTo' : 'moveTo'](...p);
        last = p;
      }
      if (!last) continue;
      ink.strokeStyle = theme.marked[k];
      ink.lineWidth = 1.4;
      ink.lineJoin = 'round';
      ink.stroke();
      ink.beginPath();
      ink.arc(...last, 5, 0, 7);
      ink.fillStyle = theme.marked[k];
      ink.fill();
      ink.strokeStyle = theme.paper(1);
      ink.stroke();
    }
  }

  /** Arrows for the current. The longest are as long as the distance between them. */
  #arrows(ink, values) {
    const { theme } = this.viewer, { camera } = this, n = Math.sqrt(values.length / 2), h = (2 * this.half) / n, sizes = Float32Array.from({ length: n * n }, (_, i) => Math.hypot(values[2 * i], values[2 * i + 1])), top = Float32Array.from(sizes).sort()[Math.floor(0.98 * (n * n - 1))];
    if (!(top > 1e-9)) return;
    ink.beginPath();
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = values[2 * (j * n + i)], v = values[2 * (j * n + i) + 1], s = Math.min(1.3, sizes[j * n + i] / top) * h * camera.scale;
      if (s < 3) continue;
      const [x, y] = camera.toScreen(-this.half + (i + 0.5) * h, -this.half + (j + 0.5) * h), angle = Math.atan2(-v, u), ex = x + 0.5 * s * Math.cos(angle), ey = y + 0.5 * s * Math.sin(angle), head = Math.min(7, 0.4 * s);
      ink.moveTo(x - 0.5 * s * Math.cos(angle), y - 0.5 * s * Math.sin(angle));
      ink.lineTo(ex, ey);
      for (const side of [-0.5, 0.5]) {
        ink.moveTo(ex, ey);
        ink.lineTo(ex - head * Math.cos(angle + side), ey - head * Math.sin(angle + side));
      }
    }
    ink.lineCap = 'round';
    ink.strokeStyle = theme.paper(0.7);
    ink.lineWidth = 4;
    ink.stroke();
    ink.strokeStyle = theme.law(1);
    ink.lineWidth = 1.75;
    ink.stroke();
  }

  look(sx, sy) {
    const [x, y] = this.camera.toWorld(sx, sy);
    return { sx, sy, x, y, inside: Math.abs(x) < this.half && Math.abs(y) < this.half };
  }

  describe({ x, y }) {
    const { density } = this.viewer.frame, n = Math.sqrt(density.length), h = (2 * this.half) / n, at = (v) => Math.max(0, Math.min(n - 1, Math.floor((v + this.half) / h)));
    return [`x = ${format(x)}, y = ${format(y)}`, [['Energy', format(this.U(x, y))], ['Density', format(density[at(y) * n + at(x)] / (h * h))]]];
  }
}
