import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { appendFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { FloorFeed } from '../plugins/codex-office/viewer/feed.mjs';

const launcher = fileURLToPath(new URL('../plugins/codex-office/office.mjs', import.meta.url));
const run = promisify(execFile);

function fixture() {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'office-late-hire-')));
  const cwd = join(home, 'Test project');
  const root = randomUUID();
  const env = { HOME: home, USERPROFILE: home, CODEX_HOME: join(home, 'lab'), CODEX_THREAD_ID: root };
  const timestamp = new Date().toISOString();
  const day = join(env.CODEX_HOME, 'sessions', ...timestamp.slice(0, 10).split('-'));
  mkdirSync(cwd, { recursive: true });
  mkdirSync(day, { recursive: true });
  const file = id => join(day, 'rollout-' + timestamp.slice(0, 19).replaceAll(':', '-') + '-' + id + '.jsonl');
  const append = (id, type, payload) => {
    appendFileSync(file(id), JSON.stringify({ timestamp: new Date().toISOString(), type, payload }) + '\n');
  };
  const event = (id, type, data = {}) => append(id, 'event_msg', { type, thread_id: id, ...data });
  const meta = (id, data = {}) => append(id, 'session_meta', { id, session_id: id, timestamp, cwd, ...data });
  const office = async (...args) => {
    const { stdout } = await run(process.execPath, [launcher, ...args], { cwd, env, timeout: 15_000 });
    return stdout.trim();
  };
  meta(root);
  event(root, 'task_started');
  return { home, root, append, event, meta, office };
}

async function state(url) {
  const response = await fetch(url + 'state.json', { signal: AbortSignal.timeout(3000), redirect: 'error' });
  assert.equal(response.status, 200);
  return response.json();
}

function announce(f, parent, child, nickname, format, overrides = {}) {
  const item = format === 'SubAgentActivity'
    ? { type: format, kind: 'started', agent_thread_id: child, agent_path: '/root/' + nickname.toLowerCase() }
    : {
      type: format, tool: 'spawn_agent', status: 'completed', sender_thread_id: parent,
      receiver_thread_ids: [child], receiver_agents: [{ thread_id: child, agent_nickname: nickname }],
      agents_states: { [child]: 'pending_init' }, prompt: 'PRIVATE_TASK_MARKER', ...overrides,
    };
  f.event(parent, 'item_completed', { item });
}

function begin(f, parent, child, nickname, format) {
  const agent_path = format === 'SubAgentActivity' ? '/root/' + nickname.toLowerCase() : null;
  const spawn = { parent_thread_id: parent, agent_nickname: nickname, agent_path };
  f.meta(child, {
    session_id: parent, thread_source: 'subagent', ...spawn,
    source: { subagent: { thread_spawn: spawn } },
  });
  f.append(child, 'event_msg', { type: 'task_started', turn_id: randomUUID() });
  f.event(child, 'thread_settings_applied');
}

