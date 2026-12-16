import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OfficeReviews } from '../plugins/codex-office/reviews.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'office-review-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  let time = 1700000000000;
  const directory = join(root, 'history');
  const open = (key = 'private-chat') => new OfficeReviews({ directory, key, now: () => time });
  const state = { active: false, project: 'Secret project', agents: ['Axel', 'Bea', 'Chen'].map(name =>
    ({ name, id: name + '-thread', turnId: 'private-turn', status: 'complete', task: 'Secret task' })) };
  return { reviews: open(), state, open, directory, tick: ms => { time += ms; } };
}

function watchUntilLastLine(reviews, state, scene, tick) {
  for (let elapsed = 5000; elapsed < scene.endsAt - scene.startsAt; elapsed += 5000) {
    tick(5000);
    assert.equal(reviews.snapshot(state).checkIn.id, scene.id);
  }
  tick((scene.endsAt - scene.startsAt - 1) % 5000);
}

function waitForSupport(reviews, state, tick) {
  for (let second = 0; second < 30; second++) {
    assert.equal(reviews.snapshot(state).checkIn, null);
    tick(1000);
  }
  const scene = reviews.snapshot(state).checkIn;
  assert.equal(scene?.kind, 'support');
  return scene;
}

function finish(reviews, state, scene, tick) {
  watchUntilLastLine(reviews, state, scene, tick);
  tick(1);
  return reviews.snapshot(state);
}

test('no synthetic grades, no storage before a real review, and no mutations to the feed', t => {
  const { state, reviews, directory } = fixture(t);
  const original = structuredClone(state);
  for (const agent of reviews.snapshot(state).agents) {
    assert.equal(agent.reviewCount, 0);
    assert.equal(agent.usefulness, 0);
    assert.equal(agent.mood, 'neutral');
    assert.equal(agent.peerAverage, null);
    assert.equal(agent.lastVerdict, null);
    assert.equal(agent.warning, null);
  }
  assert.throws(() => statSync(directory), { code: 'ENOENT' });
  assert.deepEqual(state, original);
});

test('one explicit grade per employee and turn, persistent and isolated by chat', t => {
  const { state, reviews, open, directory } = fixture(t);
  const result = reviews.grade(state, 'axel', 'excellent', 'No private details');
  assert.deepEqual(result, { name: 'Axel', grade: 'excellent', delta: 2, usefulness: 2, reviewCount: 1, duplicate: false });
  const resumed = open();
  assert.deepEqual(resumed.grade(state, 'Axel-thread', 'excellent'), { ...result, duplicate: true });
  assert.throws(() => resumed.grade(state, 'Axel', 'bad', 'Problem', 'Fix'), /different grade/);
  const latest = resumed.snapshot(state).agents[0].lastVerdict;
  assert.equal(latest.turnId, 'private-turn');
  assert.equal(latest.verdict, 'excellent');
  assert.equal(latest.delta, 2);
  assert.ok(latest.id && latest.at && latest.text);
  assert.equal(resumed.grade(state, 'Bea', 'adequate').usefulness, 1);
  state.agents[0].turnId = 'new-turn';
  assert.equal(resumed.grade(state, 'Axel', 'bad', 'Wrong color', 'Fix color').usefulness, 1);
  const agent = open().snapshot(state).agents[0];
  assert.equal(agent.reviewCount, 2);
  assert.notEqual(agent.lastVerdict.id, latest.id);
  assert.equal(agent.warning.level, 'final_warning');
  assert.equal(open('another chat').snapshot(state).agents[0].reviewCount, 0);
  const [file] = readdirSync(directory);
  assert.match(file, /^[a-f0-9]{64}\.json$/);
  const path = join(directory, file);
  assert.doesNotMatch(readFileSync(path, 'utf8'), /Axel|Bea|Secret|private|new-turn/i);
  if (process.platform !== 'win32') {
    assert.equal(statSync(directory).mode & 0o077, 0);
    assert.equal(statSync(path).mode & 0o077, 0);
  }
});

