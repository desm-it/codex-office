import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FloorFeed } from '../plugins/codex-office/viewer/feed.mjs';
import { OfficeMotion } from '../plugins/codex-office/viewer/game-model.mjs';

const start = 1_800_000_000_000;
const review = (employeeId, verdict = 'excellent', turnId = 'turn') => ({
  id: 'grade-' + employeeId, employeeId, at: start, turnId, verdict,
});
const employee = (id = 'sam') => ({
  id, name: id, role: 'Developer', status: 'complete', turnId: 'turn', lastVerdict: review(id),
});
const release = { id: 'release-1', employeeId: 'sam', turnId: 'turn', at: start };

function floor(agents, compact = false) {
  const feed = new FloorFeed();
  const motion = new OfficeMotion(compact);
  const state = { session: 'demo-session', active: false, agents };
  let now = start;
  function poll() {
    const snapshot = feed.read(state, now);
    motion.sync(snapshot, snapshot.employees);
    return snapshot;
  }
  function tick({ reduced = false, visible = true } = {}) {
    now += 25;
    motion.tick(.025, now, reduced, visible);
    motion.speech.show(now, new Set(['codex', ...motion.actors.keys()]), visible);
  }
  return { motion, state, feed, poll, tick };
}

test('a grade, terminal success or unrelated report cannot send anyone to the rack', () => {
  const cases = [
    [null, {}], [release, { lastVerdict: null }], [release, { status: 'working' }],
    [release, { status: 'failed' }], [release, { lastVerdict: review('sam', 'changes') }],
    [release, { lastVerdict: review('sam', 'bad') }], [release, { lastVerdict: review('other') }],
    [release, { lastVerdict: review('sam', 'excellent', 'earlier') }],
    [release, { lastVerdict: { ...review('sam'), at: null } }],
    [{ ...release, at: start - 1000 }, {}], [{ ...release, at: start + 6000 }, {}],
    [{ ...release, employeeId: 'other' }, {}], [{ ...release, turnId: 'previous' }, {}],
    [{ ...release, id: '' }, {}],
    [{ ...release, at: start - 130_000 }, { lastVerdict: { ...review('sam'), at: start - 140_000 } }],
  ];
  for (const [report, changes] of cases) {
    const { state, motion, poll, tick } = floor([{ ...employee(), detail: 'Deployment succeeded', ...changes }]);
    state.deployment = report;
    poll();
    tick();
    assert.equal(motion.deployment, null);
    assert.deepEqual(motion.deploymentQueue, []);
  }
});

for (const compact of [false, true]) {
  test((compact ? 'compact' : 'wide') + ' rack trip waits for both printouts and desk reviews and runs once', () => {
    const agents = ['sam', 'quinn'].map(id => ({ ...employee(id), status: 'working', lastVerdict: null }));
    const { motion, state, poll, tick, feed } = floor(agents, compact);
    poll();
    tick();
    state.deployment = { ...release, extra: 'PRIVATE' };
    for (const person of agents) {
      person.status = 'complete';
      person.lastVerdict = review(person.id, person.id === 'sam' ? 'adequate' : 'excellent');
    }
    const printed = new Set(), reviewed = new Set(), phases = [];
    for (let frame = 0; frame < 1600; frame++) {
      if (!(frame % 24)) assert.deepEqual(poll().deployments, [release]);
      tick();
      for (const actor of motion.actors.values()) if (actor.action === 'printing') printed.add(actor.id);
      if (motion.reviewVisit?.reviewing) reviewed.add(motion.reviewVisit.employeeId);
      const trip = motion.deployment;
      if (!trip) continue;
      assert.equal(feed.deliveries.size, 0);
      assert.equal(motion.verdictPending, false);
      assert.equal(printed.size, 2);
      assert.equal(reviewed.size, 2);
      assert.equal(trip.employeeId, 'sam');
      const actor = motion.actors.get(trip.employeeId);
      assert.equal(actor.action, 'deploy-' + trip.phase);
      if (['insert', 'deploy', 'success'].includes(trip.phase)) {
        assert.deepEqual(actor.cell, motion.layout.rackStop);
        assert.equal(actor.direction, 'north');
      }
      if (trip.phase !== phases.at(-1)) phases.push(trip.phase);
    }
    assert.deepEqual(phases, ['pickup', 'carry', 'insert', 'deploy', 'success', 'return']);
    assert.equal(motion.deployment, null);
    assert.deepEqual(motion.deploymentQueue, []);
  });
}

test('new assignments cancel waiting and active USB trips without disturbing the new task', () => {
  for (const waiting of [true, false]) {
    const worker = employee();
    const { state, motion, poll, tick } = floor([worker]);
    state.deployment = release;
    poll();
    if (waiting) tick({ visible: false });
    else for (let i = 0; i < 50; i++) tick();
    if (waiting) assert.equal(motion.deploymentQueue.length, 1);
    else assert.equal(motion.deployment.phase, 'carry');
    worker.turnId = 'next';
    worker.status = 'working';
    poll();
    for (let i = 0; i < 150; i++) tick();
    assert.equal(motion.deployment, null);
    assert.deepEqual(motion.deploymentQueue, []);
    assert.deepEqual(motion.actors.get(worker.id).cell, motion.layout.desks[0].chair);
    worker.status = 'complete';
    worker.lastVerdict = review('sam', 'excellent', 'next');
    assert.deepEqual(poll().deployments, []);
  }
});

test('a check-in takes priority over a queued deployment and can never dismiss the worker', () => {
  const p = { ...employee(), mood: 'happy', performanceMood: 'sad', cheeredUntil: start + 60_000 };
  const { motion, state, poll, tick } = floor([p]);
  state.deployment = release;
  state.checkIn = { id: 'support', kind: 'support', employeeId: p.id, startsAt: start, talkAt: start + 500,
    endsAt: start + 3900, dismiss: true, lines: [{ speaker: 'sam', text: 'Thank you!' }] };
  const snapshot = poll();
  assert.equal(snapshot.checkIn.dismiss, false);
  assert.equal(snapshot.employees[0].cheeredUntil, p.cheeredUntil);
  assert.equal(snapshot.employees[0].performanceMood, 'sad');
  for (let i = 0; i < 100; i++) tick();
  assert.equal(motion.checkInLine.id, p.id);
  assert.equal(motion.deployment, null);
  state.checkIn = null;
  poll();
  for (let i = 0; i < 240 && !motion.deployment; i++) tick();
  assert.equal(motion.deployment?.phase, 'pickup');
  assert.equal(motion.actors.get(p.id).leaving, false);
});

test('only visible pickup consumes a release across refresh, with no private work stored', t => {
  const storage = new Map();
  const previous = globalThis.window;
  globalThis.window = { sessionStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) } };
  t.after(() => previous === undefined ? delete globalThis.window : (globalThis.window = previous));
  const page = floor([employee()]);
  page.state.deployment = release;
  page.poll();
  page.tick({ visible: false });
  assert.equal(storage.size, 0);
  page.tick({ reduced: true });
  assert.equal(page.motion.deployment.phase, 'pickup');
  assert.deepEqual([...storage.values()], [JSON.stringify([release.id])]);
  const reload = floor([employee()]);
  reload.state.deployment = release;
  reload.poll();
  reload.tick();
  assert.equal(reload.motion.deployment, null);
});
