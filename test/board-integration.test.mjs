import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { appendFileSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { OfficeFeed } from '../plugins/codex-office/feed.mjs';
import { OfficeReviews } from '../plugins/codex-office/reviews.mjs';
import { FloorFeed } from '../plugins/codex-office/viewer/feed.mjs';

test('a persisted verdict checks off only its original native assignment after worker reuse', async t => {
  const cwd = realpathSync(mkdtempSync(join(tmpdir(), 'office-board-')));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  const root = randomUUID();
  const worker = randomUUID();
  let time = Date.now();
  function append(thread, type, payload) {
    const row = { timestamp: new Date(++time).toISOString(), type, payload };
    appendFileSync(join(cwd, 'rollout-' + thread + '.jsonl'), JSON.stringify(row) + '\n');
  }
  function event(thread, type, payload = {}) {
    append(thread, 'event_msg', { type, ...payload });
  }
  function start(thread, parent) {
    const turn_id = randomUUID();
    event(thread, 'task_started', { turn_id, ...(parent && { root_turn_id: parent }) });
    return turn_id;
  }
  const openOffice = () => new OfficeFeed({ sessions: cwd, threadId: root, cwd });
  const openReviews = () => new OfficeReviews({ directory: join(cwd, 'reviews'), key: root, now: () => time });
  let office = openOffice();
  let reviews = openReviews();
  let viewer = new FloorFeed();
  const state = () => office.snapshot();
  async function board() {
    return viewer.read(reviews.snapshot(await state(), { advance: false }), time).checklist;
  }
  const rowStates = async () => (await board()).tasks.map(row => row.state);

  append(root, 'session_meta', { id: root, cwd });
  const initial = start(root);
  event(root, 'item_completed', { item: {
    type: 'SubAgentActivity', kind: 'started', agent_thread_id: worker, agent_path: '/root/ada',
  } });
  append(worker, 'session_meta', { id: worker, cwd, parent_thread_id: root, agent_nickname: 'Ada' });
  assert.deepEqual(await rowStates(), []);
  const first = start(worker, initial);
  assert.deepEqual(await rowStates(), ['active']);
  event(worker, 'task_complete', { turn_id: first });
  event(root, 'task_complete', { turn_id: initial });
  assert.equal((await board()).state, 'review');
  reviews.grade(await state(), 'Ada', 'excellent');
  assert.equal((await board()).state, 'done');

  const next = start(root);
  assert.deepEqual(await rowStates(), []);
  time += 60_000;
  const second = start(worker, next);
  for (const type of ['task_complete', 'task_failed', 'turn_aborted', 'error']) {
    event(worker, type, { turn_id: first });
    event(root, type, { turn_id: initial });
    assert.deepEqual(await rowStates(), ['active']);
    assert.equal((await state()).active, true);
  }
  event(worker, 'task_complete', { turn_id: second });
  event(root, 'task_complete', { turn_id: next });
  office = openOffice();
  reviews = openReviews();
  viewer = new FloorFeed();
  assert.deepEqual(await rowStates(), ['review']);
  reviews.grade(await state(), 'Ada', 'adequate');
  assert.deepEqual(await rowStates(), ['done']);
});
