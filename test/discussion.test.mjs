import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { appendFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { FloorFeed } from '../plugins/codex-office/viewer/feed.mjs';
import { OfficeMotion } from '../plugins/codex-office/viewer/game-model.mjs';
import { meetingSlide } from '../plugins/codex-office/viewer/crew.mjs';

test('only the authenticated launcher can present public contributions from this prompt', async t => {
  const launcher = fileURLToPath(new URL('../plugins/codex-office/office.mjs', import.meta.url));
  const cwd = realpathSync(mkdtempSync(join(tmpdir(), 'office-discussion-')));
  const root = randomUUID(), a = randomUUID(), b = randomUUID(), old = randomUUID();
  const env = { HOME: cwd, CODEX_HOME: cwd, CODEX_THREAD_ID: root };
  const run = async (...args) => (await promisify(execFile)(process.execPath, [launcher, ...args], {cwd, env})).stdout.trim();
  t.after(async () => {
    await run('stop').catch(() => {});
    rmSync(cwd, { force:true, recursive:true });
  });
  mkdirSync(join(cwd, 'sessions'));
  let time = Date.now() - 1000;
  const write = (id, payload, type = 'event_msg') =>
    appendFileSync(join(cwd, 'sessions', 'rollout-' + id + '.jsonl'),
      JSON.stringify({ timestamp:new Date(time++).toISOString(), type, payload }) + '\n');
  function hire(id, name) {
    write(root, { type:'item_completed', thread_id:root,
      item:{type:'SubAgentActivity',kind:'started',agent_thread_id:id} });
    write(id, {id, cwd, parent_thread_id:root, agent_nickname:name}, 'session_meta');
    write(id, {type:'task_started', turn_id:randomUUID()});
  }
  write(root, {id:root, cwd}, 'session_meta');
  write(root, {type:'task_started', turn_id:randomUUID()});
  hire(old, 'Past');
  write(root, {type:'task_started', turn_id:randomUUID()});
  hire(a, 'Ann');
  hire(b, 'Ben');
  write(a, {type:'task_complete'});
  write(b, {type:'agent_message', author:'Ann', recipient:'Ben', message:'PRIVATE'}, 'response_item');
  const url = await run('open');
  const state = async () => (await fetch(url + 'state.json')).json();
  assert.equal((await fetch(url + 'meeting', {method:'POST', body:'[]'})).status, 405);
  const meeting = (...rows) => run('meeting', 'brainstorm', 'Station signs', 'Keep both labels', ...rows);
  for (const bad of ['Past|Old', 'Ghost|No', 'Ann|Duplicate', 'Ben|', 'Ben|token=PRIVATE', 'Ben|/Users/PRIVATE', 'Ben|' + 'x'.repeat(63)]) {
    await assert.rejects(meeting('Ann|Keep names', bad), /Use meeting/);
  }
  assert.deepEqual((await state()).meetings, []);
  const rows = ['Ann|Keep names','Ben|Use arrows too','Codex|Use the same signs on mobile'];
  assert.match(await meeting(...rows), /Recorded/);
  assert.match(await meeting(...rows), /already recorded/);
  await run('meeting','general','Mobile layout','Keep two lines',...rows);
  const result = await state();
  assert.equal(result.meetings.length, 2);
  const [deck, next] = result.meetings;
  assert.notEqual(deck.id, next.id);
  assert.equal(deck.turnId, result.turnId);
  assert.equal(deck.decision, 'Keep both labels');
  assert.deepEqual(deck.attendees, result.assignments);
  assert.deepEqual(deck.lines.map(l => l.actorId), [...deck.attendees,'codex']);
  assert(!JSON.stringify(result).includes('PRIVATE'));
  write(root, {type:'task_complete'});
  assert.deepEqual((await state()).meetings, result.meetings);
  await assert.rejects(meeting(...rows), /active prompt/);
  write(root, {type:'task_started', turn_id:randomUUID()});
  assert.deepEqual((await state()).meetings, []);
});

const start = 1_800_000_000_000;
function fixture(compact = false) {
  const state = { session:'local', active:true, turnId:'prompt', task:'Station signs',
    agents:['a','b','c'].map(id => ({id, name:id.toUpperCase(), status:'working', turnId:id + '-turn'})),
    assignments:['a','b','c'], kickoff:{ id:'prompt', at:start, participants:['a','b','c'] }, meetings:[] };
  const motion = new OfficeMotion(compact), feed = new FloorFeed();
  const slides = [], seen = new Set();
  let now = start;
  function add(id, kind = 'brainstorm') {
    state.meetings.push({ id, turnId:state.turnId, kind, title:'Station colors', decision:'Use orange',
      attendees:['a','b'], at:now, lines:[{actorId:'b',text:'Contrast matters'}, {actorId:'a',text:'Match the logo'}] });
  }
  function advance(ms, visible = true) {
    for (let t = 0; t < ms; t += 25, now += 25) {
      if (t % 600 === 0) {
        const snapshot = feed.read(state, now);
        motion.sync(snapshot, snapshot.employees);
      }
      motion.tick(.025, now, false, visible);
      if (!motion.meetingLine) continue;
      const {slide} = meetingSlide(motion);
      const key = motion.meeting.id + '-' + slide.index;
      if (slides.at(-1)?.key === key) continue;
      assert(!seen.has(key), 'replayed slide ' + key);
      seen.add(key);
      if (motion.meeting.turnId) assert(!motion.meetingSeats.has('c'));
      slides.push({ key, speaker:slide.speaker, text:slide.message });
    }
  }
  return {state, motion, slides, add, advance};
}

for (const compact of [false,true]) test((compact ? 'compact' : 'wide') + ' discussion replaces an unpresented kickoff and queues the decision after the prompt finishes', () => {
  const f = fixture(compact);
  f.advance(3200);
  assert(f.motion.meeting);
  assert.equal(f.slides.length, 0);
  f.add('ideas');
  f.add('choice', 'general');
  f.advance(3000, false);
  f.state.active = false;
  f.advance(55_000);
  assert.deepEqual(f.slides.map(s => s.key), ['ideas-0','ideas-1','ideas-2','ideas-3','choice-0','choice-1','choice-2','choice-3']);
  assert.deepEqual(f.slides.slice(0,4).map(s => s.speaker), ['Codex','B','A','Decision']);
  assert.equal(f.slides.at(-1).text, 'Use orange');
  assert.equal(f.motion.meeting, null);
});

test('a later discussion waits for a kickoff already presenting, then stops at a different prompt', () => {
  const f = fixture();
  f.advance(13_000);
  assert(f.slides.length);
  f.add('second','general');
  f.advance(16_000);
  assert.deepEqual(f.slides.slice(0,5).map(s => s.key), ['prompt-0','prompt-1','prompt-2','prompt-3','second-0']);
  f.state.turnId = 'next';
  f.advance(2000);
  assert.equal(f.motion.meeting, null);
  assert.equal(f.motion.pendingMeeting, null);
});

test('refresh remembers only the presented deck IDs and skips replays', t => {
  const saved = new Map(), previous = globalThis.window;
  globalThis.window = {sessionStorage:{getItem:key => saved.get(key), setItem:(key, value) => saved.set(key, value)}};
  t.after(() => previous === undefined ? delete globalThis.window : (globalThis.window = previous));
  const f = fixture();
  f.add('ideas');
  f.add('decision','general');
  f.advance(48_000);
  assert.equal(f.slides.length, 8);
  assert.deepEqual(JSON.parse(saved.get('codex-office-meetings')), ['ideas','decision']);
  const again = fixture();
  again.state.meetings = f.state.meetings;
  again.advance(48_000);
  assert.deepEqual(again.slides, []);
});
