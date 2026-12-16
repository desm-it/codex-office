import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { appendFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import { OfficeFeed } from '../plugins/codex-office/feed.mjs';

// Keep every rollout inside an isolated fixture, even when running from a live Codex chat.
function fixture(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'office-feed-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cwd = join(dir, 'Project A');
  const other = join(dir, 'Project B');
  const sessions = join(dir, 'sessions');
  const timestamp = new Date().toISOString();
  const day = join(sessions, ...timestamp.slice(0, 10).split('-'));
  for (const folder of [cwd, other, day]) mkdirSync(folder, { recursive: true });

  const root = randomUUID();
  const child = randomUUID();
  const turn = randomUUID();
  const file = id => join(day, 'rollout-' + timestamp.slice(0, 19).replaceAll(':', '-') + '-' + id + '.jsonl');
  const line = row => JSON.stringify({ timestamp, ...row }) + '\n';
  const append = (id, ...rows) => appendFileSync(file(id), rows.map(line).join(''));
  const meta = (id, extra = {}) => ({
    type: 'session_meta',
    payload: { id, session_id: id, timestamp, cwd, ...extra },
  });
  const event = (type, extra = {}) => ({ type: 'event_msg', payload: { type, turn_id: turn, ...extra } });
  const item = (id, type, extra = {}) => event('item_completed', {
    thread_id: id, item: { id: randomUUID(), type, ...extra },
  });
  const spawn = (name = 'nora', id = child, parent = root) => item(parent, 'SubAgentActivity', {
    kind: 'started', agent_thread_id: id, agent_path: '/root/' + name,
  });
  const childMeta = ({ id = child, parent = root, name = 'nora', ...extra } = {}) => meta(id, {
    session_id: parent, thread_source: 'subagent', parent_thread_id: parent, agent_path: '/root/' + name,
    source: { subagent: { thread_spawn: { parent_thread_id: parent, agent_path: '/root/' + name } } },
    ...extra,
  });
  const start = () => event('task_started', { started_at: Math.floor(Date.now() / 1000) });
  const open = (threadId = root, project = cwd) => new OfficeFeed({ sessions, threadId, cwd: project });
  return { root, child, cwd, other, file, line, append, meta, event, item, spawn, childMeta, start, open };
}

test('opening an office requires an exact thread, metadata identity and workspace', async t => {
  const f = fixture(t);
  f.append(f.root, f.meta(f.root), f.start());
  await assert.rejects(async () => f.open(randomUUID()).snapshot());
  await assert.rejects(async () => f.open(f.root, f.other).snapshot());
  const wrong = randomUUID();
  f.append(wrong, f.meta(randomUUID()), f.start());
  await assert.rejects(async () => f.open(wrong).snapshot());
});

test('two chats in one project and a newer unrelated project stay isolated', async t => {
  const f = fixture(t);
  const sibling = randomUUID();
  const otherRoot = randomUUID();
  f.append(f.root, f.meta(f.root), f.start(), f.spawn());
  f.append(f.child, f.childMeta(), f.start());
  const feed = f.open();
  const before = await feed.snapshot();
  assert.equal(before.active, true);
  assert.equal(before.project, basename(f.cwd));
  assert.deepEqual(before.agents.map(agent => agent.name), ['Nora']);
  for (const [parent, name, cwd] of [[sibling, 'sam', f.cwd], [otherRoot, 'maya', f.other]]) {
    const id = randomUUID();
    f.append(parent, f.meta(parent, { cwd }), f.start(), f.spawn(name, id, parent));
    f.append(id, f.childMeta({ id, parent, name, cwd }), f.start());
  }
  for (const [view, name] of [[feed, 'Nora'], [f.open(sibling), 'Sam'], [f.open(otherRoot, f.other), 'Maya']]) {
    const snapshot = await view.snapshot();
    assert.deepEqual(snapshot.agents.map(agent => agent.name), [name]);
  }
  assert.equal((await feed.snapshot()).agents[0].id, before.agents[0].id);
});

test('forked history with a second session header and fresh timestamps cannot create a ghost worker', async t => {
  const f = fixture(t);
  const ghost = randomUUID();
  f.append(f.root, f.meta(f.root), f.start(), f.spawn());
  f.append(ghost, f.childMeta({ id: ghost, parent: f.child, name: 'ghost' }), f.start());
  const inherited = [
    f.meta(f.root), f.start(),
    f.event('sub_agent_activity', { kind: 'started', agent_thread_id: ghost, agent_path: '/root/ghost' }),
    { type: 'token_usage_record', payload: { thread_token_usage: { total_tokens: 98765 } } },
    f.item(f.root, 'AgentMessage', { content: [{ type: 'text', text: 'INHERITED_TEXT' }] }),
    f.event('turn_aborted'),
  ];
  f.append(f.child, f.childMeta({ subagent_history_start_ordinal: inherited.length + 1 }),
    ...inherited, f.event('thread_settings_applied', { thread_id: f.child }), f.start());
  const snapshot = await f.open().snapshot();
  assert.deepEqual(snapshot.agents.map(agent => [agent.name, agent.status]), [['Nora', 'working']]);
  assert.notEqual(snapshot.agents[0].tokens, 98765);
  assert.ok(!JSON.stringify(snapshot).includes('INHERITED_TEXT'));
});

test('a different parent cannot push updates into a worker desk via a matching child filename', async t => {
  const f = fixture(t);
  const otherParent = randomUUID();
  f.append(f.root, f.meta(f.root), f.start(), f.spawn());
  f.append(f.child, f.childMeta({ parent: otherParent }), f.start(), f.item(f.child, 'AgentMessage', {
    phase: 'commentary', content: [{ type: 'text', text: 'OTHER_OFFICE' }],
  }), f.event('task_complete', { last_agent_message: 'OTHER_OFFICE' }));
  const result = await f.open().snapshot();
  assert.ok(!JSON.stringify(result).includes('OTHER_OFFICE'));
  assert.ok(!result.agents.some(agent => agent.status === 'complete'));
});

test('native worker progression stays stable across an incomplete line and a completed turn', async t => {
  const f = fixture(t);
  f.append(f.root, f.meta(f.root), f.start(), f.spawn());
  f.append(f.child, f.childMeta(), f.start());
  const feed = f.open();
  const [worker] = (await feed.snapshot()).agents;
  assert.equal(worker.status, 'working');
  const end = f.line(f.event('task_complete'));
  const cut = Math.floor(end.length / 2);
  appendFileSync(f.file(f.child), end.slice(0, cut));
  assert.equal((await feed.snapshot()).agents[0].status, 'working');
  appendFileSync(f.file(f.child), end.slice(cut));
  const done = await feed.snapshot();
  assert.equal(done.agents[0].id, worker.id);
  assert.equal(done.agents[0].status, 'complete');
  f.append(f.root, f.event('task_complete'));
  assert.equal((await feed.snapshot()).active, false);
});

test('cancellation is visible as a failure even if the last line is malformed', async t => {
  const f = fixture(t);
  f.append(f.root, f.meta(f.root), f.start(), f.spawn());
  f.append(f.child, f.childMeta(), f.start(), f.event('turn_aborted', { reason: 'interrupted' }));
  appendFileSync(f.file(f.child), '{"payload":');
  assert.equal((await f.open().snapshot()).agents[0].status, 'failed');
});

test('snapshots omit command text, tool output, reasoning, full paths and raw thread IDs', async t => {
  const f = fixture(t);
  f.append(f.root, f.meta(f.root), f.start(), f.spawn());
  f.append(f.child, f.childMeta(), f.start(),
    f.item(f.child, 'CommandExecution', { command: 'echo COMMAND_MARKER', aggregated_output: 'OUTPUT_MARKER' }),
    f.item(f.child, 'Reasoning', { raw_content: 'PRIVATE_MARKER', summary_text: ['SUMMARY_MARKER'] }),
    { type: 'response_item', payload: { type: 'custom_tool_call_output', output: 'TOOL_MARKER' } });
  const result = await f.open().snapshot();
  assert.equal(result.agents.length, 1);
  const raw = JSON.stringify(result);
  for (const marker of ['COMMAND_MARKER', 'OUTPUT_MARKER', 'PRIVATE_MARKER', 'SUMMARY_MARKER', 'TOOL_MARKER',
    f.cwd, f.root, f.child]) assert.equal(raw.includes(marker), false);
});

test('private inputs stay off the cards and malformed commentary cannot stall the feed', async t => {
  const f = fixture(t);
  f.append(f.root, f.meta(f.root), f.start(), f.spawn());
  const message = content => ({ type: 'response_item', payload: { type:'message', role:'assistant', phase:'commentary', content } });
  f.append(f.child, f.childMeta(), f.start(), message('broken'), message([{type:'output_text',text:'Checking /tmp/demo with token=EXAMPLE'}]),
    f.event('error', { message: 'INTERNAL_FAILURE' }));
  const feed = f.open();
  const agent = (await feed.snapshot()).agents[0];
  assert.equal(agent.status,'failed');
  assert.match(agent.detail, /Checking/);
  assert.doesNotMatch(agent.detail, /\/tmp|EXAMPLE|INTERNAL_FAILURE/);
  f.append(f.child, f.start());
  assert.equal((await feed.snapshot()).agents[0].status,'working');
});

test('the usage meter only receives an unexpired Codex window from this parent chat', async t => {
  const f = fixture(t);
  const window = {used_percent: 36.5, window_minutes: 300, resets_at: Math.floor(Date.now()/1000) + 60};
  const usage = (primary, limit_id = 'codex') => f.event('token_count', {
    rate_limits: {limit_id, primary, credits: 'PRIVATE_CREDITS', plan_type:'PRIVATE_PLAN'}
  });
  f.append(f.root, f.meta(f.root), f.start(), f.spawn(), usage({...window, used_percent: 230}),
    usage({...window, resets_at: 10}), usage(window, 'other'));
  f.append(f.child, f.childMeta(), f.start(), usage(window));
  const feed = f.open();
  assert.equal((await feed.snapshot()).usage, null);
  f.append(f.root, usage(window), usage(null), usage({...window,used_percent:99}, 'other'),
    { type:'token_usage_record', payload:{ thread_token_usage:{total_tokens:998} } });
  const result = await feed.snapshot();
  assert.deepEqual(result.usage, {usedPercent:36.5,windowDurationMins:300,resetsAt:window.resets_at});
  assert.equal(result.tokens,998);
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE_/);
  f.append(f.root, usage({...window, used_percent:0}));
  assert.equal((await feed.snapshot()).usage.usedPercent,0);
});

