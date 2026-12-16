import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FloorFeed } from '../plugins/codex-office/viewer/feed.mjs';
import { OfficeMotion } from '../plugins/codex-office/viewer/game-model.mjs';

const start = 1_800_000_000_000;
const worker = (id, task, role = 'Engineer') => ({ id, name: id.toUpperCase(), role, status: 'working',
  turnId: id + '-turn', assignmentId: id + '-label', task, startedAt: start, detail: 'PRIVATE_DETAIL' });
function state() {
  return { session: 'local', turnId: 'parent', active: true, task: 'Improve keyboard access',
    agents: [worker('a', 'Check focus'), worker('b', 'Design the controls', 'Designer')],
    kickoff: { id: 'parent', participants: ['a','b'], at: start } };
}
const message = { id: 'msg-1', at: start, fromId: 'a', toId: 'b', source: 'message', kind: 'report' };
const handoff = { id: 'job-1', at: start, fromId: 'b', toId: 'a', source: 'handoff', kind: 'design',
  fromTurnId: 'b-turn', toTurnId: 'a-turn', label: 'Focus ring study' };

test('only same-turn seated agents create an agenda, and labels can arrive during the meeting', () => {
  const feed = new FloorFeed();
  const data = state();
  data.agents[1].assignmentId = null;
  data.agents[1].task = 'PRIVATE_ACTIVITY';
  data.kickoff.participants = ['a', 'a', 'codex', 'other'];
  assert.equal(feed.read(data, start).meeting, null);
  data.kickoff.participants.push('b');
  assert.equal(feed.read(data, start + 2000).meeting, null);
  assert.equal(feed.read(data, start + 4400).meeting, null);
  const agenda = feed.read(data, start + 4500).meeting;
  assert.equal(agenda.kind, 'brainstorm');
  assert.deepEqual(agenda.attendees, ['a','b']);
  assert.deepEqual(agenda.lines, [
    { actorId: 'codex', text: data.task },
    { actorId: 'a', text: 'Engineer · Check focus' },
    { actorId: 'b', text: 'Designer' },
  ]);
  assert.doesNotMatch(JSON.stringify(agenda), /PRIVATE/);
  data.task = 'Another progress note';
  data.kickoff.title = 'Focus on the search field';
  data.agents[1].assignmentId = 'design';
  data.agents[1].task = 'Draw a focus ring';
  data.agents.push(worker('c', 'Test with Tab', 'QA'));
  data.kickoff.participants.push('c');
  const next = feed.read(data, start + 6000).meeting;
  assert.equal(next.id, agenda.id);
  assert.equal(next.title, data.kickoff.title);
  assert.deepEqual(next.attendees, ['a','b','c']);
  assert.equal(next.lines[2].text, 'Designer · Draw a focus ring');
  assert.equal(next.lines[3].actorId, 'c');
  assert.deepEqual(feed.read(data, start + 7200).meeting, next);
  assert.equal(feed.read({ ...data, turnId: 'different' }, start + 8400).meeting, null);
});

test('grouping keeps all eight real assignments in five slides at most', () => {
  const data = state();
  data.agents = [...'abcdefghi'].map(id => worker(id, 'Check ' + id));
  data.kickoff.participants = data.agents.map(p => p.id);
  const feed = new FloorFeed();
  assert.equal(feed.read(data, start).activity.length, 0);
  const meeting = feed.read(data, start + 3000).meeting;
  assert.deepEqual(meeting.attendees, [...'abcdefgh']);
  assert.equal(meeting.lines.length, 5);
  assert.deepEqual(meeting.lines.slice(1).flatMap(line => line.actorIds), meeting.attendees);
  assert.ok(meeting.lines.every(line => line.text.length <= 62));
  assert.doesNotMatch(JSON.stringify(meeting), /Check i/);
  assert.equal(feed.read(data, start + 600_000).meeting, null);
});

test('invalid, stale or unrelated participants never create a kickoff', () => {
  for (const change of [
    { active: false }, { turnId: 'another-prompt' }, { kickoff: null },
    { kickoff: { ...state().kickoff, at: start - 121_000 } },
    { kickoff: { ...state().kickoff, at: start + 60_000 } },
    { kickoff: { ...state().kickoff, participants: ['a', 'outside'] } },
    { agents: [worker('a', 'Read'), { ...worker('b', 'Other'), status: 'failed' }] },
  ]) {
    const feed = new FloorFeed(), data = { ...state(), ...change };
    feed.read(data, start);
    assert.equal(feed.read(data, start + 4000).meeting, null);
  }
});

test('a peer message is metadata only and a verified handoff stays bound to its two turns', () => {
  const feed = new FloorFeed(), data = state();
  data.kickoff = null;
  data.handoffs = [
    { ...message, label: 'PRIVATE_MESSAGE', content: 'PRIVATE_BODY' }, message,
    { ...handoff, path: 'PRIVATE_PATH' }, handoff,
    { ...message, id: 'self', toId: 'a' }, { ...message, id: 'absent', toId: 'outside' },
    { ...message, id: 'kind', kind: 'design' }, { ...message, id: 'old', at: start - 1 },
    { ...handoff, id: 'wrong', fromTurnId: 'old' }, { ...handoff, id: 'unbound', toTurnId: null },
    { ...handoff, id: 'untrusted', source: 'text' }, { ...handoff, id: 'future', at: start + 60_000 },
    null,
  ];
  assert.deepEqual(feed.read(data, start).transfers, [message, handoff]);
  data.handoffs = [message, handoff];
  Object.assign(data.agents[1], { turnId: 'b-next', startedAt: start + 1500 });
  assert.deepEqual(feed.read(data, start + 2000).transfers, []);
  assert.deepEqual(feed.read({ ...state(), kickoff: null, handoffs: [handoff] }, start + 121_000).transfers, []);
});

