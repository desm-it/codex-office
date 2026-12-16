import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const launcher = fileURLToPath(new URL('../plugins/codex-office/office.mjs', import.meta.url));
const run = promisify(execFile);

function chat(home, project, name) {
  const cwd = join(home, project);
  const thread = randomUUID();
  const child = randomUUID();
  const env = { HOME: home, USERPROFILE: home, CODEX_HOME: join(home, 'lab'), CODEX_THREAD_ID: thread };
  const timestamp = new Date().toISOString();
  const folder = join(env.CODEX_HOME, 'sessions', ...timestamp.slice(0, 10).split('-'));
  mkdirSync(cwd, { recursive: true });
  mkdirSync(folder, { recursive: true });
  function write(id, fields, events) {
    const meta = { type: 'session_meta', payload: { id, session_id: thread, cwd, timestamp, ...fields } };
    const rows = [meta, ...events.map(payload => ({ type: 'event_msg', payload }))];
    const path = join(folder, 'rollout-' + timestamp.slice(0, 19).replaceAll(':', '-') + '-' + id + '.jsonl');
    writeFileSync(path, rows.map(row => JSON.stringify({ timestamp, ...row })).join('\n') + '\n');
  }
  const agent_path = '/root/' + name;
  write(thread, {}, [
    { type: 'task_started' },
    { type: 'item_completed', thread_id: thread,
      item: { type: 'SubAgentActivity', kind: 'started', agent_thread_id: child, agent_path } },
  ]);
  write(child, { parent_thread_id: thread, thread_source: 'subagent', agent_path }, [{ type: 'task_started' }]);
  return async (...args) => {
    const { stdout } = await run(process.execPath, [launcher, ...args], { cwd, env, timeout: 15_000 });
    return stdout.trim();
  };
}

const request = (url, options) => fetch(url, { signal: AbortSignal.timeout(3000), redirect: 'error', ...options });
async function state(url) {
  const response = await request(new URL('state.json', url));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  return response.json();
}

test('parallel opens share a viewer, and each project and chat has an independent lifetime', async () => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'office-launch-')));
  const a = chat(home, 'Project A', 'nora');
  const b = chat(home, 'Project B', 'maya');
  const sibling = chat(home, 'Project A', 'sam');
  try {
    const [url, again] = await Promise.all([a('open'), a('open')]);
    assert.equal(url, again);
    assert.equal(await a('status'), url);
    assert.equal(new URL(url).hostname, '127.0.0.1');
    assert.equal((await request(url)).status, 200);
    const [other, sameProject] = await Promise.all([b('open'), sibling('open')]);
    assert.equal(new Set([url, other, sameProject]).size, 3);
    for (const [view, project, name] of [[url, 'Project A', 'Nora'], [other, 'Project B', 'Maya'],
      [sameProject, 'Project A', 'Sam']]) {
      const current = await state(view);
      assert.equal(current.project, project);
      assert.deepEqual(current.agents.map(worker => worker.name), [name]);
    }

    // Neither the bare port nor a capability from another office grants access.
    assert.equal((await request(new URL('/state.json', url))).status, 404);
    assert.equal((await request(new URL(new URL(other).pathname + 'state.json', url))).status, 404);
    assert.equal((await request(url + 'state.json', { headers: { Origin: 'https://example.org' } })).status, 404);

    await a('brief', 'Ship the page', 'Nora|Researcher|Check sources', 'Imaginary|QA|Hidden');
    for (const target of ['brief', 'stop', 'state.json', 'api/chat-dispatch']) {
      const denied = await request(url + target, { method: 'POST', body: '["Overwrite"]' });
      assert.equal(denied.status, 405);
    }
    const updated = await state(url);
    assert.equal(updated.task, 'Ship the page');
    assert.deepEqual(updated.agents.map(({ name, role, task }) => [name, role, task]),
      [['Nora', 'Researcher', 'Check sources']]);
    assert.notEqual((await state(other)).task, updated.task);
    assert.notEqual((await state(sameProject)).task, updated.task);

    await a('stop');
    await assert.rejects(a('status'), /no open office/i);
    await assert.rejects(request(url + 'state.json'));
    assert.equal((await state(other)).agents[0].name, 'Maya');
    assert.equal(await sibling('status'), sameProject);
  } finally {
    await Promise.allSettled([a('stop'), b('stop'), sibling('stop')]);
    rmSync(home, { recursive: true, force: true });
  }
});