test('native turns have stable private keys and live Codex activity', async t => {
  const f = fixture(t);
  const first = randomUUID();
  f.append(f.root, f.meta(f.root), f.start(), f.spawn());
  f.append(f.child, f.childMeta(), f.event('task_started', {turn_id:first}));
  const feed = f.open();
  const turn = (await feed.snapshot()).agents[0].turnId;
  assert.ok(turn && turn !== first);
  f.append(f.root, f.item(f.root, 'SubAgentActivity', {kind:'interacted',agent_thread_id:f.child}));
  f.append(f.child, f.event('task_complete', {turn_id:first}));
  const done = await feed.snapshot();
  assert.equal(done.detail, 'Briefing the team');
  assert.equal(done.agents[0].turnId,turn);
  assert.equal((await f.open().snapshot()).agents[0].turnId,turn);
  f.append(f.child, f.event('task_started', {turn_id:randomUUID()}));
  assert.notEqual((await feed.snapshot()).agents[0].turnId,turn);
});

test('native read, edit and test previews track a single employee and never replay on polls', async t => {
  const f = fixture(t);
  const path = join(f.cwd, 'screen.js');
  const content = 'function layout() {\n  const width = 25;\n  return width * 2;\n}\n';
  appendFileSync(path, content);
  const command = (command, output) => f.item(f.child, 'CommandExecution', {
    status: 'completed', exit_code: 0, cwd: f.cwd, command: ['/bin/zsh','-lc',command], aggregated_output: output,
  });
  f.append(f.root, f.meta(f.root), f.start(), f.spawn(), f.item(f.root, 'CommandExecution',
    { status: 'completed', exit_code: 0, command: 'cat screen.js', aggregated_output: content }));
  f.append(f.child, f.childMeta(), f.start(), command("sed -n '2,3p' screen.js", content.split('\n').slice(1,3).join('\n')));
  const feed = f.open();
  const first = await feed.snapshot();
  assert.equal(first.preview.title, 'screen.js:1');
  const read = first.agents[0].preview;
  assert.equal(read.mode, 'read');
  assert.equal(read.title, 'screen.js:2');
  assert.equal(read.content, '  const width = 25;\n  return width * 2;');
  f.append(f.child, f.item(f.child, 'FileChange', { status: 'completed', changes: {
    [path]: {type:'update', unified_diff:'@@ -2,2 +2,2 @@\n   const width = 25;\n-  return OLD;\n+  return width * 2;\n'}
  }}));
  const code = (await feed.snapshot()).agents[0].preview;
  assert.equal(code.mode, 'write');
  assert.equal(code.content.slice(-code.added), '  return width * 2;');
  assert.ok(code.content.startsWith('function layout()'));
  assert.ok(code.sequence > read.sequence);
  assert.deepEqual((await feed.snapshot()).agents[0].preview, code);
  f.append(f.child, command('node --test','SECRET_OUTPUT\n✔ handoff\nℹ pass 1\n'), f.event('task_complete'));
  const last = await feed.snapshot();
  assert.equal(last.agents[0].preview.kind, 'terminal');
  assert.equal(last.agents[0].preview.content, '✔ handoff\nℹ pass 1');
  assert.deepEqual(last.preview, first.preview);
  f.append(f.child, f.start());
  assert.equal((await feed.snapshot()).agents[0].preview, undefined);
});

