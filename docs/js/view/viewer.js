// The picture: two canvases on top of each other, and the pointer. What is drawn depends on the space: line.js, plane.js, space.js.
//
// The lower canvas holds colours for the density. The upper one holds everything else, and whatever the current tool wants to show.

import { LinePicture } from './line.js';
import { PlanePicture } from './plane.js';
import { SpacePicture } from './space.js';

export class Viewer {
  constructor(stage, app) {
    this.stage = stage;
    this.app = app;
    this.base = stage.querySelector('#fieldCanvas');
    this.over = stage.querySelector('#overlayCanvas');
    this.under = this.base.getContext('2d');
    this.ink = this.over.getContext('2d');
    this.pictures = { line: new LinePicture(this), plane: new PlanePicture(this), space: new SpacePicture(this) };
    this.picture = this.pictures.line;
    this.width = this.height = 1;
    this.following = true;         // keep everything in view until the user moves the picture
    this.frame = null;
    this.pointer = null;
    this.fresh = false;            // a frame that has not been drawn
    this.covered = 0;
    this.fps = NaN;
    this.readTheme();
    new ResizeObserver(() => this.#resize()).observe(stage);
    this.#listen();
  }

  // ------------------------------------------------------------ appearance

  readTheme() {
    const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const css = getComputedStyle(document.documentElement);
    const colour = (text) => {
      probe.fillStyle = '#000';
      probe.fillStyle = text;
      probe.fillRect(0, 0, 1, 1);
      return [...probe.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const read = (name) => colour(css.getPropertyValue(name).trim()), text = (rgb) => (a = 1) => `rgba(${rgb.join(', ')}, ${a})`;
    const { background } = this.app.scene.view, plain = { white: [[255, 255, 255], [26, 31, 46]], black: [[0, 0, 0], [242, 239, 230]] }[background];
    const [paper, ink] = plain ?? ['--paper', '--fg-1'].map(read), bead = read('--chart-1'), dark = paper[0] < 128, deep = dark ? [150, 205, 255] : [12, 52, 104];
    const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
    this.dark = dark;
    this.theme = {
      background: text(paper)(1), ink: text(ink), paper: text(paper), bead: text(bead), law: text(read('--chart-2')), target: text(read('--chart-3')), font: css.getPropertyValue('--font-sans').trim(),
      shine: dark ? '#b9ecdb' : '#a9e3cf', marked: dark ? ['#ffb454', '#ff7b9c', '#8fd16f'] : ['#d98200', '#c2255c', '#4c8f1f'],
      heat: Uint32Array.from({ length: 256 }, (_, i) => {
        const t = (i / 255) ** 0.65, [r, g, b] = t < 0.6 ? mix(paper, bead, t / 0.6) : mix(bead, deep, (t - 0.6) / 0.4);
        return ((255 << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
      }),
    };
    this.invalidate();
  }

  #setSize() {
    for (const canvas of [this.base, this.over]) {
      canvas.width = Math.max(1, Math.round(this.width * this.ratio));
      canvas.height = Math.max(1, Math.round(this.height * this.ratio));
    }
  }

  #resize() {
    const { width, height } = this.stage.getBoundingClientRect();
    this.ratio = Math.min(3, window.devicePixelRatio || 1);
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    for (const picture of Object.values(this.pictures)) picture.resize(this.width, this.height);
    this.#setSize();
    if (this.frame && this.following) this.fit();
    this.#draw();                                  // at once: changing the size has emptied the canvases
  }

  fit() {
    this.following = true;
    if (this.frame) this.picture.fit();
    this.invalidate();
    this.app.emit('view');
  }

  /** Tell how much of the picture is covered at the right, in pixels. */
  cover(width) {
    if (width === this.covered) return;
    this.covered = width;
    if (this.following) this.fit();
  }

  zoom(factor, sx = this.width / 2, sy = this.height / 2) {
    this.following = false;
    this.picture.zoomAt(sx, sy, factor);
    this.invalidate();
    this.app.emit('view');
  }

  pan(dx, dy, shift = false) {
    this.following = false;
    this.picture.pan(dx, dy, shift);
    this.invalidate();
    this.app.emit('view');
  }

  /** The landscape, the noise or the targets are others. */
  sceneChanged() {
    if (this.frame) this.picture.sceneChanged();
    this.invalidate();
  }

  // ---------------------------------------------------------------- frames

  show(frame, first) {
    this.frame = frame;
    if (first) {
      const next = this.pictures[frame.space];
      if (next !== this.picture) this.following = true;
      this.picture = next;
      next.begin(frame);
      if (this.following) this.fit();
    }
    this.picture.add(frame);
    this.fresh = true;
    this.invalidate();
  }

  invalidate() {
    if (this.waiting) return;
    this.waiting = true;
    requestAnimationFrame((now) => {
      this.waiting = false;
      this.#draw();
      if (!this.fresh) return;
      this.fresh = false;
      if (this.last) {
        const fps = 1000 / Math.max(1, now - this.last);
        this.fps = Number.isFinite(this.fps) ? 0.9 * this.fps + 0.1 * fps : fps;
      }
      this.last = now;
      this.app.emit('drawn');
    });
  }

  #draw() {
    const { ink, under, theme } = this;
    if (!this.ratio) return;
    for (const c of [ink, under]) c.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ink.clearRect(0, 0, this.width, this.height);
    under.fillStyle = theme.background;
    under.fillRect(0, 0, this.width, this.height);
    if (!this.frame) return;
    ink.save();
    this.picture.draw(under, ink);
    ink.restore();
    this.app.paint(ink, this);
  }

  // --------------------------------------------------------------- pointer

  look(sx, sy) { return this.frame ? this.picture.look(sx, sy) : { sx, sy, inside: false }; }

  #listen() {
    const canvas = this.over;
    const at = (event) => {
      const rect = canvas.getBoundingClientRect();
      return { ...this.look(event.clientX - rect.left, event.clientY - rect.top), shift: event.shiftKey };
    };
    const touches = new Map();
    let down = null;

    canvas.addEventListener('blur', () => canvas.classList.remove('by-pointer'));
    canvas.addEventListener('pointerdown', (event) => {
      canvas.classList.add('by-pointer');            // the frame that marks the focus is for the keyboard
      canvas.setPointerCapture(event.pointerId);
      if (document.activeElement !== canvas) document.activeElement?.blur();      // so that shortcuts do not end up in a control
      const p = at(event);
      if (event.pointerType === 'touch') touches.set(event.pointerId, p);
      if (touches.size === 2) {                      // two fingers: move and zoom
        if (down?.tool) this.app.tool.cancel?.();
        down = null;
        return;
      }
      const main = event.button === 0 && !event.shiftKey;
      this.pointer = p;
      down = { p, main, moved: false, tool: main && p.inside && this.app.tool.start?.(p) === true };
      this.invalidate();
    });

    canvas.addEventListener('pointermove', (event) => {
      const p = at(event);
      if (touches.has(event.pointerId) && touches.size === 2) {
        const [a, b] = [...touches.values()], last = touches.get(event.pointerId), other = a === last ? b : a;
        const d0 = Math.hypot(last.sx - other.sx, last.sy - other.sy), d1 = Math.hypot(p.sx - other.sx, p.sy - other.sy);
        this.pan((p.sx - last.sx) / 2, (p.sy - last.sy) / 2, true);
        touches.set(event.pointerId, p);
        this.zoom(d1 / Math.max(1, d0), (p.sx + other.sx) / 2, (p.sy + other.sy) / 2);
        return;
      }
      if (touches.has(event.pointerId)) touches.set(event.pointerId, p);
      this.pointer = p;
      if (down) {
        if (!down.moved && Math.hypot(p.sx - down.p.sx, p.sy - down.p.sy) < 4) return;
        const last = down.last ?? down.p;
        if (down.tool) this.app.tool.drag(p);
        else {
          this.pan(p.sx - last.sx, p.sy - last.sy, event.shiftKey);
          canvas.classList.add('is-dragging');
        }
        down.moved = true;
        down.last = p;
      }
      this.app.emit('hover', p);
      this.invalidate();
    });

    const up = (event) => {
      const p = at(event), was = down;
      touches.delete(event.pointerId);
      down = null;
      canvas.classList.remove('is-dragging');
      if (!was) return;
      if (event.type === 'pointercancel') this.app.tool.cancel?.();
      else if (was.tool && was.moved) this.app.tool.end?.(p);
      else if (!was.moved && was.main) {
        this.app.tool.cancel?.();
        if (p.inside) this.app.tool.click?.(p);
      }
      if (event.pointerType === 'touch') this.pointer = null;
      this.invalidate();
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', () => {
      this.pointer = null;
      this.app.emit('hover', null);
      this.invalidate();
    });
    canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect(), lines = event.deltaMode === 1 ? 16 : 1;
      this.zoom(Math.exp(-event.deltaY * lines * (event.ctrlKey ? 0.01 : 0.0016)), event.clientX - rect.left, event.clientY - rect.top);
    }, { passive: false });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.addEventListener('keydown', (event) => {
      const way = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
      if (!way) return;
      event.preventDefault();
      this.pan(40 * way[0], 40 * way[1]);
    });
  }

  /** The picture as one canvas, for export. factor: how many times more pixels than on screen in each direction. */
  compose(factor = 1) {
    const { ratio } = this;
    this.ratio = Math.min(ratio * factor, 8192 / Math.max(this.width, this.height));
    this.#setSize();
    this.#draw();
    const out = document.createElement('canvas');
    out.width = this.base.width;
    out.height = this.base.height;
    const ink = out.getContext('2d');
    ink.drawImage(this.base, 0, 0);
    ink.drawImage(this.over, 0, 0);
    const drawn = this.ratio;
    this.ratio = ratio;
    this.#setSize();
    this.#draw();
    return { picture: out, ratio: drawn };
  }
}