test('reject invalid, unassessable and ambiguous reviews', t => {
  const { state, reviews } = fixture(t);
  for (const status of ['working', 'idle', 'failed']) {
    state.agents[0].status = status;
    assert.throws(() => reviews.grade(state, 'Axel', 'adequate'), /completed/);
  }
  state.agents[0].status = 'complete';
  state.agents[0].turnId = null;
  assert.throws(() => reviews.grade(state, 'Axel', 'adequate'), /completed/);
  assert.throws(() => reviews.grade(state, 'Bea', 'toString'), /grade/);
  assert.throws(() => reviews.grade(state, 'Bea', 'changes', 'Reason', ' '), /reason/);
  assert.throws(() => reviews.grade(state, 'Bea', 'bad', '', 'Fix'), /reason/);
  assert.throws(() => reviews.grade(state, 'Bea', 'adequate', '', '', { corrected: true }), /fix/);
  assert.throws(() => reviews.grade(state, 'Unknown', 'adequate'), /unique/);
  state.agents[0].name = 'bea';
  assert.throws(() => reviews.grade(state, 'Bea', 'adequate'), /unique/);
  assert.equal(reviews.grade(state, 'Bea-thread', 'adequate').reviewCount, 1);
});

test('peer comparisons give each reviewed peer equal weight, with a neutral 0.1 boundary', t => {
  const { state, reviews } = fixture(t);
  reviews.grade(state, 'Axel', 'adequate');
  for (let i = 0; i < 10; i++) {
    state.agents[1].turnId = String(i);
    reviews.grade(state, 'Bea', i ? 'adequate' : 'excellent');
  }
  const [a, b, c] = reviews.snapshot(state).agents;
  assert.equal(a.peerAverage, 1.1);
  assert.equal(a.mood, 'neutral');
  assert.equal(b.mood, 'neutral');
  assert.equal(c.mood, 'neutral');
  assert.equal(c.peerAverage, 1.05);
  reviews.grade(state, 'Chen', 'excellent');
  const updated = reviews.snapshot(state).agents;
  assert.equal(updated[0].peerAverage, 1.55);
  assert.equal(updated[0].mood, 'sad');
  assert.equal(updated[2].mood, 'happy');
});

test('warnings survive interruption and restart until both are idle and a full review finishes', t => {
  const { state, reviews, tick, open } = fixture(t);
  const problem = ['Missing a test.', 'Cover a new case.'];
  assert.equal(reviews.grade(state, 'Axel', 'changes', ...problem).delta, 0);
  assert.equal(reviews.snapshot(state).checkIn, null);
  tick(20_000);
  assert.equal(reviews.snapshot({ ...state, active: true }).checkIn, null);
  const first = reviews.snapshot(state).checkIn;
  assert.ok(first);
  state.agents[0].status = 'working';
  assert.equal(reviews.snapshot(state).checkIn, null);
  tick(30_000);
  state.agents[0].status = 'complete';
  state.agents[0].turnId = 'next';
  reviews.grade(state, 'Axel', 'excellent');
  const resumed = open();
  assert.deepEqual(resumed.snapshot(state).agents[0].warning, {
    level: 'warning', reason: problem[0], nextStep: problem[1], corrected: false,
  });
  tick(20_000);
  const scene = resumed.snapshot(state).checkIn;
  assert.notEqual(scene.id, first.id);
  assert.equal(scene.employeeId, 'Axel-thread');
  assert.equal(scene.talkAt - scene.startsAt, 9000);
  assert.equal(scene.endsAt - scene.talkAt, scene.lines.length * 3400);
  assert.ok(scene.lines.some(line => line.speaker === scene.employeeId));
  for (const text of problem) assert.ok(scene.lines.some(line => line.text === text));
  watchUntilLastLine(resumed, state, scene, tick);
  assert.equal(resumed.snapshot(state).checkIn.id, scene.id);
  tick(1);
  assert.equal(resumed.snapshot(state).checkIn, null);
  const agent = open().snapshot(state).agents[0];
  assert.equal(agent.checkInCount, 1);
  assert.equal(agent.warning, null);
  assert.equal(agent.employment, 'linked');
  assert.equal(agent.reviewCount, 2);
  assert.equal(agent.usefulness, 2);
});

