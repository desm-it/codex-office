import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const source = fileURLToPath(new URL('../plugins/codex-office', import.meta.url));

test('standalone skill works in an unrelated project and isolated home', async () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'office portable ')));
  const home = join(root, 'home'), project = join(root, 'unrelated project');
  const skill = join(home, '.agents', 'skills', 'codex-office');
  const thread = randomUUID(), child = randomUUID(), timestamp = new Date().toISOString();
  const env = { HOME: home, USERPROFILE: home, CODEX_HOME: join(home, '.codex'), CODEX_THREAD_ID: thread, PATH: process.env.PATH };
  const sessions = join(env.CODEX_HOME, 'sessions', ...timestamp.slice(0, 10).split('-'));
  mkdirSync(project, { recursive: true });
  mkdirSync(sessions, { recursive: true });
  cpSync(source, skill, { recursive: true });
  const append = (id, fields, events) => {
    const rows = [{type:'session_meta', payload:{id, session_id:thread, cwd:project, timestamp, ...fields}},
      ...events.map(payload => ({type:'event_msg', payload}))];
    writeFileSync(join(sessions, `rollout-${timestamp.slice(0, 19).replaceAll(':', '-')}-${id}.jsonl`),
      rows.map(row => JSON.stringify({timestamp, ...row})).join('\n') + '\n');
  };
  append(thread, {}, [{type:'task_started'}, {type:'item_completed', thread_id:thread,
    item:{type:'SubAgentActivity', kind:'started', agent_thread_id:child, agent_path:'/root/ada'}}]);
  append(child, {parent_thread_id:thread, thread_source:'subagent', agent_path:'/root/ada'},
    [{type:'task_started'}, {type:'task_complete'}]);
  const office = async (...args) => (await run('sh', [join(skill, 'open.sh'), ...args], {cwd:project, env, timeout:15000})).stdout.trim();
  try {
    assert.match(readFileSync(join(skill, 'SKILL.md'), 'utf8'), /open\.sh/);
    if (existsSync(join(skill, 'plugin.json'))) {
      assert.equal(JSON.parse(readFileSync(join(skill, 'plugin.json'), 'utf8')).name, 'codex-office');
      assert.match(readFileSync(join(skill, 'skills/open/SKILL.md'), 'utf8'), /\.\.\/\.\.\/SKILL\.md/);
    }
    const url = await office('open');
    assert.equal(new URL(url).hostname, '127.0.0.1');
    assert.equal((await fetch(url)).status, 200);
    await office('brief', 'Portable task', 'Ada|Engineer|Inspect portability');
    await office('review', 'Ada', 'excellent');
    const response = await fetch(new URL('state.json', url));
    assert.equal(response.status, 200);
    const state = await response.json();
    assert.equal(state.task, 'Portable task');
    assert.equal(state.agents[0].name, 'Ada');
    assert.equal(state.agents[0].lastVerdict.verdict, 'excellent');
    assert.equal(await office('status'), url);
  } finally {
    await office('stop').catch(() => {});
    rmSync(root, {recursive:true, force:true});
  }
});