for (const format of ['SubAgentActivity', 'CollabAgentToolCall']) {
  test(format + ' joins an already-open floor and keeps one desk through completion', async () => {
    const f = fixture();
    try {
      const url = await f.office('open');
      const floor = new FloorFeed();
      const read = async () => floor.read(await state(url));
      const brief = () => f.office('brief', 'Launch checks', 'Novak|QA specialist|Check the landing page');
      assert.deepEqual((await read()).employees, []);

      // Another chat has a worker with the same name, but cannot satisfy this brief.
      const sibling = randomUUID();
      const unrelated = randomUUID();
      f.meta(sibling);
      f.event(sibling, 'task_started');
      announce(f, sibling, unrelated, 'Novak', format);
      begin(f, sibling, unrelated, 'Novak', format);
      if (format === 'CollabAgentToolCall') {
        for (const override of [{ sender_thread_id: sibling }, { tool: 'wait_agent' }]) {
          const invalid = randomUUID();
          announce(f, f.root, invalid, 'Other', format, override);
          begin(f, f.root, invalid, 'Other', format);
        }
      }
      assert.match(await brief(), /\b0\/1 visible\b/);
      assert.deepEqual((await read()).employees, []);

      // Both the launcher process and the floor instance must stay open throughout.
      const child = randomUUID();
      announce(f, f.root, child, 'Novak', format);
      // At least one poll can happen before Codex creates the child file.
      assert.deepEqual((await read()).employees, []);
      begin(f, f.root, child, 'Novak', format);
      const joined = await read();
      assert.equal(joined.employees.length, 1);
      const [worker] = joined.employees;
      assert.equal(worker.name, 'Novak');
      assert.equal(worker.role, 'QA specialist');
      assert.equal(worker.task, 'Check the landing page');
      assert.equal(worker.result, 'working');
      assert.ok(worker.arrival?.key);
      assert.ok(Number.isInteger(worker.seat));
      assert.match(await brief(), /\b1\/1 visible\b/);

      const kind = format === 'SubAgentActivity' ? 'web_search' : 'web.search';
      f.event(child, 'item_completed', { item: { type: 'Extension', kind } });
      const active = await state(url);
      assert.doesNotMatch(JSON.stringify(active), /PRIVATE_TASK_MARKER/);
      assert.equal(active.agents.length, 1);
      assert.equal(active.agents[0].id, worker.id);
      assert.match(active.agents[0].detail, /search|sources/i);

      f.event(child, 'task_complete');
      const done = await read();
      assert.equal(done.employees.length, 1);
      const [finished] = done.employees;
      assert.equal(finished.id, worker.id);
      assert.equal(finished.seat, worker.seat);
      assert.equal(finished.result, 'complete');
      assert.ok(finished.handoff);
      assert.equal(await f.office('status'), url);
    } finally {
      await f.office('stop').catch(() => {});
      rmSync(f.home, { recursive: true, force: true });
    }
  });
}

test('only the coordinator grades delivered work, once per assignment across restarts', async () => {
  const f = fixture();
  try {
    const child = randomUUID();
    announce(f, f.root, child, 'Ada', 'CollabAgentToolCall');
    begin(f, f.root, child, 'Ada', 'CollabAgentToolCall');
    let url = await f.office('open');
    const brief = () => f.office('brief', 'Launch', 'Ada|Engineer|Fix focus');
    await brief();
    const start = await state(url);
    await brief();
    assert.ok(start.agents[0].assignmentId);
    assert.equal((await state(url)).agents[0].assignmentId, start.agents[0].assignmentId);
    const review = () => f.office('review', 'Ada', 'changes', 'Focus lost', 'Restore focus');
    await assert.rejects(review());
    f.event(child, 'task_complete');
    const denied = await fetch(url+'review', {method:'POST',body:'["Ada","excellent"]'});
    assert.equal(denied.status,405);
    assert.equal((await state(url)).agents[0].reviewCount,0);
    await review();
    assert.equal((await state(url)).agents[0].warning.nextStep,'Restore focus');
    await f.office('stop');
    url = await f.office('open');
    assert.equal(JSON.parse(await review()).duplicate,true);
    assert.equal((await state(url)).agents[0].reviewCount,1);
    f.event(f.root, 'task_started', {turn_id:randomUUID()});
    f.event(child, 'task_started', {turn_id:randomUUID()});
    await f.office('brief','Revise', 'Ada|Engineer|Restore focus');
    const next = await state(url);
    assert.notEqual(next.agents[0].turnId,start.agents[0].turnId);
    assert.equal(next.agents[0].task,'Restore focus');
    f.event(child, 'task_complete');
    await f.office('review','Ada','adequate','--corrected');
    const revised = (await state(url)).agents[0];
    assert.equal(revised.reviewCount,2);
    assert.equal(revised.usefulness,1);
    assert.equal(revised.warning.corrected,true);
  } finally {
    await f.office('stop').catch(() => {});
    rmSync(f.home, {recursive:true,force:true});
  }
});
