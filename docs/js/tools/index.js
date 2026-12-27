// The tools, in the order of the toolbar. Which there are depends on the scene.
//
// A tool is an object with
//   id, icon, label, key         how it appears in the toolbar, and its key on the keyboard
//   help                         what to do with it, shown while it is in use
//   click(p)                     the pointer went down and up in one place
//   start(p), drag(p), end(p)    optional; start returns true if the tool takes the drag, otherwise the picture moves
//   cancel()                     optional; returns true if there was something to give up
//   paint(ink, viewer)           optional; draws on the picture
// p has the place on screen (sx, sy) and in the picture (x, y).

const round = (x) => Number(x.toPrecision(3));
const look = () => ({ id: 'look', icon: 'look', label: 'Look around', key: 'v' });

/** A vertical line at the pointer, for tools that ask for a place on a line */
function rule(ink, viewer, colour) {
  const { pointer, picture } = viewer;
  if (!pointer?.inside || !picture.bands) return;
  const all = Object.values(picture.bands);
  ink.beginPath();
  ink.moveTo(pointer.sx, all[0][0]);
  ink.lineTo(pointer.sx, all.at(-1)[1]);
  ink.strokeStyle = colour;
  ink.lineWidth = 1.5;
  ink.setLineDash([5, 4]);
  ink.stroke();
  ink.setLineDash([]);
}

/** Lift the landscape at one place, or press it down. */
function reshape(app) {
  let from = null, bump = null;
  const stop = () => {
    const busy = bump !== null;
    if (busy) app.dropBump();
    from = bump = null;
    return busy;
  };
  return {
    id: 'reshape', icon: 'reshape', label: 'Reshape the landscape', key: 'b', help: 'Take the landscape and drag it up or down. The width of the hill or valley is set on the Landscape tab, and U takes back the last one.',
    start(p) {
      from = p;
      return true;
    },
    drag(p) {
      if (!from) return;
      const height = (from.sy - p.sy) * app.viewer.picture.perPixel;
      bump = [round(from.x), app.scene.hand.width, round(height)];
      app.shapeBump(bump, true);
    },
    end() {
      if (bump) app.shapeBump(bump, false);
      from = bump = null;
    },
    cancel: stop,
    paint(ink, viewer) {
      const { pointer, picture, theme } = viewer, p = from ?? pointer;
      if (!p?.inside || !picture.bands) return;
      const w = picture.X(p.x + app.scene.hand.width) - picture.X(p.x), [y0, y1] = picture.bands.landscape;
      ink.fillStyle = theme.ink(0.08);
      ink.fillRect(p.sx - w, y0, 2 * w, y1 - y0);
    },
  };
}

const startHere = (app) => ({
  id: 'start', icon: 'start', label: 'Start here', key: 's', help: 'Click where all beads should start. The run begins again.',
  click(p) { app.put({ 'system.start': 'point', 'system.place': round(p.x), ...(app.scene.system.space === 'plane' ? { 'system.placeY': round(p.y) } : {}) }); },
  paint(ink, viewer) { if (app.scene.system.space === 'line') rule(ink, viewer, viewer.theme.ink(0.7)); },
});

const target = (app) => ({
  id: 'target', icon: 'target', label: 'Put the target here', key: 't', help: 'Click where the target should be. The run begins again.',
  click(p) {
    const { system: s, target: t } = app.scene;
    if (s.space === 'plane') return app.put({ 'target.where': 'right', 'target.x': round(p.x), 'target.y': round(p.y) });
    const side = p.x < s.place ? 'left' : 'right';
    app.put({ 'target.where': t.where === 'both' ? 'both' : side, [`target.${side}`]: round(p.x) });
  },
  paint(ink, viewer) { if (app.scene.system.space === 'line') rule(ink, viewer, viewer.theme.target(1)); },
});

/** Hold the trap. It follows the pointer as long as the button is down. */
const hold = (app) => ({
  id: 'hold', icon: 'hold', label: 'Drag the trap', key: 'h', help: 'Take the trap and drag it to the side, slowly or fast. The status bar says how much work you do.',
  click(p) { app.hold(p.x); },
  start(p) {
    app.hold(p.x);
    return true;
  },
  drag(p) { app.hold(p.x); },
  end() {},
});

export function makeTools(app) {
  const { system: { space }, drive } = app.scene;
  if (space === 'space') return [look(app)];
  if (space === 'plane') return [look(app), null, startHere(app), target(app)];
  if (drive.kind === 'hand') return [look(app), null, hold(app)];
  if (drive.kind === 'bit' || drive.kind === 'trap') return [look(app)];
  return [look(app), null, reshape(app), startHere(app), ...(drive.kind === 'none' ? [target(app)] : [])];
}