test('explicit correction keeps the badge until acknowledged, and poor work never dismisses a native agent', t => {
  const { state, reviews, tick, open } = fixture(t);
  for (const turn of ['first', 'second']) {
    state.agents[0].turnId = turn;
    reviews.grade(state, 'Axel', 'bad', 'Poor fit.', 'Resize.');
  }
  tick(20_000);
  const meeting = reviews.snapshot(state).checkIn;
  assert.equal(meeting.dismiss, false);
  assert.equal(meeting.comparison.badJobs, 2);
  state.agents[0].turnId = 'third';
  reviews.grade(state, 'Axel', 'adequate', '', '', { corrected: true });
  const resumed = open();
  assert.equal(resumed.snapshot(state).agents[0].warning.corrected, true);
  tick(20_000);
  const scene = resumed.snapshot(state).checkIn;
  assert.equal(scene.comparison.resolution, 'fixed');
  assert.equal(scene.comparison.badJobs, 1);
  watchUntilLastLine(resumed, state, scene, tick);
  tick(1);
  assert.equal(resumed.snapshot(state).agents[0].warning, null);
});

test('only visible polls advance a meeting, which restarts after a viewer absence', t => {
  const { state, reviews, tick } = fixture(t);
  const passive = () => reviews.snapshot(state, { advance: false });
  reviews.grade(state, 'Bea', 'changes', 'Low contrast.', 'Use dark ink.');
  tick(20_000);
  assert.equal(passive().checkIn, null);
  const scene = reviews.snapshot(state).checkIn;
  for (let i = 0; i < 7; i++) {
    tick(4000);
    assert.equal(passive().checkIn.id, scene.id);
  }
  const resumed = reviews.snapshot(state);
  assert.notEqual(resumed.checkIn.id, scene.id);
  assert.ok(resumed.agents[1].warning);
  assert.equal(resumed.agents[1].checkInCount, 0);
  tick(8000);
  assert.equal(reviews.snapshot(state).checkIn.id, resumed.checkIn.id);
  tick(8001);
  assert.notEqual(reviews.snapshot(state).checkIn.id, resumed.checkIn.id);
});

test('broken storage cannot crash snapshots or silently discard existing history', t => {
  const { state, reviews, directory, open } = fixture(t);
  reviews.grade(state, 'Bea', 'excellent');
  const path = join(directory, readdirSync(directory)[0]);
  writeFileSync(path, '{corrupt');
  const resumed = open();
  assert.match(resumed.snapshot(state).reviewError, /unavailable/);
  assert.throws(() => resumed.grade(state, 'Chen', 'excellent'), /unavailable/);
  assert.equal(readFileSync(path, 'utf8'), '{corrupt');
  rmSync(directory, { recursive: true });
  writeFileSync(directory, 'Not a directory');
  assert.throws(() => reviews.grade(state, 'Chen', 'excellent'), /unavailable/);
  assert.equal(reviews.snapshot(state).agents[2].reviewCount, 0);
});

test('a friendly check-in changes only the face for three minutes, including across restart', t => {
  const { state, reviews, open, tick } = fixture(t);
  reviews.grade(state, 'Axel', 'adequate');
  reviews.grade(state, 'Bea', 'excellent');
  const before = reviews.snapshot(state).agents[0];
  assert.equal(before.mood, 'sad');
  assert.equal(before.warning, null);
  const scene = waitForSupport(reviews, state, tick);
  assert.equal(scene.employeeId, before.id);
  assert.equal(scene.dismiss, false);
  assert.equal(scene.comparison.peerAverage, 2);
  assert.ok(scene.lines.some(line => line.speaker === before.id));
  assert.ok(scene.lines.some(line => line.speaker === 'codex'));
  const after = finish(reviews, state, scene, tick);
  assert.equal(after.checkIn, null);
  const expected = { ...before, mood: 'happy', cheeredUntil: scene.endsAt + 180_000 };
  assert.deepEqual(after.agents[0], expected);
  const resumed = open();
  tick(179_999);
  assert.deepEqual(resumed.snapshot(state).agents[0], expected);
  tick(1);
  assert.deepEqual(resumed.snapshot(state).agents[0], before);
  for (let second = 0; second < 120; second++) {
    tick(1000);
    assert.equal(resumed.snapshot(state).checkIn, null);
  }
  assert.equal(open('different-chat').snapshot(state).agents[0].cheeredUntil, null);
});