test('screen data excludes inherited work, links, private files and arbitrary stdout', async t => {
  const f = fixture(t);
  const { symlinkSync, linkSync } = await import('node:fs');
  for (const name of ['.env.js', 'credentials.json','app.js']) appendFileSync(join(f.cwd, name), 'HIDDEN_MARKER');
  const outside = join(f.other, 'docs.md');
  appendFileSync(outside, 'HIDDEN_MARKER');
  symlinkSync(outside, join(f.cwd, 'alias.md'));
  linkSync(outside, join(f.cwd, 'hard.md'));
  const read = (name, output = 'HIDDEN_MARKER') => f.item(f.child, 'CommandExecution', {
    command: ['cat',name], status:'completed', exit_code:0, aggregated_output:output,
  });
  f.append(f.root, f.meta(f.root), f.start(), f.spawn());
  f.append(f.child, f.childMeta({subagent_history_start_ordinal: 2}), read('app.js'),
    ...['.env.js','credentials.json', outside,'alias.md','hard.md'].map(name => read(name)));
  const feed = f.open();
  assert.equal((await feed.snapshot()).agents[0].preview, undefined);
  const notes = 'Hello\nconst API_KEY = "PRIVATE_VALUE"\nhttps://example.test/PRIVATE_VALUE\n';
  appendFileSync(join(f.cwd,'notes.md'), notes);
  f.append(f.child, read('notes.md'));
  assert.equal((await feed.snapshot()).agents[0].preview, undefined);
  f.append(f.child, read('notes.md', notes));
  const state = await feed.snapshot();
  assert.match(state.agents[0].preview.content, /Hello/);
  assert.doesNotMatch(JSON.stringify(state), /PRIVATE_VALUE|HIDDEN_MARKER/);
});
