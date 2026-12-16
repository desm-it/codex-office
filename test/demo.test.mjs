import assert from 'node:assert/strict';
import { test } from 'node:test';
import { example, cycle, kickoffDuration } from '../plugins/codex-office/viewer/demo.mjs';
import { FloorFeed } from '../plugins/codex-office/viewer/feed.mjs';
import { OfficeMotion } from '../plugins/codex-office/viewer/game-model.mjs';
import { typingText } from '../plugins/codex-office/viewer/typing.mjs';

const origin = 1_800_000_000_000;
const scene = ms => example(ms, origin + ms);
const frame = ms => scene(kickoffDuration + ms);

test('Juno reads a complete file then types only the added lines throughout the demo', () => {
  const feed = new FloorFeed();
  let previous, early = 0, later = 0;
  for (let ms = 0; ms < 84_000; ms += 800) {
    const snapshot = feed.read(frame(ms), origin + ms);
    const { preview } = snapshot.employees.find(p => p.name === 'Juno');
    assert.equal(preview.kind, 'code');
    assert.equal(preview.title, 'route.js');
    assert.ok(preview.content.split('\n').length >= 20);
    if (ms < 4000) assert.equal(preview.mode, 'read');
    if (preview.sequence === previous?.sequence) {
      assert.deepEqual(preview, previous);
      continue;
    }
    if (preview.mode === 'write') {
      const { fixed, tail } = typingText(preview.content, preview.added);
      assert.equal(fixed, previous.content);
      assert.equal(tail.join('').length, preview.added);
      assert.equal(fixed + tail.join(''), preview.content);
      if (ms < 15_000) early++;
      if (ms >= 41_600) later++;
    }
    previous = preview;
  }
  assert.ok(early >= 3 && later >= 3);
});

test('design stages, terminal updates and document edits have separate timelines', () => {
  const agent = (ms, name) => frame(ms).agents.find(p => p.name === name);
  for (const ms of [-kickoffDuration, 42_400]) {
    assert.equal(agent(ms, 'Aya').stage, 0);
    assert.equal(agent(ms + 4800, 'Aya').stage, 1);
    assert.equal(agent(ms + 9600, 'Aya').stage, 2);
    assert.equal(agent(ms + 30_400, 'Aya').stage, 2);
    assert.equal(agent(ms, 'Pip').stage, 2);
  }
  const tests = agent(6400, 'Kit').preview;
  assert.equal(tests.kind, 'terminal');
  assert.equal(tests.mode, 'read');
  assert.match(tests.content, /pass 3/);
  assert.notEqual(tests.content, agent(4000, 'Kit').preview.content);
  assert.equal(agent(0, 'Zoe').preview.mode, 'read');
  assert.equal(agent(6400, 'Remy').preview.mode, 'write');
  assert.match(agent(65_600, 'Remy').preview.content, /Platform 3/);
  assert.equal(agent(0, 'Theo').preview.mode, 'write');
  assert.equal(agent(4800, 'Theo').preview.mode, 'read');
});

test('demo keeps a stable opening, distinct faces, a usage window and an inspectable warning', () => {
  const opening = frame(0);
  assert.equal(opening.session, 'demo');
  assert.equal(opening.agents.length, 8);
  assert.deepEqual(frame(3200), opening);
  assert.deepEqual(new Set(opening.agents.map(p => p.mood)), new Set(['happy', 'neutral', 'sad']));
  assert.equal(opening.usage.usedPercent, 36);
  assert.ok(opening.agents.every(p => Number.isSafeInteger(p.tokens) && p.tokens > 0));
  assert.ok(frame(40_000).tokens > opening.tokens);
  const counts = ms => Object.fromEntries(frame(ms).agents.map(p => [p.name, p.tokens]));
  assert.ok(counts(40_000).Juno > counts(8000).Juno);
  assert.equal(counts(40_000).Kit, counts(8000).Kit);
  assert.equal(counts(60_000).Remy, counts(16_000).Remy);
  assert.ok(counts(76_000).Remy > counts(60_000).Remy);
  assert.ok(frame(40_000).usage.usedPercent > opening.usage.usedPercent);
  assert.equal(frame(40_000).usage.resetsAt, opening.usage.resetsAt);
  const writing = ms => frame(ms).agents.find(p => p.name === 'Remy');
  assert.equal(writing(20_000).warning, undefined);
  const flagged = writing(20_800);
  assert.match(flagged.warning.reason, /platform/);
  assert.match(flagged.warning.nextStep, /platform 3/);
  assert.deepEqual(writing(64_000).warning, flagged.warning);
  assert.equal(writing(64_800).warning, null);
  assert.equal(writing(64_800).checkInCount, 1);
  assert.equal(writing(64_800).mood, 'happy');
  assert.equal(writing(64_800).usefulness, flagged.usefulness);
  assert.equal(writing(64_800).reviewCount, flagged.reviewCount);
  assert.equal(frame(14_400).deployment, null);
  assert.equal(frame(15_200).deployment.employeeId, 'rail-Kit');
  const fixed = writing(76_000);
  assert.equal(fixed.reviewCount, flagged.reviewCount + 1);
  assert.equal(fixed.usefulness, flagged.usefulness + 1);
  assert.notEqual(fixed.lastVerdict.turnId, flagged.lastVerdict.turnId);
  assert.equal(fixed.lastVerdict.turnId, fixed.turnId);
  assert.ok(fixed.peerAverage > fixed.usefulness / fixed.reviewCount);
});

