import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OfficeMotion } from '../plugins/codex-office/viewer/game-model.mjs';
import { OfficeArt } from '../plugins/codex-office/viewer/game-art.mjs';
import { paintMonitor } from '../plugins/codex-office/viewer/monitors.mjs';
import { FloorFeed } from '../plugins/codex-office/viewer/feed.mjs';

const start = 1_800_000_000_000;
const code = { kind: 'code', mode: 'write', content: 'const platform = findStation(line);' };

function pixels(preview, clock, active = true) {
  const calls = [];
  const ctx = { fillRect(...args) { calls.push([this.fillStyle, ...args]); } };
  paintMonitor(ctx, { id: 'a', person: { avatar: 0, preview } }, 0, 0, 22, clock, active);
  return calls;
}

test('editor and terminal display actual revision characters, with no motion when idle', () => {
  for (const kind of ['code', 'terminal']) {
    const sample = { ...code, kind };
    assert.notDeepEqual(pixels(sample, .1), pixels(sample, .4));
    assert.deepEqual(pixels(sample, .1, false), pixels(sample, .4, false));
    assert.notDeepEqual(pixels(sample, .1, false), pixels({ ...sample, content: 'const stops = 23' }, .1, false));
  }
  const reading = { kind: 'text', mode: 'read', content: 'Rail\nLine\nPlatform\nRiver\nDeparture board\nTime\nNext stop' };
  assert.notDeepEqual(pixels(reading, 0), pixels(reading, 1));
  assert.deepEqual(pixels(reading, 0, false), pixels(reading, 1, false));
});

test('only structured QA metadata lights the green signal, never terminal text', () => {
  const sample = { kind: 'terminal', mode: 'read', content: 'Tests passed' };
  const display = qa => pixels({ ...sample, qa }, .15);
  const passed = display({ status: 'passed', total: 14, passed: 14 });
  const green = calls => calls.some(([color]) => color === '#a4f6b6');
  assert.ok(green(passed));
  assert.notDeepEqual(passed, display({ status: 'passed', total: 12, passed: 12 }));
  for (const status of ['running', 'incomplete', 'failed', undefined]) assert.ok(!green(display({ status })));
  assert.ok(!green(display(undefined)));
});

function studio(t) {
  const before = globalThis.document;
  t.after(() => before ? globalThis.document = before : delete globalThis.document);
  const rectangles = [], text = [], images = [];
  const ctx = new Proxy({
    fillRect(...args) { rectangles.push([this.fillStyle, ...args]); },
    fillText(value) { text.push(value); },
    measureText(value) { return { width: value.length * 5 }; },
    drawImage(...args) { images.push(args); },
    createRadialGradient() { return { addColorStop() {} }; },
  }, { get: (target, key) => target[key] ?? (() => {}) });
  const canvas = () => ({ getContext: () => ctx });
  globalThis.document = { createElement: canvas, images: [] };
  const screen = canvas();
  ctx.canvas = screen;
  return { rectangles, text, images, screen };
}

test('a visual loads only a private image and freezes one thumbnail across polls and both monitors', t => {
  const { screen, images } = studio(t);
  const before = globalThis.Image;
  t.after(() => before ? globalThis.Image = before : delete globalThis.Image);
  const requested = [];
  globalThis.Image = class {
    naturalWidth = 160;
    naturalHeight = 90;
    set src(url) { requested.push(url); }
  };
  const actor = { id: 'aya', person: {} };
  const draw = (src, width) => {
    actor.person.preview = { kind: 'image', src };
    paintMonitor(screen.getContext(), actor, 0, 0, width, .1, true);
  };
  for (const src of ['file:///private', 'https://example.net/art.png', '../picture']) draw(src, 22);
  assert.deepEqual(requested, []);
  draw('./preview/first', 22);
  draw('./preview/first', 10);
  draw('./preview/second', 22);
  assert.deepEqual(requested, ['./preview/first', './preview/second']);
  assert.equal(images.length, 5); // decode + primary, secondary, new decode + primary
  assert.equal(images[1][0], images[2][0]);
  assert.notEqual(images[1][0], images[4][0]);
});

