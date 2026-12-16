import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { appendFileSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { OfficeFeed } from '../plugins/codex-office/feed.mjs';

function fixture(t) {
  const cwd = realpathSync(mkdtempSync(join(tmpdir(), 'office-collab-')));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  const root = randomUUID();
  const turns = new Map();
  let time = Date.now() - 10_000;
  const append = (id, type, payload, at = ++time) => {
    const row = { timestamp: new Date(at).toISOString(), type, payload };
    appendFileSync(join(cwd, 'rollout-' + id + '.jsonl'), JSON.stringify(row) + '\n');
    return at;
  };
  const event = (id, type, data, at) => append(id, 'event_msg', { type, ...data }, at);
  const task = (id, attribution = {}, at) => {
    turns.set(id, randomUUID());
    return event(id, 'task_started', { turn_id: turns.get(id), ...attribution }, at);
  };
  const activity = (to, kind, extra = {}) => ({
    type: 'SubAgentActivity', kind, agent_thread_id: to, id: randomUUID(), ...extra,
  });
  const item = (id, item, extra = {}) => event(id, 'item_completed', {
    thread_id: id, turn_id: turns.get(id), item, ...extra,
  });
  const hire = (name, parent = root, data = {}) => {
    const id = randomUUID();
    item(parent, activity(id, 'started', { agent_path: '/root/' + name }));
    append(id, 'session_meta', { id, cwd, parent_thread_id: parent, agent_nickname: name, ...data });
    return id;
  };
  const assigned = (id, parent = turns.get(root), at) => task(id, {
    root_turn_id: parent,
    turn_attribution: { turn_trigger: 'composer', parent_turn_id: parent, root_turn_id: parent, initiating_agent_path: '/root' },
  }, at);
  const open = () => new OfficeFeed({ sessions: cwd, threadId: root, cwd });
  append(root, 'session_meta', { id: root, cwd });
  task(root);
  return { cwd, root, turns, append, event, task, activity, item, hire, assigned, open };
}

test('one kickoff per active root turn uses genuine child starts, including reused and fast workers', async t => {
  const f = fixture(t);
  const feed = f.open();
  const a = f.hire('Ada'), b = f.hire('Bo');
  const at = f.assigned(b);
  f.event(b, 'task_complete');
  assert.equal((await feed.snapshot()).kickoff, null);
  f.assigned(a);
  const one = await feed.snapshot();
  const [ada, bo] = one.agents.map(agent => agent.id);
  assert.deepEqual(one.kickoff, { id: one.turnId, at, participants: [bo, ada] });
  f.assigned(b);
  assert.deepEqual((await feed.snapshot()).kickoff, one.kickoff);
  assert.deepEqual((await f.open().snapshot()).kickoff, one.kickoff);
  f.event(f.root, 'task_complete');
  assert.equal((await feed.snapshot()).kickoff, null);

  const old = f.turns.get(f.root);
  f.task(f.root);
  for (const id of [a, b]) f.item(f.root, f.activity(id, 'interacted'));
  const next = f.assigned(a);
  f.assigned(b, old); // A delayed start belonging to a different prompt.
  assert.equal((await feed.snapshot()).kickoff, null);
  f.assigned(b);
  const two = await feed.snapshot();
  assert.notEqual(two.turnId, one.turnId);
  assert.deepEqual(two.kickoff, { id: two.turnId, at: next, participants: [ada, bo] });
  f.event(f.root, 'turn_aborted');
  assert.equal((await feed.snapshot()).kickoff, null);
});

test('old app starts use the parent time window and cannot promote nested or inherited threads', async t => {
  const f = fixture(t);
  const team = [f.hire('Ada'), f.hire('Bo')];
  const nested = f.hire('Nested', team[0]);
  const impostor = f.hire('Other', f.root, { parent_thread_id: randomUUID() });
  const inherited = f.hire('Copy', f.root, { subagent_history_start_ordinal: 2 });
  const a = f.task(team[0]);
  for (const id of [nested, impostor, inherited]) f.task(id);
  const feed = f.open();
  assert.equal((await feed.snapshot()).kickoff, null);
  f.task(team[1]);
  const launched = await feed.snapshot();
  assert.equal(launched.kickoff.at, a);
  assert.equal(launched.kickoff.participants.length, 2);
  f.task(f.root);
  f.task(team[0]);
  f.item(f.root, f.activity(team[1], 'interacted'));
  assert.equal((await feed.snapshot()).kickoff, null);
  f.task(team[1]);
  assert.equal((await feed.snapshot()).kickoff.participants.length, 2);
});

test('a later assignment can share work without triggering an opening brainstorm', async t => {
  const f = fixture(t);
  const a = f.hire('Ada'), b = f.hire('Bo');
  const at = f.assigned(a);
  f.task(b, {}, at + 60_000);
  f.event(b, 'item_completed', {thread_id:b, item:f.activity(a, 'interacted')}, at + 61_000);
  const state = await f.open().snapshot();
  assert.equal(state.kickoff, null);
  assert.equal(state.handoffs.length, 1);
});

test('a kickoff message can wait up to ten seconds for the first verified recipient start', async t => {
  const f = fixture(t);
  const a = f.hire('Ada'), b = f.hire('Bo'), c = f.hire('Cy');
  f.assigned(a);
  const sent = f.item(a, f.activity(b, 'interacted', { prompt: 'PRIVATE' }));
  const edge = f.item(a, f.activity(c, 'interacted'));
  const feed = f.open();
  assert.deepEqual((await feed.snapshot()).handoffs, []);
  f.assigned(b, undefined, sent + 4400);
  f.assigned(c, undefined, edge + 10_000);
  const state = await feed.snapshot();
  const [fromId, bo, cy] = state.kickoff.participants;
  assert.deepEqual(state.handoffs.map(({ id, ...event }) => event), [
    { fromId, toId: bo, at: sent + 4400, kind: 'report', source: 'message' },
    { fromId, toId: cy, at: edge + 10_000, kind: 'report', source: 'message' },
  ]);
  assert.deepEqual((await f.open().snapshot()).handoffs, state.handoffs);
  f.assigned(b, undefined, edge + 11_000);
  assert.deepEqual((await feed.snapshot()).handoffs, [state.handoffs[1]]);
  f.assigned(a, undefined, edge + 12_000);
  assert.deepEqual((await feed.snapshot()).handoffs, []);
});

test('the early-message grace period excludes stale, unrelated and post-kickoff assignments', async t => {
  const f = fixture(t);
  const a = f.hire('Ada'), b = f.hire('Bo'), c = f.hire('Cy'), d = f.hire('Dee');
  const at = f.assigned(a);
  const sent = f.item(a, f.activity(b, 'interacted'));
  f.assigned(b, undefined, sent + 10_001);
  f.item(a, f.activity(c, 'interacted'));
  f.assigned(c, randomUUID(), at + 1000);
  f.event(a, 'item_completed', {thread_id:a, item:f.activity(d, 'interacted')}, at + 44_000);
  f.assigned(d, undefined, at + 45_001);
  const state = await f.open().snapshot();
  assert.equal(state.kickoff.participants.length, 2);
  assert.deepEqual(state.handoffs, []);
});

test('native sender metadata yields one opaque peer report per delivery, with no message bodies', async t => {
  const f = fixture(t);
  const a = f.hire('Ada'), b = f.hire('Bo'), c = f.hire('Cy');
  f.assigned(a);
  f.assigned(b);
  const send = f.activity(b, 'interacted', { agent_path: '/root/PRIVATE_PATH', prompt: 'PRIVATE_TASK' });
  f.append(a, 'response_item', { type: 'function_call', name: 'send_message', call_id: send.id, arguments: 'PRIVATE_ARGS' });
  f.append(b, 'inter_agent_communication_metadata', { trigger_turn: false });
  f.append(b, 'response_item', { type: 'agent_message', author: '/root/a', recipient: '/root/b', content: ['PRIVATE_TEXT'] });
  f.event(b, 'agent_message', { phase: 'commentary', author: '/root/a', recipient: '/root/b', message: 'PRIVATE_TEXT' });
  f.event(a, 'item_started', { item: send });
  f.item(a, send, { thread_id: b });
  f.item(a, send, { thread_id: null });
  f.item(a, send, { turn_id: randomUUID() });
  f.item(a, { ...send, status: 'failed' });
  for (const id of [a, f.root, c, randomUUID()]) f.item(a, f.activity(id, 'interacted'));
  const feed = f.open();
  assert.deepEqual((await feed.snapshot()).handoffs, []);
  const at = f.item(a, send);
  f.item(a, send);
  const state = await feed.snapshot();
  const [fromId, toId] = state.kickoff.participants;
  const id = state.handoffs[0].id;
  assert.deepEqual(state.handoffs, [{ id, fromId, toId, at, kind: 'report', source: 'message' }]);
  assert.match(id, /^[0-9a-f]{20}$/);
  for (const value of ['PRIVATE_', a, b, c, send.id, ...f.turns.values()]) {
    assert(!JSON.stringify(state).includes(value));
  }
  assert.deepEqual((await f.open().snapshot()).handoffs, state.handoffs);
  f.task(f.root);
  f.assigned(a);
  f.assigned(b);
  assert.deepEqual((await feed.snapshot()).handoffs, []);
});

test('legacy completed collaboration sends stay between verified peers and never discover threads', async t => {
  const f = fixture(t);
  const a = f.hire('Ada'), b = f.hire('Bo');
  f.task(a);
  f.task(b);
  const unknown = randomUUID();
  f.append(unknown, 'session_meta', { id: unknown, cwd: f.cwd, parent_thread_id: a, agent_nickname: 'Unknown' });
  const send = {
    type: 'CollabAgentToolCall', sender_thread_id: a, receiver_thread_ids: [b, unknown],
    tool: 'send_input', status: 'completed', prompt: 'PRIVATE', id: randomUUID(),
  };
  for (const change of [{ tool: 'wait_agent' }, { sender_thread_id: b }, { status: 'failed' }]) {
    f.item(a, { ...send, ...change });
  }
  const feed = f.open();
  assert.deepEqual((await feed.snapshot()).handoffs, []);
  f.item(a, send);
  const result = await feed.snapshot();
  assert.equal(result.agents.length, 2);
  assert.equal(result.handoffs.length, 1);
  assert.equal(result.handoffs[0].toId, result.agents[1].id);
  assert(!JSON.stringify(result).includes('PRIVATE'));
});

test('the checklist follows this prompt through solo work, late starts, reuse and completion', async t => {
  const f = fixture(t);
  const a = f.hire('Ada'), b = f.hire('Bo'), c = f.hire('Cy');
  const initial = f.turns.get(f.root);
  f.assigned(a);
  f.event(a, 'task_complete');
  f.assigned(b);
  f.event(f.root, 'task_complete');
  const feed = f.open();
  const [ada, bo, cy] = (await feed.snapshot()).agents.map(agent => agent.id);
  f.task(f.root);
  assert.deepEqual((await feed.snapshot()).assignments, []);
  f.item(f.root, f.activity(a, 'interacted'));
  assert.deepEqual((await feed.snapshot()).assignments, []);
  const at = f.assigned(b);
  f.assigned(c, initial);
  assert.deepEqual((await feed.snapshot()).assignments, [bo]);
  f.assigned(a, undefined, at + 60_000);
  f.event(f.root, 'task_complete', {}, at + 61_000);
  for (const office of [feed, f.open()]) {
    const snapshot = await office.snapshot();
    assert.deepEqual(snapshot.assignments, [ada, bo]);
    assert.ok(!snapshot.assignments.includes(cy));
    assert.equal(snapshot.kickoff, null);
    assert.equal(snapshot.agents.length, 3);
  }
  f.task(f.root, {}, at + 62_000);
  assert.deepEqual((await feed.snapshot()).assignments, []);
});

test('only an explicitly matching root can put a nested worker on the current task board', async t => {
  const f = fixture(t);
  const a = f.hire('Ada'), b = f.hire('Bo', a);
  f.assigned(a);
  const parent_turn_id = f.turns.get(a);
  f.task(b, { turn_attribution: { parent_turn_id } });
  const feed = f.open();
  const [ada, bo] = (await feed.snapshot()).agents.map(agent => agent.id);
  assert.deepEqual((await feed.snapshot()).assignments, [ada]);
  f.task(b, { turn_attribution: { parent_turn_id, root_turn_id: f.turns.get(f.root) } });
  const state = await feed.snapshot();
  assert.deepEqual(state.assignments, [ada, bo]);
  assert.equal(state.kickoff, null);
});