test('the demo distinguishes a failed check, a live rerun, passing and actual approval', () => {
  const feed = new FloorFeed();
  for (const [ms, outcome, mark] of [[22_400, 'failed', 'active'], [28_800, 'running', 'active'],
    [32_000, 'passed', 'active'], [40_000, 'passed', 'review'], [46_400, 'passed', 'done']]) {
    const snapshot = feed.read(scene(ms), origin + ms);
    const qa = snapshot.employees.find(p => p.name === 'Kit').preview.qa;
    assert.equal(qa.status, outcome);
    if (outcome === 'failed') assert.equal(qa.failed, 1);
    assert.equal(snapshot.checklist.tasks.find(row => row.title.startsWith('Kit ·')).state, mark);
    assert.ok(!snapshot.checklist.tasks.some(row => row.title.startsWith('Bo ·')));
  }
});

for (const compact of [false, true]) {
  test((compact ? 'compact' : 'wide') + ' demo repeats desk visits, printer trips, feedback and check-ins', () => {
    const feed = new FloorFeed();
    const motion = new OfficeMotion(compact);
    // Exercise two loops without resetting the feed, speech queue or game.
    for (let base = 0; base < 2 * cycle; base += cycle) {
      const printed = [], reviews = [], dialogue = new Set(), briefs = new Set(), usb = new Set();
      const slides = new Set(), handoff = new Set(), envelope = new Set();
      const discussions = new Map(), celebrations = new Set();
      let previousCue, previousPrint;
      for (let t = base; t < base + cycle; t += 25) {
        const now = origin + t;
        if (t % 800 === 0) {
          const snapshot = feed.read(scene(t), now);
          motion.sync(snapshot, snapshot.employees);
        }
        motion.tick(.025, now);
        if (motion.celebration) celebrations.add(motion.celebration.at);
        if (motion.meetingLine && motion.meeting.turnId) {
          const { kind, attendees } = motion.meeting;
          if (!discussions.has(kind)) discussions.set(kind, new Set());
          discussions.get(kind).add(motion.meetingLine.text);
          assert.deepEqual(attendees, kind === 'brainstorm'
            ? ['rail-Pip', 'rail-Aya', 'rail-Zoe'] : ['rail-Remy', 'rail-Kit']);
        } else if (motion.meetingLine) {
          assert.equal(motion.meeting.attendees.length, 7);
          assert.ok(!motion.meeting.attendees.includes('rail-Bo'));
          slides.add(motion.meetingLine.index);
        }
        if (motion.transfer?.source === 'message') {
          assert.ok(handoff.has('return'));
          assert.equal(motion.transfer.fromId, 'rail-Theo');
          assert.equal(motion.transfer.toId, 'rail-Juno');
          assert.equal(motion.transfer.label, '');
          envelope.add(motion.transfer.phase);
        } else if (motion.transfer) {
          assert.equal(motion.transfer.fromId, 'rail-Aya');
          assert.equal(motion.transfer.toId, 'rail-Juno');
          assert.equal(motion.transfer.kind, 'design');
          handoff.add(motion.transfer.phase);
        }
        if (motion.deployment) {
          assert.equal(motion.deployment.employeeId, 'rail-Kit');
          assert.ok(reviews.some(([id]) => id === 'rail-Kit'));
          if (base === 0) assert.ok(t < kickoffDuration + 41_600, 'Finish the opening rack trip before the check-in');
          usb.add(motion.deployment.phase);
        }
        const printer = [...motion.actors.values()].find(a => a.action === 'printing')?.id;
        if (printer && previousPrint !== printer) printed.push(printer);
        previousPrint = printer;
        const cue = motion.speech.show(now, new Set(['codex', ...motion.actors.keys()])).get('codex')?.cue;
        if (cue !== previousCue && ['excellent', 'changes', 'adequate'].includes(cue)) {
          assert.ok(motion.reviewVisit.reviewing);
          const actor = motion.actors.get(motion.reviewVisit.employeeId);
          assert.ok(actor.person.printed);
          assert.deepEqual(motion.lead.cell, motion.layout.desks[actor.person.seat].visit);
          reviews.push([actor.id, cue]);
        }
        previousCue = cue;
        if (motion.briefingSpeech) briefs.add(motion.briefingSpeech.line);
        if (motion.checkInLine) {
          assert.equal(motion.lead.person.working, false);
          assert.equal(motion.actors.get('rail-Remy').person.employment, 'at_risk');
          dialogue.add(motion.checkInLine.id);
        }
      }
      assert.deepEqual([...slides], [0,1,2,3,4]);
      assert.equal(discussions.get('brainstorm')?.size, 5);
      assert.ok(discussions.get('brainstorm').has('Pair the arrow with a four-minute walk label.'));
      assert.equal(discussions.get('general')?.size, 4);
      assert.ok(discussions.get('general').has('Use the revised last train alert.'));
      assert.equal(celebrations.size, 1);
      assert.deepEqual([...handoff], ['collect','carry','pass','return']);
      assert.deepEqual([...envelope], ['collect','carry','pass','return']);
      assert.ok(briefs.has('Pin platform numbers'));
      assert.deepEqual([...usb], ['pickup', 'carry', 'insert', 'deploy', 'success', 'return']);
      assert.ok(briefs.has('Add the platform'));
      assert.deepEqual(printed, ['rail-Kit', 'rail-Remy', 'rail-Remy']);
      assert.deepEqual(reviews, [['rail-Kit', 'excellent'], ['rail-Remy', 'changes'], ['rail-Remy', 'adequate']]);
      assert.deepEqual(dialogue, new Set(['codex', 'rail-Remy']));
    }
  });
}
