import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FloorFeed } from '../plugins/codex-office/viewer/feed.mjs';
import { codexProfile } from '../plugins/codex-office/viewer/crew.mjs';

test('a printout, elapsed review walk, successful tests or refresh cannot mark work approved', () => {
  const agent = { id: 'a', name: 'Aya', task: 'Test alerts', turnId: 't', status: 'working' };
  const state = { session: 'local', agents: [agent], assignments: ['a'], task: 'Ship alerts' };
  let feed = new FloorFeed();
  const check = (now, value, mark) => {
    const result = feed.read(state, now);
    assert.deepEqual(result.checklist.tasks, [{ title: 'Aya · Test alerts', state: value }]);
    assert.equal(result.checklist.state, value);
    assert.equal(codexProfile(result).preview.message[0], mark);
  };
  check(1000, 'active', '›');
  agent.status = 'complete';
  agent.preview = { kind: 'terminal', mode: 'read', content: 'ℹ tests 3\nℹ pass 3\nℹ fail 0' };
  check(2000, 'review', '?');
  check(40_000, 'review', '?');
  check(80_000, 'review', '?');
  feed = new FloorFeed();
  check(81_000, 'review', '?');
  agent.lastVerdict = { employeeId: 'a', turnId: 'old', verdict: 'excellent', id: 'old' };
  check(82_000, 'review', '?');
  agent.lastVerdict = { employeeId: 'b', turnId: 't', verdict: 'excellent', id: 'b' };
  check(83_000, 'review', '?');
  agent.lastVerdict = { employeeId: 'a', turnId: 't', verdict: 'changes', id: 'revise' };
  check(84_000, 'attention', '!');
  agent.turnId = 'revision';
  agent.status = 'working';
  check(85_000, 'active', '›');
  agent.status = 'complete';
  check(86_000, 'review', '?');
  agent.lastVerdict = { employeeId: 'a', turnId: 'revision', verdict: 'adequate', id: 'approved' };
  check(87_000, 'done', '✓');
});

test('desks stay occupied on a new prompt and previous results stay off the board', () => {
  const feed = new FloorFeed();
  const old = { id: 'a', name: 'Ada', turnId: 't', status: 'complete' };
  const late = { id: 'b', name: 'Bo', turnId: 'b', status: 'failed' };
  const state = { session: 'one', agents: [old,late], assignments: [] };
  const empty = feed.read(state);
  assert.equal(empty.employees.length, 2);
  assert.deepEqual(empty.checklist.tasks, []);
  state.assignments = ['b'];
  const board = feed.read(state).checklist;
  assert.equal(board.state, 'attention');
  assert.deepEqual(board.tasks, [{title: 'Bo', state: 'attention'}]);
});
