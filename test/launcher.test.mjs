import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const launcher = fileURLToPath(new URL('../plugins/codex-office/office.mjs', import.meta.url));
const run = promisify(execFile);

function chat(home, project, name, extra = [], teammate) {
  const cwd = join(home, project);
  const thread = randomUUID();
  const child = randomUUID();
  const peer = randomUUID();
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
    ...(teammate ? [{ type:'item_completed', thread_id:thread,
      item:{type:'SubAgentActivity',kind:'started',agent_thread_id:peer,agent_path:'/root/' + teammate} }] : []),
  ]);
  write(child, { parent_thread_id: thread, thread_source: 'subagent', agent_path }, [{ type: 'task_started' }, ...extra]);
  if (teammate) write(peer, {parent_thread_id:thread, thread_source:'subagent', agent_path:'/root/' + teammate},
    [{type:'task_started'}]);
  return async (...args) => {
    const { stdout } = await run(process.execPath, [launcher, ...args], { cwd, env, timeout: 15_000 });
    return stdout.trim();
  };
}

test('a brief labels the real kickoff and handoffs bind two visible assignments without sending work', async () => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'office-collab-')));
  const office = chat(home, 'Team', 'maya', [{type:'task_complete'}], 'sam');
  const other = chat(home, 'Solo', 'sam');
  try {
    const url = await office('open'), solo = await other('open');
    await office('brief', 'Map the line', 'Maya|Designer|Draw a station', 'Sam|Engineer|Place the sign',
      'Ghost|Writer|No such employee');
    const {agents, kickoff, turnId, handoffs} = await state(url);
    assert.equal(kickoff.id, turnId);
    assert.equal(kickoff.title, 'Map the line');
    assert.deepEqual(new Set(kickoff.participants), new Set(agents.map(a => a.id)));
    assert.equal(kickoff.participants.length, 2);
    assert.deepEqual(handoffs, []);
    const args = ['handoff','Maya','Sam','design','Station sign'];
    assert.equal((await request(url + 'handoff',{method:'POST',body:JSON.stringify(args.slice(1))})).status,405);
    await assert.rejects(office('handoff','Maya','Ghost','design','Map'),/two distinct/);
    await assert.rejects(office('handoff','Sam','Sam','report','Map'),/two distinct/);
    await assert.rejects(office('handoff','Sam','Maya','code','Map'),/must be working/);
    await assert.rejects(office('handoff','Maya','Sam','unknown','Map'),/Use handoff/);
    await assert.rejects(office('handoff','Maya','Sam','design',''),/Use handoff/);
    assert.match(await office(...args),/Recorded/);
    assert.match(await office(...args),/already recorded/);
    const updated = await state(url);
    assert.equal(updated.handoffs.length,1);
    const [event] = updated.handoffs;
    const from = agents.find(a => a.name === 'Maya'), to = agents.find(a => a.name === 'Sam');
    assert.deepEqual(event,{id:event.id,at:event.at,fromId:from.id,toId:to.id,fromTurnId:from.turnId,
      toTurnId:to.turnId,kind:'design',source:'handoff',label:'Station sign'});
    assert.deepEqual(updated.agents, agents);
    assert.deepEqual((await state(solo)).handoffs, []);
    assert.equal((await state(solo)).kickoff, null);
  } finally {
    await Promise.allSettled([office('stop'), other('stop')]);
    rmSync(home, {recursive:true,force:true});
  }
});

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

