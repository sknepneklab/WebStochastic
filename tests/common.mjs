// Beads for the tests, made from scenes in the same way as on the page.

import createWebStochastic from '../docs/engine/webstochastic.mjs';
import { apply, check, make } from '../docs/js/build.js';
import { FORMAT, VERSION, readScene, useSpace } from '../docs/js/scene.js';

const { Engine } = await createWebStochastic();
export { apply, check };

/** A scene from a few settings: { 'noise.strength': 1, ... } on top of another scene */
export function sceneOf(set = {}, base = {}) {
  const scene = readScene({ format: FORMAT, version: VERSION, ...base });
  if (set['system.space'] && set['system.space'] !== scene.system.space) useSpace(scene, set['system.space']);
  for (const [path, value] of Object.entries(set)) {
    const [group, key] = path.split('.');
    if (key) scene[group][key] = value;
    else scene[group] = value;
  }
  return readScene(scene);
}

export function engineOf(scene) {
  const engine = new Engine();
  make(engine, scene);
  return engine;
}

export function runUntil(engine, time) {
  while (engine.status().time < time - 1e-9) if (!engine.run(1)) throw new Error(engine.message());
}

/** The worker of the page, without a page. send() answers like the page's engine client. Every frame counts as drawn.
 *  listen(f) calls f with every frame from now on. */
export async function startWorker(onFrame = () => {}) {
  const pending = new Map();
  let next = 1, frame = null, frames = 0, ready;
  const started = new Promise((resolve) => { ready = resolve; });
  globalThis.postMessage = (data) => {
    if (data.type === 'ready') ready();
    else if (data.type === 'frame') {
      frame = data;
      frames++;
      onFrame(data);
      setImmediate(() => onmessage({ data: { type: 'drawn' } }));
    } else {
      const { resolve, reject } = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) reject(new Error(data.error));
      else resolve(data.value);
    }
  };
  globalThis.onmessage = null;
  // Node empties the queue of a channel before it does anything else. A browser takes turns, and so does this one.
  globalThis.MessageChannel = class {
    port1 = { onmessage: null };
    port2 = { postMessage: (data) => setImmediate(() => this.port1.onmessage({ data })) };
  };
  await import('../docs/js/worker.js');
  await started;
  const send = (type, payload) => new Promise((resolve, reject) => {
    pending.set(next, { resolve, reject });
    onmessage({ data: { type, id: next++, payload: structuredClone(payload) } });
  });
  const until = async (condition, seconds = 40) => {
    for (const start = performance.now(); !condition(frame); await new Promise((r) => { setTimeout(r, 1); })) if (performance.now() - start > 1000 * seconds) throw new Error('this took too long');
    return frame;
  };
  return { send, until, listen(f) { onFrame = f; }, get frame() { return frame; }, get frames() { return frames; } };
}

let failed = 0, passed = 0;
export function ok(condition, what) {
  if (condition) passed++;
  else {
    failed++;
    console.log(`  FAILED ${what}`);
  }
}
export const near = (a, b, within, what) => ok(Math.abs(a - b) <= within, `${what}: ${a} instead of ${b}`);

/** groups: { name: function }. Runs those named on the command line, or all. */
export async function runGroups(groups) {
  const wanted = process.argv.slice(2);
  for (const [name, run] of Object.entries(groups)) {
    if (wanted.length && !wanted.includes(name)) continue;
    const before = failed;
    try { await run(); } catch (error) { ok(false, `${name}: ${error.stack || error}`); }
    console.log(`${failed === before ? 'ok     ' : 'FAILED '} ${name}`);
  }
  console.log(`${passed} checks passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
}
