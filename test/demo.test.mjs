import assert from 'node:assert/strict';
import { test } from 'node:test';
import { example } from '../plugins/codex-office/viewer/demo.mjs';
import { FloorFeed } from '../plugins/codex-office/viewer/feed.mjs';
import { OfficeMotion } from '../plugins/codex-office/viewer/game-model.mjs';

const origin = 1_800_000_000_000;
const frame = ms => example(ms, origin + ms);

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
  const fixed = writing(76_000);
  assert.equal(fixed.reviewCount, flagged.reviewCount + 1);
  assert.equal(fixed.usefulness, flagged.usefulness + 1);
  assert.notEqual(fixed.lastVerdict.turnId, flagged.lastVerdict.turnId);
  assert.equal(fixed.lastVerdict.turnId, fixed.turnId);
  assert.ok(fixed.peerAverage > fixed.usefulness / fixed.reviewCount);
});

for (const compact of [false, true]) {
  test((compact ? 'compact' : 'wide') + ' demo repeats desk visits, printer trips, feedback and check-ins', () => {
    const feed = new FloorFeed();
    const motion = new OfficeMotion(compact);
    // Exercise two loops without resetting the feed, speech queue or game.
    for (let base = 0; base < 168_000; base += 84_000) {
      const printed = [], reviews = [], dialogue = new Set(), briefs = new Set();
      let previousCue, previousPrint;
      for (let t = base; t < base + 84_000; t += 25) {
        const now = origin + t;
        if (t % 800 === 0) {
          const snapshot = feed.read(frame(t), now);
          motion.sync(snapshot, snapshot.employees);
        }
        motion.tick(.025, now);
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
      assert.ok(briefs.has('Pin platform numbers'));
      assert.ok(briefs.has('Add the platform'));
      assert.deepEqual(printed, ['rail-Kit', 'rail-Remy', 'rail-Remy']);
      assert.deepEqual(reviews, [['rail-Kit', 'excellent'], ['rail-Remy', 'changes'], ['rail-Remy', 'adequate']]);
      assert.deepEqual(dialogue, new Set(['codex', 'rail-Remy']));
    }
  });
}
