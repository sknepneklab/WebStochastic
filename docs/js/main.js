// Builds the page around the App: top bar, tabs, status bar and what lies over the picture.

import { EXAMPLES } from '../examples/index.js';
import { App } from './app.js';
import { live } from './ui/controls.js';
import { $, clock, format, h } from './ui/dom.js';
import { GRAPHS, fillGraph, graphKey } from './ui/graphs.js';
import { icon } from './ui/icons.js';
import { panels } from './ui/panels.js';
import { Sidebar } from './ui/sidebar.js';
import { hasTarget, isStaged } from './scene.js';

function start() {
  const app = new App();
  window.noise = app;                            // for looking around in the console, and for tests
  app.sidebar = new Sidebar(panels(app));
  topBar(app);
  statusBar(app);
  toolbar(app);
  overPicture(app);
  keys(app);
  return app;
}

function topBar(app) {
  const labelled = (id, name, label, onclick) => {
    $(id).replaceChildren(h('span', { class: 'button__icon', html: icon(name, 18) }), h('span', { class: 'button__label' }, label));
    $(id).onclick = onclick;
  };
  $('exampleSelect').append(...EXAMPLES.map((e) => h('option', { value: e.id }, e.label)));
  $('exampleSelect').onchange = async (event) => {
    await app.openExample(event.target.value);
    app.sidebar.open('guide');
  };
  app.on('scene', () => { $('exampleSelect').value = app.scene.id; });
  const run = () => labelled('runPauseBtn', app.running ? 'pause' : 'run', app.running ? 'Pause' : 'Run', () => app.toggle());
  app.on('running', run);
  run();
  labelled('stepBtn', 'step', 'Step', () => app.step());
  labelled('resetBtn', 'reset', 'Reset', () => app.reset());
  $('snapshotBtn').innerHTML = icon('snapshot', 18);
  $('snapshotBtn').onclick = () => app.savePicture();
  $('recenterViewBtn').innerHTML = icon('recenter', 18);
  $('recenterViewBtn').onclick = () => app.viewer.fit();
  $('themeToggleBtn').onclick = () => app.setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  app.setTheme(document.documentElement.dataset.theme);
}

const percent = (part) => `${format(100 * part)}%`;

function statusBar(app) {
  const build = () => {
    const { scene } = app, on = hasTarget(scene), line = scene.system.space === 'line', driven = isStaged(scene) || scene.drive.kind === 'hand';
    const own = on ? [
      ['Arrived', () => percent(app.arrivals.times.length / scene.system.beads)],
      ['Equation says', (s) => percent(s.left + s.right)],
      line ? ['Exact mean time', () => (app.theory?.time > 0 ? format(app.theory.time) : 'none')] : ['On their way', (s) => String(s.alive)],
    ] : driven ? [
      ['Work, mean', (s) => format(s.work)],
      ['Heat, mean', (s) => format(s.work - s.gained)],
      ['Mean place', (s) => format(s.mean)],
    ] : line ? [
      ['Mean place', (s) => format(s.mean)],
      ['Spread', (s) => format(s.spread)],
      ['Equation says', (s) => format(s.cells_spread)],
    ] : [['⟨x²⟩', (s) => format(s.xx)], ['⟨y²⟩', (s) => format(s.yy)], ['Torque', (s) => format(s.turning)]];
    const value = (read) => live(app, () => (app.current ? read(app.frame.status) : '—'));
    $('statusbar').replaceChildren(...[
      ['Time', (s) => (s.time < 1 ? format(s.time) : clock(s.time))],
      ['Noise D', () => format(app.scene.noise.strength)],
      ...own,
      ['Time per second', () => (app.running && Number.isFinite(app.pace?.value) ? format(app.pace.value) : '—')],
      ['Frames/s', () => (app.running && Number.isFinite(app.viewer.fps) ? app.viewer.fps.toFixed(0) : '—')],
    ].map(([name, read]) => h('div', { class: 'statusbar__item' }, h('span', {}, name), h('strong', {}, value(read)))));
  };
  app.on('scene', build);
  app.on('system', build);
  build();
}