test('Codex and the crew both freeze at their actual walk-away boundary', t => {
  const { screen, rectangles } = studio(t);
  const motion = new OfficeMotion(false);
  const art = new OfficeArt(screen, motion.layout);
  const agent = { id: 'a', name: 'A', role: 'Artist', status: 'working', preview: code };
  const snapshot = new FloorFeed().read({ session: 'local', task: 'Display the map', active: true,
    preview: { ...code, kind: 'terminal' }, agents: [agent] }, start);
  motion.sync(snapshot, snapshot.employees);
  motion.tick(.025, start);
  const dots = (clock, color) => {
    rectangles.length = 0;
    motion.clock = clock;
    art.draw(motion);
    return rectangles.filter(([fill]) => fill === color);
  };
  for (const [actor, color] of [[motion.lead, '#ffd486'], [motion.actors.get('a'), '#cdd5ff']]) {
    assert.notDeepEqual(dots(.08, color), dots(.3, color));
    actor.path = [[0, 0]];
    assert.ok(dots(.1, color).length);
    assert.deepEqual(dots(.1, color), dots(.3, color));
  }
});

function deployment(compact = false) {
  const motion = new OfficeMotion(compact);
  const feed = new FloorFeed();
  const report = { id: 'ship', employeeId: 'kit', turnId: 'task', at: start };
  const state = { session: 'local', active: false, deployment: report, agents: [
    { name: 'Kit', id: 'kit', turnId: 'task', status: 'complete', lastVerdict: { ...report, id: 'grade', verdict: 'excellent' } },
    { name: 'Aya', id: 'aya', status: 'working' },
  ] };
  let now = start;
  function tick(reduced = false) {
    if ((now - start) % 600 === 0) {
      const current = feed.read(state, now);
      motion.sync(current, current.employees);
    }
    motion.tick(.025, now, reduced, true);
    now += 25;
  }
  return { motion, state, tick };
}

for (const compact of [false, true]) {
  test((compact ? 'compact' : 'wide') + ' cheers exactly once at verified USB success with no grade or path changes', t => {
    const { screen, text, rectangles } = studio(t);
    const { motion, state, tick } = deployment(compact);
    const art = new OfficeArt(screen, motion.layout);
    let at = null, frames = 0;
    for (let frame = 0; frame < 900; frame++) {
      tick();
      if (!motion.celebration) continue;
      if (at === null) {
        assert.equal(motion.deployment.phase, 'success');
        assert.deepEqual(motion.actors.get('kit').cell, motion.layout.rackStop);
        at = motion.time;
      }
      frames++;
      assert.equal(motion.celebration.at, at);
      if (frames === 24) {
        const path = motion.lead.path.slice();
        art.draw(motion);
        assert.deepEqual(path, motion.lead.path);
        assert.ok(text.join(' ').includes('Great release, Kit!'));
        assert.ok(text.includes('Woohoo!'));
        assert.ok(rectangles.some(([color]) => color === '#ffda70'));
      }
    }
    assert.ok(frames >= 90 && frames < 110);
    assert.equal(motion.celebration, null);
    assert.equal(state.agents[0].lastVerdict.id, 'grade');
  });
}

test('reduced motion, unverified results and a canceled pickup never celebrate', () => {
  for (const mode of ['reduced', 'ungraded', 'canceled']) {
    const { state, motion, tick } = deployment();
    if (mode === 'ungraded') state.agents[0].lastVerdict = null;
    let rack = false;
    for (let frame = 0; frame < 600; frame++) {
      if (mode === 'canceled' && frame === 40) state.agents[0].turnId = 'changed';
      tick(mode === 'reduced');
      if (motion.deployment?.phase === 'success') rack = true;
      assert.equal(motion.celebration, null);
    }
    assert.equal(rack, mode === 'reduced');
  }
});

test('a concurrent briefing defers praise but preserves the one rack celebration throughout the exchange', () => {
  const { motion, tick } = deployment(true);
  for (let frame = 0; frame < 600 && motion.deployment?.phase !== 'deploy'; frame++) tick();
  assert.equal(motion.deployment?.phase, 'deploy');
  for (let frame = 0; frame < 135 && motion.deployment?.progress < .92; frame++) tick();
  motion.enqueue('aya', 'Briefing');
  for (let frame = 0; frame < 24; frame++) tick();
  assert.equal(motion.visit?.id, 'aya');
  assert.equal(motion.celebration?.praiseAt, null);
  const started = motion.celebration.at;
  for (let frame = 0; frame < 200 && motion.celebration?.praiseAt == null; frame++) {
    tick();
    assert.equal(motion.celebration?.at, started);
    if (motion.visit) assert.equal(motion.celebration.praiseAt, null);
  }
  assert.ok(motion.celebration.praiseAt > started);
});
