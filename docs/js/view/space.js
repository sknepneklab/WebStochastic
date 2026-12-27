// The picture for walkers that look for a target in one, two or three dimensions. It zooms out as they spread.

import { Camera, VIEWS } from './camera3d.js';
import { format } from '../ui/dom.js';

const DRAWN = 6000, ROWS = 400;

export class SpacePicture {
  constructor(viewer) {
    this.viewer = viewer;
    this.camera = new Camera();
  }

  get app() { return this.viewer.app; }

  begin() {
    const { dimensions } = this.app.scene.target;
    this.rows = [];
    this.reach = 0;
    if (dimensions !== this.dimensions) this.camera.axes = [...(dimensions === 3 ? VIEWS.slanted : VIEWS.top)];
    this.dimensions = dimensions;
    this.camera.perspective = dimensions === 3;
    this.camera.following = true;
  }

  sceneChanged() {}

  add({ paths, status }) {
    const n = Math.min(12, this.app.scene.system.beads), row = 1 + 3 * n;
    for (let i = 0; i + row <= paths.length; i += row) this.rows.push(paths.slice(i, i + row));
    if (this.rows.length > ROWS) this.rows = this.rows.filter((_, i) => i % 2 === 0 || i === this.rows.length - 1);
    const { distance } = this.app.scene.target, reach = Math.max(1.7 * distance, 1.5 * Math.sqrt(2 * this.app.scene.noise.strength * status.time));
    this.reach = Math.max(this.reach, reach);
    if (this.camera.following) this.fit();
  }

  resize(width, height) { this.camera.resize(width, height); }

  fit() {
    const { camera } = this, wide = Math.max(200, camera.width - this.viewer.covered);
    camera.scale = camera.fitted = Math.min(wide, camera.height) / 2 / (this.reach || 2 * this.app.scene.target.distance);
    camera.target = [0, 0, 0].map((_, k) => (this.viewer.covered / 2 / camera.scale) * camera.axes[k]);
    camera.following = true;
  }

  get zoomed() { return this.camera.scale / this.camera.fitted; }
  zoomAt(sx, sy, factor) { this.camera.zoomAt(sx, sy, factor); }
  pan(dx, dy, shift) {
    if (this.dimensions === 3 && !shift) this.camera.rotate(dx, dy);
    else this.camera.pan(dx, dy);
  }

  draw(under, ink) {
    const { frame, theme } = this.viewer, { camera, app, dimensions } = this, { scene } = app, { target: t, view } = scene;
    if (!frame) return;
    const { positions } = frame, n = Math.min(positions.length / 3, DRAWN), size = n > 2000 ? 2.5 : 3.5, spread = dimensions === 1 ? 26 : 0;
    const beads = (front) => {
      if (!view.beads) return;
      ink.beginPath();
      for (let i = 3; i < n; i++) {
        const x = positions[3 * i];
        if (Number.isNaN(x)) continue;
        const [sx, sy, z, s] = camera.toScreen(x, positions[3 * i + 1], positions[3 * i + 2]);
        if (s === 0 || (dimensions === 3 && z > 0 !== front)) continue;
        ink.rect(sx - size / 2, sy - size / 2 + (((i * 7919) % 97) / 97 - 0.5) * spread, size, size);
      }
      ink.fillStyle = theme.bead(dimensions === 3 && !front ? 0.35 : 0.7);
      ink.fill();
    };
    const centre = camera.toScreen(0, 0, 0);
    if (dimensions === 3) beads(false);
    if (dimensions === 1) {
      const sx = camera.toScreen(t.radius, 0, 0)[0], y = centre[1];
      ink.strokeStyle = theme.ink(0.35);
      ink.lineWidth = 1.25;
      ink.beginPath();
      ink.moveTo(sx, y);
      ink.lineTo(camera.width, y);
      ink.stroke();
      ink.fillStyle = theme.target(0.2);
      ink.fillRect(0, y - 60, sx, 120);
      ink.strokeStyle = theme.target(1);
      ink.lineWidth = 3;
      ink.beginPath();
      ink.moveTo(sx, y - 60);
      ink.lineTo(sx, y + 60);
      ink.stroke();
    } else {
      const r = Math.max(3, t.radius * centre[3]);
      ink.beginPath();
      ink.arc(centre[0], centre[1], r, 0, 7);
      if (dimensions === 3) {
        const shade = ink.createRadialGradient(centre[0] - 0.35 * r, centre[1] - 0.4 * r, 0.1 * r, centre[0], centre[1], r);
        shade.addColorStop(0, theme.shine);
        shade.addColorStop(1, theme.target(1));
        ink.fillStyle = shade;
      } else ink.fillStyle = theme.target(0.3);
      ink.fill();
      if (dimensions === 2) {
        ink.strokeStyle = theme.target(1);
        ink.lineWidth = 2.5;
        ink.stroke();
      }
    }
    beads(true);
    if (view.paths) for (let k = 0; k < Math.min(3, scene.system.beads); k++) {
      ink.beginPath();
      let last = null;
      for (const row of this.rows) {
        const x = row[1 + 3 * k];
        if (Number.isNaN(x)) continue;
        const [sx, sy, , s] = camera.toScreen(x, row[2 + 3 * k], row[3 + 3 * k]);
        if (s === 0) continue;
        ink[last ? 'lineTo' : 'moveTo'](sx, sy);
        last = [sx, sy];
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
    const [sx, sy] = camera.toScreen(t.distance, 0, 0);
    ink.strokeStyle = theme.ink(0.9);
    ink.lineWidth = 1.75;
    ink.beginPath();
    for (const [dx, dy] of [[6, 0], [0, 6]]) {
      ink.moveTo(sx - dx, sy - dy);
      ink.lineTo(sx + dx, sy + dy);
    }
    ink.stroke();
    ink.font = `600 14px ${theme.font}`;
    ink.textAlign = 'left';
    ink.textBaseline = 'top';
    ink.fillStyle = theme.target(1);
    ink.fillText(`${format((100 * app.arrivals.times.length) / scene.system.beads)}% have found it`, 18, 18);
    ink.font = `12px ${theme.font}`;
    ink.fillStyle = theme.ink(0.65);
    ink.fillText(`in ${['one dimension', 'two dimensions', 'three dimensions'][dimensions - 1]}, after a time of ${format(frame.status.time)}`, 18, 38);
  }

  look(sx, sy) { return { sx, sy, x: 0, y: 0, inside: false, plain: true }; }
}