function toolbar(app) {
  const bar = $('toolbar');
  let buttons = [];
  const update = () => {
    $('overlayCanvas').classList.toggle('is-aiming', app.tool !== app.tools[0]);
    app.tools.forEach((tool, i) => tool && buttons[i].setAttribute('aria-pressed', String(tool === app.tool)));
  };
  const build = () => {
    app.useTools();
    buttons = app.tools.map((tool) => (tool ? h('button', {
      type: 'button', class: 'toolbar__tool', title: `${tool.label} (${tool.key.toUpperCase()})`, 'aria-label': tool.label, 'aria-keyshortcuts': tool.key,
      html: icon(tool.icon, 20), onclick: () => app.useTool(tool),
    }) : h('hr', {})));
    bar.replaceChildren(...buttons);
    bar.hidden = false;
    app.useTool(app.tool);
  };
  app.on('tool', update);
  app.on('tools', build);
  app.on('scene', () => {
    app.tool = app.tools[0];
    build();
  });
  build();
}

function overPicture(app) {
  const zoom = () => { $('zoomLabel').textContent = `${Math.round(100 * app.viewer.picture.zoomed)}%`; };
  app.on('view', zoom);

  // One graph can lie on the picture
  let card = null;
  const wide = matchMedia('(min-width: 1101px)');
  const cover = () => app.viewer.cover(card && wide.matches ? $('graphCard').offsetWidth + 16 : 0);
  const showGraph = () => {
    const spec = GRAPHS[app.scene.view.graph], box = $('graphCard');
    box.hidden = !spec;
    box.replaceChildren();
    card = null;
    if (spec) {
      const graph = spec.make();
      box.append(h('div', { class: 'graph-card__head' }, h('strong', {}, spec.label),
        h('button', { type: 'button', class: 'notice__close', 'aria-label': 'Close graph', onclick: () => app.change('view', 'graph', 'none') }, '×')), graph.element, ...[graphKey(spec, app.scene)].filter(Boolean));
      card = { refresh: () => fillGraph(spec, graph, app) };
      card.refresh();
    }
    cover();
  };
  wide.addEventListener('change', cover);
  app.on('graph', showGraph);
  app.on('scene', showGraph);
  app.on('refresh', () => card?.refresh());

  // What is under the pointer
  const describe = (p) => {
    const box = $('hoverCard'), show = !!p?.inside && app.current && !$('overlayCanvas').classList.contains('is-dragging');
    box.hidden = !show;
    if (!show) return;
    const [title, rows] = app.viewer.picture.describe(p);
    box.replaceChildren(h('div', { class: 'hover-card__title' }, title), ...rows.map(([name, value]) => h('div', {}, `${name} `, h('strong', {}, value))));
    const { width, height } = app.viewer;
    box.style.left = `${p.sx + 18 + box.offsetWidth > width ? p.sx - 14 - box.offsetWidth : p.sx + 18}px`;
    box.style.top = `${Math.min(height - box.offsetHeight - 8, p.sy + 18)}px`;
  };
  app.on('hover', describe);
  app.on('refresh', () => describe(app.viewer.pointer && app.viewer.look(app.viewer.pointer.sx, app.viewer.pointer.sy)));
}

function keys(app) {
  addEventListener('keydown', (event) => {
    if (event.target.closest('input, select, textarea')) return;
    const command = event.metaKey || event.ctrlKey;
    if (command && event.key.toLowerCase() === 'z' && !event.shiftKey) {
      event.preventDefault();
      app.dropBump();
      return;
    }
    if (command || event.altKey) return;
    const actions = {
      ' ': () => app.toggle(),
      '.': () => app.step(),
      0: () => app.viewer.fit(),
      '+': () => app.viewer.zoom(1.2),
      '=': () => app.viewer.zoom(1.2),
      '-': () => app.viewer.zoom(1 / 1.2),
      u: () => app.dropBump(),
      r: () => app.reset(),
      // One thing at a time: what a tool has begun, an open drawer, the tool
      Escape: () => app.tool.cancel?.() || app.sidebar.closeDrawer() || app.useTool(app.tools[0]),
    };
    const tool = app.tools.find((t) => t?.key === event.key.toLowerCase());
    const action = actions[event.key] ?? (tool && (() => app.useTool(tool)));
    if (!action || (event.key === ' ' && event.target.closest('button'))) return;
    event.preventDefault();
    action();
    app.viewer.invalidate();
  });
}

try {
  const app = start();
  await app.engine.ready;
  await app.openExample(new URL(location.href).searchParams.get('example'));
} catch (error) {
  console.error(error);
  const box = $('notice');
  box.hidden = false;
  box.classList.add('is-problem');
  box.textContent = `The page could not start. ${error.message}`;
}