test('warning takes priority, cheers a sad guest, and leaves actual review data alone', t => {
  const { state, reviews, tick } = fixture(t);
  reviews.grade(state, 'Axel', 'adequate');
  reviews.grade(state, 'Bea', 'excellent');
  state.agents[1].turnId = 'update';
  reviews.grade(state, 'Bea', 'changes', 'Focus moved.', 'Restore it.');
  reviews.grade(state, 'Chen', 'excellent');
  tick(20_000);
  const { checkIn, agents } = reviews.snapshot(state);
  assert.equal(agents[0].mood, 'sad');
  assert.equal(checkIn.kind, 'warning');
  assert.equal(checkIn.employeeId, agents[1].id);
  const guest = finish(reviews, state, checkIn, tick).agents[1];
  assert.equal(guest.warning, null);
  assert.equal(guest.checkInCount, 1);
  assert.equal(guest.performanceMood, 'sad');
  assert.equal(guest.mood, 'happy');
  assert.equal(guest.cheeredUntil, checkIn.endsAt + 180_000);
  assert.equal(guest.reviewCount, 2);
  assert.equal(guest.usefulness, 2);
  assert.deepEqual(guest.lastVerdict, agents[1].lastVerdict);
  state.agents[1].turnId = 'revision';
  reviews.grade(state, 'Bea', 'adequate');
  assert.equal(reviews.snapshot(state).agents[1].cheeredUntil, null);
});

test('quiet time and encouragement are interrupted by work, offline gaps and hidden polls', t => {
  const { state, reviews, tick } = fixture(t);
  reviews.grade(state, 'Axel', 'adequate');
  reviews.grade(state, 'Bea', 'excellent');
  const passive = () => reviews.snapshot(state, { advance: false });
  reviews.snapshot(state);
  for (let n = 0; n < 40; n++) {
    tick(1000);
    assert.equal(passive().checkIn, null);
  }
  const first = waitForSupport(reviews, state, tick);
  for (let n = 0; n < 30; n++) {
    tick(1000);
    assert.equal(passive().checkIn?.id, first.id);
  }
  assert.equal(reviews.snapshot(state).agents[0].cheeredUntil, null);
  const resumed = waitForSupport(reviews, state, tick);
  assert.notEqual(resumed.id, first.id);
  state.agents[1].status = 'working';
  assert.equal(reviews.snapshot(state).checkIn, null);
  state.agents[1].status = 'complete';
  waitForSupport(reviews, state, tick);
  state.active = true;
  assert.equal(reviews.snapshot(state).checkIn, null);
  state.active = false;
  waitForSupport(reviews, state, tick);
  state.agents[0].turnId = 'fast-new-task';
  assert.equal(reviews.snapshot(state).checkIn, null);
  assert.equal(reviews.snapshot(state).agents[0].mood, 'sad');
});

test('support rotates through sad guests, remembers prior visits, and uses each personality', t => {
  const { state, reviews, tick, open } = fixture(t);
  state.agents[0].avatar = 0;
  state.agents[1].avatar = 8192;
  reviews.grade(state, 'Axel', 'adequate');
  reviews.grade(state, 'Bea', 'adequate');
  reviews.grade(state, 'Chen', 'excellent');
  const first = waitForSupport(reviews, state, tick);
  assert.equal(first.employeeId, state.agents[0].id);
  assert.ok(first.lines.some(line => /espresso/i.test(line.text)));
  finish(reviews, state, first, tick);
  tick(16 * 60_000);
  const resumed = open();
  const second = waitForSupport(resumed, state, tick);
  assert.equal(second.employeeId, state.agents[1].id);
  assert.ok(second.lines.some(line => /overachieved/i.test(line.text)));
  finish(resumed, state, second, tick);
  assert.equal(waitForSupport(resumed, state, tick).employeeId, first.employeeId);
});