test('design images follow native file URLs, refresh in place, and stay inside their private office', async () => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'office-design-')));
  const path = join(home, 'Design space', 'sketch.office.svg');
  const office = chat(home, 'Design space', 'maya', [
    { type: 'item_completed', item: {type:'ImageView', path:pathToFileURL(path).href} },
    { type: 'task_complete' },
  ]);
  const draw = color => writeFileSync(path, '<svg width="32" height="32"><rect width="32" height="32" fill="' + color + '"/></svg>');
  try {
    draw('red');
    const url = await office('open');
    const preview = async () => (await state(url)).agents[0].preview;
    const first = await preview();
    assert.equal(first.kind, 'image');
    assert.match(first.src, /^\.\/preview\/[a-f0-9]{32}$/);
    const endpoint = new URL(first.src, url);
    const image = await request(endpoint);
    assert.equal(image.headers.get('content-type'), 'image/svg+xml');
    assert.match(image.headers.get('content-security-policy'), /sandbox/);
    assert.match(await image.text(), /fill="red"/);
    assert.equal((await request(new URL('/' + first.src.slice(2), url))).status, 404);
    assert.equal((await request(endpoint, {headers:{ Origin:'https://example.org' }})).status, 404);
    assert.equal((await request(url + 'preview/sketch.office.svg')).status, 404);
    assert.deepEqual(await preview(), first);
    draw('blue');
    const second = await preview();
    assert.notEqual(second.src, first.src);
    assert.equal((await request(endpoint)).status, 404);
    assert.match(await (await request(new URL(second.src, url))).text(), /fill="blue"/);
    rmSync(path);
    assert.equal(await preview(), undefined);
    assert.equal((await request(new URL(second.src, url))).status, 404);
  } finally {
    await office('stop').catch(() => {});
    rmSync(home, { recursive:true, force:true });
  }
});

test('only an explicit local report for an approved completed turn queues one USB trip', async () => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'office-rack-')));
  const done = [{ type:'task_complete' }];
  const a = chat(home, 'Ship', 'sam', done);
  const b = chat(home, 'Revise', 'sam', done);
  try {
    const url = await a('open');
    const other = await b('open');
    assert.equal((await state(url)).deployment, null);
    await assert.rejects(a('deployed', 'Sam'), /approving review/);
    await a('review', 'Sam', 'excellent');
    assert.equal((await state(url)).deployment, null);
    assert.equal((await request(url + 'deployed', {method:'POST', body:'["Sam"]'})).status, 405);
    await assert.rejects(a('deployed', 'Imaginary'), /one visible employee/);
    await b('review', 'Sam', 'changes', 'Missing tests', 'Cover the click');
    await assert.rejects(b('deployed', 'Sam'), /approving review/);
    assert.match(await a('deployed', 'Sam'), /USB animation/);
    const result = await state(url);
    const {deployment, agents:[sam]} = result;
    assert.equal(deployment.turnId, sam.turnId);
    assert.equal(deployment.employeeId, sam.id);
    assert.ok(deployment.at >= sam.lastVerdict.at);
    assert.match(await a('deployed', 'sam'), /already reported/);
    assert.deepEqual((await state(url)).deployment, deployment);
    assert.equal((await state(other)).deployment, null);
    await assert.rejects(a('fire','Sam'), /Use open/);
    assert.equal((await state(url)).agents[0].reviewCount,1);
  } finally {
    await Promise.allSettled([a('stop'), b('stop')]);
    rmSync(home, {recursive:true,force:true});
  }
});

test('roster only reports visible staffing data and grades from this conversation', async () => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'office-roster-')));
  const office = chat(home, 'Team', 'maya', [
    { type:'agent_message', phase:'commentary', message:'PRIVATE_ACTIVITY' },
    { type:'task_complete' },
  ], 'sam');
  const other = chat(home, 'Other', 'maya');
  try {
    await office('open');
    await other('open');
    await office('brief', 'Design', 'Maya|Designer|Draw a station');
    await office('review', 'Maya', 'changes', 'PRIVATE_REASON', 'PRIVATE_NEXT');
    const data = await office('roster');
    assert.doesNotMatch(data, /PRIVATE|127\.0\.0\.1|threadId|preview|admin/);
    const [maya, sam] = JSON.parse(data);
    assert.deepEqual(maya, { name:'Maya', role:'Designer', tier:null, status:'complete',
      task:'Draw a station', assigned:true, points:0, reviews:1, grade:'changes', needsFollowUp:true });
    assert.equal(sam.status, 'working');
    assert.equal(sam.task, null);
    assert.equal(sam.reviews, 0);
    const elsewhere = JSON.parse(await other('roster'));
    assert.equal(elsewhere.length, 1);
    assert.equal(elsewhere[0].grade, null);
    assert.equal(elsewhere[0].needsFollowUp, false);
    assert.equal(elsewhere[0].task, null);
    assert.equal(await office('roster'), data);
  } finally {
    await Promise.allSettled([office('stop'), other('stop')]);
    rmSync(home, {recursive:true, force:true});
  }
});
