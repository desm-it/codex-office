import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FloorFeed } from '../plugins/codex-office/viewer/feed.mjs';
import { OfficeMotion, checkInChair } from '../plugins/codex-office/viewer/game-model.mjs';

const start = 1_800_000_000_000;
const worker = (id = 'a') => ({ id, name: id === 'a' ? 'Riley' : 'Quinn', role: 'Engineer',
  task: 'Check the route', status: 'idle', turnId: id + '1' });
const verdict = (p, value) => ({ id: 'grade-' + p.turnId, type: 'verdict', employeeId: p.id,
  turnId: p.turnId, verdict: value, at: start, text: 'Nailed it!' });

function floor(agents, compact = false) {
  const feed = new FloorFeed();
  const motion = new OfficeMotion(compact);
  const state = { session: 'local', active: false, agents };
  const observations = [];
  let snapshot, elapsed = 0;
  // Match the viewer's one-second feed polls, with motion in between them.
  function run(seconds) {
    for (const end = elapsed + seconds * 1000; elapsed < end; elapsed += 25) {
      const now = start + elapsed;
      if (elapsed % 1000 === 0) {
        snapshot = feed.read(state, now);
        motion.sync(snapshot, snapshot.employees);
      }
      motion.tick(.025, now);
      const cue = motion.speech.show(now, new Set(['codex', ...motion.actors.keys()])).get('codex')?.cue;
      observations.push({ action: motion.lead.action, cell: motion.lead.cell, cue, briefing: motion.briefingSpeech?.line,
        review: motion.reviewVisit?.employeeId, printing: [...motion.actors.values()].filter(a => a.action === 'printing').map(a => a.id),
        printed: snapshot.employees.filter(a => a.printed).map(a => a.id),
        employee: motion.actors.get('a')?.action, dialogue: motion.checkInLine });
    }
    return snapshot;
  }
  return { motion, state, observations, run };
}

for (const compact of [false, true]) {
  const layout = compact ? 'compact' : 'wide';
  test(layout + ' office briefs existing staff once per turn or changed brief', () => {
    const p = worker();
    const { state, motion, observations, run } = floor([p], compact);
    state.usage = { usedPercent: 18, windowDurationMins: 300, resetsAt: 123 };
    assert.deepEqual(run(1).usage, state.usage);
    p.status = 'working';
    p.turnId = 'a2';
    state.active = true;
    const s = run(6);
    assert.ok(s.checklist.tasks[0].title.includes(p.name));
    assert.ok(observations.some(row => row.briefing));
    const visit = observations.find(row => row.briefing);
    assert.deepEqual(visit.cell, motion.layout.desks[0].visit);
    p.assignmentId = 'first-label';
    p.task = 'Read the new file';
    observations.length = 0;
    run(6);
    assert.ok(!observations.some(row => row.action === 'Briefing'));
    p.assignmentId = 'next-label';
    p.task = 'Test the new route';
    run(6);
    assert.ok(observations.some(row => row.briefing === p.task));
    assert.equal(motion.visit, null);
  });

  test(layout + ' new hire who finishes between polls enters, prints, gets a desk verdict and leaves no copy', () => {
    const { state, observations, run, motion } = floor([], compact);
    run(1);
    const p = { ...worker(), status: 'complete', startedAt: start + 500 };
    p.lastVerdict = verdict(p, 'excellent');
    state.agents.push(p);
    const done = run(25);
    const welcome = observations.findIndex(row => row.briefing === 'Welcome! This way.');
    const print = observations.findIndex(row => row.printing.includes(p.id));
    const review = observations.findIndex(row => row.review === p.id && row.printed.includes(p.id));
    const grade = observations.findIndex(row => row.cue === 'excellent');
    assert.ok(welcome >= 0 && print > welcome && review > print && grade > review);
    assert.deepEqual(observations[grade].cell, motion.layout.desks[0].visit);
    assert.equal(done.employees[0].printed, undefined);
    assert.equal(done.reviewVisit, undefined);
    assert.equal(motion.speech.shownReviews.size, 1);
  });

  test(layout + ' warning stays visible through a face-to-face check-in then clears with the server', () => {
    const p = { ...worker(), status: 'complete', warning: { reason: 'Missing test', nextStep: 'Check focus' },
      employment: 'at_risk', usefulness: -1, reviewCount: 1, mood: 'sad', peerAverage: 1 };
    const { state, motion, run, observations } = floor([p], compact);
    const s = run(1);
    assert.equal(s.employees[0].peerAverage, 1);
    assert.equal(s.employees[0].employment, 'at_risk');
    state.checkIn = { id: 'meeting', employeeId: p.id, startsAt: start + 1000, talkAt: start + 10000,
      endsAt: start + 16800, lines: [{ speaker: 'codex', text: 'Missing test' }, { speaker: p.id, text: 'Taking notes.' }] };
    run(15);
    const actor = motion.actors.get(p.id);
    assert.equal(actor.person.employment, 'at_risk');
    assert.equal(actor.action, 'checkin-seated');
    assert.deepEqual(actor.cell, checkInChair(motion.layout));
    assert.deepEqual([motion.lead.direction, actor.direction], ['east', 'west']);
    assert.ok(observations.some(row => row.dialogue?.id === 'codex'));
    assert.ok(observations.some(row => row.dialogue?.id === p.id));
    state.checkIn = null;
    p.warning = null;
    run(1);
    assert.equal(motion.checkIn, null);
    assert.equal(actor.person.employment, 'linked');
  });
}

test('simultaneous jobs share one printer, decline stale grades and allow late feedback without reprinting', () => {
  const agents = [worker(), worker('b')];
  for (const p of agents) {
    p.status = 'complete';
    p.lastVerdict = verdict(p, 'adequate');
  }
  const { observations, run } = floor(agents);
  run(2);
  assert.ok(observations.every(row => !row.review && !row.printing.length && !row.cue));
  for (const p of agents) p.turnId += '-next';
  run(20);
  assert.ok(observations.every(row => row.printing.length <= 1 && row.cue !== 'adequate'));
  assert.deepEqual(new Set(observations.flatMap(row => row.printing)), new Set(['a', 'b']));
  assert.deepEqual(new Set(observations.map(row => row.review).filter(Boolean)), new Set(['a', 'b']));
  agents[1].lastVerdict = verdict(agents[1], 'changes');
  observations.length = 0;
  run(10);
  assert.ok(observations.every(row => !row.printed.length && !row.printing.length));
  assert.ok(observations.some(row => row.review === 'b' && row.cue === 'changes'));
});

test('reduced motion releases the arrival queue so later performance reviews can start', () => {
  const feed = new FloorFeed();
  const motion = new OfficeMotion(false);
  const state = { session: 'local', agents: [] };
  motion.sync(feed.read(state, start), []);
  state.agents.push({ ...worker(), status: 'working' });
  const scene = feed.read(state, start + 1000);
  motion.sync(scene, scene.employees);
  motion.tick(.025, start + 1000, true);
  assert.equal(motion.arrivalQueue.length, 0);
  assert.equal(motion.escort, null);
  assert.deepEqual(motion.actors.get('a').cell, motion.layout.desks[0].chair);
});
