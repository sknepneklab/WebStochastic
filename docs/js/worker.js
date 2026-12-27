// Owns the engine. The page sends commands and gets frames back.
//
// Only one frame at a time is on its way. While the page draws it, the worker already works on the next one, but it waits
// before it gets farther ahead than one frame.

import createWebStochastic from '../engine/webstochastic.mjs';
import { apply, make, reach } from './build.js';
import { hasTarget, isStaged } from './scene.js';

const LONGEST_FRAME = 40;          // ms of work before a frame is sent, whatever the speed says
const CHUNK = 10;                  // ms of work before the worker looks for commands
const ARROWS = 8;                  // cells between two arrows of the current, in a plane

const { Engine } = await createWebStochastic();
let engine = null;
let scene = null;
let running = false;
let waiting = false;               // a frame is on its way to the page
let scheduled = false;
let msPerTick = 1;
let systemNumber = 0;
let sent = 0;                      // number of the system whose cells and theory the page has
let done = 0, busy = 0;            // ticks and ms since the last frame

// Timers of a browser have pauses of 4 ms. Messages to oneself have none.
const bell = new MessageChannel();
bell.port1.onmessage = () => {
  scheduled = false;
  tick();
};
function schedule() {
  if (scheduled || !running) return;
  scheduled = true;
  bell.port2.postMessage(0);
}

/** Whether there is nothing left to wait for */
const over = (status) => (hasTarget(scene) && status.alive === 0) || (isStaged(scene) && status.stage === 4);

function sendFrame(extra = {}) {
  if (!engine) return;
  const { space } = scene.system, status = engine.status(), first = sent !== systemNumber, positions = engine.positions();
  if (running && limits && positions.some((x) => x < limits.from || x > limits.to)) {
    running = false;
    extra = { stopped: 'Some beads are now very far away, where the landscape is not known any more. The run ends here.', ...extra };
  }
  const frame = {
    type: 'frame', system: systemNumber, space, running, status, positions, density: engine.density(),
    paths: engine.paths(), arrivals: engine.arrivals(), ...extra,
  };
  if (first) Object.assign(frame, { edges: engine.edges(), theory: engine.theory() });
  if (isStaged(scene)) Object.assign(frame, { work: engine.work(), runs: engine.runs() });
  if (space === 'plane' && scene.view.arrows) frame.current = engine.current(ARROWS);
  sent = systemNumber;
  waiting = true;
  done = busy = 0;
  postMessage(frame, [frame.positions, frame.density, frame.paths, frame.arrivals].map((a) => a.buffer));
}

function tick() {
  if (!running) return;
  const wanted = scene.method.speed;
  if (done >= wanted || (busy >= LONGEST_FRAME && !waiting)) {
    if (waiting) return;                                                        // 'drawn' wakes it up again
    sendFrame();
    schedule();
    return;
  }
  const n = Math.max(1, Math.min(wanted - done, Math.floor(CHUNK / msPerTick))), before = performance.now(), made = engine.run(n), ms = performance.now() - before;
  busy += ms;
  done += made;
  if (made > 0) msPerTick = 0.7 * msPerTick + (0.3 * ms) / made;
  if (made < n) {
    running = false;
    sendFrame({ stopped: engine.message() || 'The beads could not go on.' });
    return;
  }
  if (over(engine.status())) {
    running = false;
    sendFrame({ finished: true });
    return;
  }
  schedule();
}

/** Where beads may go, or null if there is no limit */
let limits = null;
const measure = () => {
  const known = scene.system.space === 'line' ? reach(scene) : { all: true };
  limits = known.all ? null : known;
};
const follow = () => engine.follow(Math.max(1, Math.ceil(scene.method.speed / 6)));

const commands = {
  create({ scene: next }) {
    // Try it with a new engine; if it fails, the beads on screen stay.
    const e = new Engine();
    try {
      make(e, next);
    } catch (error) {
      e.delete();
      throw error;
    }
    engine?.delete();
    engine = e;
    scene = next;
    systemNumber++;
    running = false;
    msPerTick = 1;
    measure();
    follow();
  },
  settings({ scene: next }) {
    apply(engine, next);
    scene = next;
    measure();
    follow();
  },
  /** What only the picture or the worker needs to know */
  show({ view, method: { speed } }) {
    scene = { ...scene, view, method: { ...scene.method, speed } };
    follow();
  },
  run() { running = !over(engine.status()); },
  pause() { running = false; },
  step({ ticks }) {
    running = false;
    if (engine.run(ticks) < ticks) throw new Error(engine.message() || 'The beads could not go on.');
  },
  /** Where the hand holds the trap */
  hand({ place }) { engine.hand(place); },
  /** Mean time and side of the first arrival for other values of one setting, without any bead: [[time, right], ...] */
  curve({ scene: base, path, values }) {
    const [group, key] = path.split('.'), e = new Engine();
    try {
      return values.map((value) => {
        try {
          make(e, { ...base, system: { ...base.system, beads: 1 }, [group]: { ...base[group], [key]: value, ...(path === 'system.place' ? { beads: 1 } : {}) } });
        } catch { return [NaN, NaN]; }
        const { time, right } = e.theory();
        return [time, right];
      });
    } finally { e.delete(); }
  },
};

onmessage = ({ data }) => {
  if (data.type === 'drawn') {
    waiting = false;
    schedule();
    return;
  }
  const reply = { type: 'reply', id: data.id };
  try {
    reply.value = commands[data.type](data.payload ?? {});
  } catch (error) {
    reply.error = error.message || String(error);
  }
  if (data.type !== 'curve' && data.type !== 'hand') sendFrame();               // first, so the page has seen the result when the command is done
  postMessage(reply);
  schedule();
};

postMessage({ type: 'ready' });
