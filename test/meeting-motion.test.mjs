import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OfficeArt } from '../plugins/codex-office/viewer/game-art.mjs';
import { FloorFeed } from '../plugins/codex-office/viewer/feed.mjs';
import { atOwnDesk, OfficeMotion, slideSeconds } from '../plugins/codex-office/viewer/game-model.mjs';
import { meetingSlide } from '../plugins/codex-office/viewer/crew.mjs';

const start = 1_800_000_000_000;
function fixture(compact, count = 8) {
  const agents = [...'abcdefgh'].slice(0, count).map(id => ({
    id, name: id.toUpperCase(), role: 'Engineer', status: 'working', turnId: id + '-turn',
    assignmentId: id + '-label', task: 'Check ' + id, startedAt: start, detail: 'Private work',
  }));
  const state = { session: 'local', turnId: 'parent', active: true, task: 'Improve keyboard access', agents,
    kickoff: { id: 'parent', participants: agents.map(p => p.id), at: start } };
  const motion = new OfficeMotion(compact);
  const feed = new FloorFeed();
  let time = start;
  function tick(reduced = false) {
    if ((time - start) % 600 === 0) {
      const current = feed.read(state, time);
      motion.sync(current, current.employees);
    }
    motion.tick(.025, time, reduced);
    time += 25;
  }
  return { motion, state, tick };
}

for (const compact of [false, true]) {
  const layout = compact ? 'compact' : 'wide';
  test(layout + ' nine distinct seats face the table through the actual brief and four paired slides', () => {
    const { motion, state, tick } = fixture(compact);
    const slides = new Map();
    const walking = new Set();
    let returned = false;
    for (let frame = 0; frame < 1400; frame++) {
      tick();
      const actors = [motion.lead, ...motion.actors.values()];
      for (const actor of actors) if (actor.action === 'meeting-walk') walking.add(actor.id);
      if (!motion.meetingLine) {
        if (slides.size === 5 && actors.every(actor => atOwnDesk(actor, motion.layout))) returned = true;
        continue;
      }
      const { title, slide } = meetingSlide(motion);
      assert.equal(title, state.task);
      assert.equal(slide.total, 5);
      assert.doesNotMatch(slide.message, /Private/);
      if (slides.has(slide.index)) continue;
      slides.set(slide.index, { ...slide, frame });
      assert.equal(new Set(actors.map(a => a.cell.join(','))).size, 9);
      for (const actor of actors) {
        const seat = motion.meetingSeat(actor);
        assert.equal(actor.action, 'meeting-seated');
        assert.deepEqual(actor.cell, seat.cell);
        assert.equal(actor.direction, seat.facing);
      }
    }
    assert.equal(walking.size, 9);
    assert.deepEqual([...slides.keys()], [0, 1, 2, 3, 4]);
    assert.equal(slides.get(0).message, state.task);
    for (let i = 1; i < 5; i++) {
      const { frame, speaker, message } = slides.get(i);
      assert.ok(Math.abs(frame - slides.get(i - 1).frame - slideSeconds * 40) <= 1);
      const pair = state.agents.slice(2 * i - 2, 2 * i);
      assert.equal(speaker, pair.map(p => p.name).join(' + '));
      assert.equal(message, pair.map(p => p.name + ' · ' + p.task).join(' / '));
    }
    assert.equal(meetingSlide(motion), null);
    assert.ok(returned);
  });

  test(layout + ' two working employees pass an envelope with no message text and resume at their desks', () => {
    const { motion, tick, state } = fixture(compact, 2);
    state.kickoff = null;
    const message = { id: 'msg-1', at: start, fromId: 'a', toId: 'b', source: 'message', kind: 'report', label: 'Private' };
    state.handoffs = [message];
    const phases = [];
    for (let frame = 0; frame < 1200; frame++) {
      tick();
      if (!motion.transfer) continue;
      const { phase, source, label } = motion.transfer;
      assert.equal(source, 'message');
      assert.equal(label, '');
      if (phases.at(-1) !== phase) phases.push(phase);
      if (phase === 'pass') {
        const a = motion.actors.get('a'), b = motion.actors.get('b');
        assert.equal(a.direction, 'west');
        assert.equal(b.direction, 'east');
        assert.deepEqual(a.cell, [b.cell[0] + 2, b.cell[1]]);
        assert.ok(!atOwnDesk(a, motion.layout) && !atOwnDesk(b, motion.layout));
      }
    }
    assert.deepEqual(phases, ['collect', 'carry', 'pass', 'return']);
    assert.equal(motion.transfer, null);
    for (const actor of motion.actors.values()) {
      assert.ok(atOwnDesk(actor, motion.layout));
      assert.equal(actor.direction, 'north');
    }
  });
}

test('reduced motion seats the group, preserves the slide on resize and cancels an active stale turn', () => {
  const { motion, state, tick } = fixture(false, 2);
  for (let f = 0; f < 250; f++) tick(true);
  assert.equal(meetingSlide(motion).slide.index, 1);
  motion.resize(true);
  tick(true);
  assert.equal(meetingSlide(motion).slide.index, 1);
  state.active = false;
  for (let f = 0; f < 30; f++) tick(true);
  assert.equal(meetingSlide(motion), null);
  assert.equal(motion.pendingMeeting, null);
  for (const actor of [motion.lead, ...motion.actors.values()]) assert.ok(atOwnDesk(actor, motion.layout));
});

test('the scene paints the sealed envelope during the walk, then labels only its endpoints', t => {
  const { motion, state, tick } = fixture(false, 2);
  state.kickoff = null;
  state.handoffs = [{ id: 'm', fromId: 'a', toId: 'b', at: start, source: 'message', kind: 'report', label: 'Private' }];
  const previous = globalThis.document;
  t.after(() => previous ? globalThis.document = previous : delete globalThis.document);
  const text = [];
  let seals = 0;
  const ctx = new Proxy({
    fillRect(x, y, w, h) { if (this.fillStyle === '#ba5441' && w === 3 && h === 3) seals++; },
    fillText(value) { text.push(value); },
    measureText(value) { return { width: value.length * 5 }; },
    createRadialGradient() { return { addColorStop() {} }; },
  }, { get: (target, key) => target[key] ?? (() => {}) });
  const canvas = { getContext: () => ctx };
  globalThis.document = { createElement: () => canvas };
  const art = new OfficeArt(canvas, motion.layout);
  for (const phase of ['carry', 'pass']) {
    for (let frame = 0; frame < 900 && motion.transfer?.phase !== phase; frame++) tick();
    assert.equal(motion.transfer?.phase, phase);
    seals = 0;
    art.draw(motion);
    assert.equal(seals, 1);
  }
  assert.ok(text.includes('Message · A → B'));
  assert.doesNotMatch(text.join(' '), /Private/);
});