function floor(compact, now = start) {
  const feed = new FloorFeed();
  const motion = new OfficeMotion(compact);
  const meetings = [], slides = [], passes = [];
  let previous, phase;
  function run(data, duration, visible = true) {
    for (let frame = 0; frame * 25 < duration; frame++, now += 25) {
      if (frame % 24 === 0) {
        const snapshot = feed.read(data, now);
        motion.sync(snapshot, snapshot.employees);
      }
      motion.tick(.025, now, false, visible);
      motion.speech.show(now, new Set(['codex', ...motion.actors.keys()]), visible);
      const meeting = motion.meeting;
      if (meeting && meeting !== previous && meeting.id !== previous?.id) meetings.push(meeting.id);
      previous = meeting;
      if (meeting) {
        assert.equal(motion.reviewVisit, null);
        assert.equal(motion.escort, null);
        assert.equal(motion.transferTask, null);
        assert.ok(!feed.deliveries.size);
      }
      if (motion.meetingLine && slides.at(-1) !== motion.meetingLine.text) {
        assert.equal(motion.lead.action, 'meeting-seated');
        for (const id of meeting.attendees) assert.equal(motion.actors.get(id).action, 'meeting-seated');
        slides.push(motion.meetingLine.text);
      }
      const job = motion.transferTask;
      if (job?.phase === 'pass' && phase !== job.phase) passes.push(job.id);
      phase = job?.phase;
    }
  }
  return { motion, meetings, slides, passes, run };
}

test('an immediate peer message waits for the kickoff before the exchange starts', () => {
  const data = { ...state(), handoffs: [message] };
  const feed = new FloorFeed();
  assert.deepEqual(feed.read(data, start).transfers, []);
  assert.deepEqual(feed.read(data, start + 2499).transfers, []);
  const ready = feed.read(data, start + 2500);
  assert.equal(ready.meeting.id, data.turnId);
  assert.deepEqual(ready.transfers, [message]);

  const office = floor(false);
  office.run(data, 5000);
  assert.equal(office.motion.meeting?.id, data.turnId);
  assert.equal(office.motion.transferTask, null);
  assert.deepEqual(office.passes, []);
  office.run(data, 35_000);
  assert.deepEqual(office.meetings, [data.turnId]);
  assert.deepEqual(office.passes, [message.id]);
});

for (const compact of [false, true]) {
  const layout = compact ? 'compact' : 'wide';
  test(layout + ' arrivals and desk reviews clear before kickoff, then a worker hands off an artifact once', () => {
    const data = state();
    const office = floor(compact);
    office.run({ ...data, agents: [], kickoff: null }, 600);
    data.agents.forEach(p => { p.startedAt = start + 600; });
    office.run(data, 1200);
    data.agents[1].status = 'complete';
    office.run(data, 3000);
    data.handoffs = [{ ...handoff, at: start + 4800 }];
    office.run(data, 80_000);
    assert.deepEqual(office.meetings, ['parent']);
    assert.deepEqual(office.slides, [data.task, 'Engineer · Check focus', 'Designer · Design the controls']);
    assert.deepEqual(office.passes, [handoff.id]);
    assert.equal(office.motion.meeting, null);
    assert.equal(office.motion.transferTask, null);
  });
}

test('hidden tabs defer team scenes and a reload remembers only opaque IDs, never slides or messages', t => {
  const memory = new Map(), previous = globalThis.window;
  globalThis.window = { sessionStorage: { getItem: key => memory.get(key), setItem: (key, value) => memory.set(key, value) } };
  t.after(() => previous === undefined ? delete globalThis.window : (globalThis.window = previous));
  const office = floor(false);
  const data = state();
  data.handoffs = [{ ...message, content: 'PRIVATE' }];
  office.run(data, 6000, false);
  assert.equal(memory.size, 0);
  assert.deepEqual(office.meetings, []);
  assert.deepEqual(office.passes, []);
  office.run(data, 35_000);
  assert.deepEqual(office.meetings, ['parent']);
  assert.deepEqual(office.passes, [message.id]);
  assert.deepEqual([...memory.values()].flatMap(value => JSON.parse(value)).sort(), [message.id, 'parent']);
  const refreshed = floor(false, start + 41_000);
  refreshed.run(data, 25_000);
  assert.deepEqual(refreshed.meetings, []);
  assert.deepEqual(refreshed.passes, []);
});

test('a late hire joins the same agenda after their escort, without restarting completed slides', () => {
  const office = floor(false);
  const data = state();
  office.run(data, 13_500);
  assert.equal(office.slides[0], data.task);
  const late = worker('c', 'Verify focus', 'QA');
  late.startedAt = start + 13_500;
  data.agents.push(late);
  data.kickoff.participants.push(late.id);
  office.run(data, 45_000);
  assert.deepEqual(office.slides, [data.task, 'Engineer · Check focus', 'Designer · Design the controls', 'QA · Verify focus']);
  assert.equal(office.motion.meeting, null);
});

test('a queued kickoff cannot start on a different or completed parent turn while the staff still work', () => {
  for (const change of [{ turnId: 'new-prompt' }, { active: false }]) {
    const data = state();
    const office = floor(false);
    office.run(data, 3600, false);
    assert.equal(office.motion.pendingMeeting?.id, 'parent');
    office.run({ ...data, ...change, kickoff: null }, 15_000);
    assert.equal(office.motion.pendingMeeting, null);
    assert.deepEqual(office.meetings, []);
    assert.deepEqual(office.slides, []);
  }
});
