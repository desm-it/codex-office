import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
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
  const thread = randomUUID(), child = randomUUID(), rootTurn = randomUUID(), firstTurn = randomUUID(), timestamp = new Date().toISOString();
  const env = { HOME: home, USERPROFILE: home, CODEX_HOME: join(home, '.codex'), CODEX_THREAD_ID: thread, PATH: process.env.PATH };
  const sessions = join(env.CODEX_HOME, 'sessions', ...timestamp.slice(0, 10).split('-'));
  mkdirSync(project, { recursive: true });
  mkdirSync(sessions, { recursive: true });
  cpSync(source, skill, { recursive: true });
  const sessionPath = id => join(sessions, `rollout-${timestamp.slice(0, 19).replaceAll(':', '-')}-${id}.jsonl`);
  const append = (id, fields, events) => {
    const rows = [{type:'session_meta', payload:{id, session_id:thread, cwd:project, timestamp, ...fields}},
      ...events.map(payload => ({type:'event_msg', payload}))];
    writeFileSync(sessionPath(id),
      rows.map(row => JSON.stringify({timestamp, ...row})).join('\n') + '\n');
  };
  append(thread, {}, [{type:'task_started', turn_id:rootTurn}, {type:'item_completed', thread_id:thread,
    item:{type:'SubAgentActivity', kind:'started', agent_thread_id:child, agent_path:'/root/ada'}}]);
  append(child, {parent_thread_id:thread, thread_source:'subagent', agent_path:'/root/ada'},
    [{type:'task_started', turn_id:firstTurn, root_turn_id:rootTurn}, {type:'task_complete', turn_id:firstTurn}]);
  const office = async (...args) => (await run('sh', [join(skill, 'open.sh'), ...args], {cwd:project, env, timeout:15000})).stdout.trim();
  try {
    const workflow = readFileSync(join(skill, 'SKILL.md'), 'utf8');
    assert.match(workflow, /open\.sh/);
    // Contract checks tolerate changes in headings, sentence order and wording.
    assert.match(workflow, /(?:website|site)/i);
    assert.match(workflow, /(?:separate|distinct)[^\n]*(?:designer|design)[^\n]*(?:developer|development)/i);
    assert.match(workflow, /(?:deliverables|ownership)/i);
    assert.match(workflow, /(?:recheck|re-check|check again)/i);
    assert.match(workflow, /(?:follow-up|reassign)/i);
    assert.match(workflow, /(?:capacity|slots?)/i);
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
    const completed = JSON.parse(await office('roster')).find(person => person.name === 'Ada');
    assert.equal(completed.status, 'complete');
    assert.equal(completed.grade, 'excellent');
    const secondTurn = randomUUID();
    appendFileSync(sessionPath(child), JSON.stringify({timestamp:new Date(Date.now() + 1000).toISOString(),
      type:'event_msg', payload:{type:'task_started', turn_id:secondTurn, root_turn_id:rootTurn}}) + '\n');
    await office('brief', 'Portable task', 'Ada|Engineer|Implement the next feature');
    const reassigned = JSON.parse(await office('roster')).find(person => person.name === 'Ada');
    assert.equal(reassigned.status, 'working');
    assert.equal(reassigned.task, 'Implement the next feature');
    assert.equal(reassigned.grade, null);

    assert.equal(await office('status'), url);
  } finally {
    await office('stop').catch(() => {});
    rmSync(root, {recursive:true, force:true});
  }
});
