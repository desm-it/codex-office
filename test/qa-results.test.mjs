import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WorkEvents } from '../plugins/codex-office/work-events.mjs';
import { WorkScreen } from '../plugins/codex-office/screens.mjs';
import { FloorFeed } from '../plugins/codex-office/viewer/feed.mjs';
import { renderPreview } from '../plugins/codex-office/viewer/crew.mjs';

const command = (command, aggregated_output, exit_code, status = 'completed') =>
  ({ type: 'CommandExecution', command, aggregated_output, exit_code, status });
const result = (...args) => new WorkEvents().read({ type: 'event_msg',
  payload: { type: 'item_completed', item: command(...args) } });
const success = '✔ Keyboard controls\nℹ tests 3\nℹ suites 0\nℹ pass 3\nℹ fail 0\nℹ skipped 0';
const passed = { status: 'passed', total: 3, passed: 3, failed: 0, skipped: 0 };

test('real runner summaries report actual test counts, not suite or build totals', () => {
  for (const [cmd, output] of [
    [['/bin/zsh','-lc','cd project && node --test'], success],
    ['node --test test/nav.mjs', success.replaceAll('ℹ', '#')],
    ['npx vitest run', 'Test Files  1 passed (1)\nTests  3 passed (3)'],
    ['npm test', 'Test Suites: 1 passed, 1 total\nTests: 3 passed, 3 total'],
    ['python3 -m pytest -q', '\x1b[32m3 passed in 0.24s\x1b[0m'],
  ]) assert.deepEqual(result(cmd, output, 0).qa, passed, String(cmd));
  assert.deepEqual(result('npx jest', 'Tests: 1 failed, 2 skipped, 3 passed, 6 total', 1).qa,
    { status: 'failed', total: 6, passed: 3, failed: 1, skipped: 2 });
  assert.deepEqual(result('pytest', '==== 1 failed, 2 passed in 0.45s ====', 1).qa,
    { status: 'failed', total: 3, passed: 2, failed: 1, skipped: 0 });
});

test('no pass for partial, contradictory, interrupted, zero-test or piped runs', () => {
  for (const [cmd, output, exit, status] of [
    ['node --test', success, undefined], ['node --test', success, 1], ['node --test', success, 0, 'failed'],
    ['node --test', success, 0, 'cancelled'], ['node --test', success + '\nℹ cancelled 1', 0],
    ['node --test', 'not ok 2 - missing route\n' + success, 0], ['node --test', success + '\nℹ fail 0', 0],
    ['node --test', '✔ test\nℹ pass 1\nℹ fail 0', 0], ['node --test', success.replace('pass 3', 'pass 4'), 0],
    ['node --test', 'ℹ tests 0\nℹ pass 0\nℹ fail 0', 0], ['node --test', success + '\n' + success, 0],
    ['npm test', 'Tests: 3 skipped, 3 total', 0], ['npm test', 'Tests: 3 passed, 4 total', 0],
    ['node --test | tail -10', success, 0], ['npm run build', success, 0], ['echo ok', success, 0],
  ]) assert.notEqual(result(cmd, output, exit, status)?.qa?.status, 'passed', cmd + ' ' + output);
  assert.equal(result('node --test', 'ℹ tests 2\nℹ pass 1\nℹ fail 1', 0).qa.status, 'failed');
  assert.deepEqual(result('node --test', 'PRIVATE', 2).qa, { status: 'failed' });
});

test('native reruns replace failures, preserve only sanitized diagnostics and never grant review', async () => {
  const screen = new WorkScreen();
  const state = { id: 'qa', name: 'Quinn', status: 'working', turnId: 'qa-turn' };
  const feed = new FloorFeed();
  let sequence = 0;
  const item = (type, item) => screen.observe('event_msg', { type, item }, ++sequence);
  const snapshot = async () => {
    const preview = await screen.show('.', state, { clear() {} });
    const viewer = feed.read({ active: true, session: 'local', agents: [{ ...state, preview }] });
    assert.equal(viewer.employees[0].lastVerdict, undefined);
    assert.deepEqual(viewer.deployments, []);
    return viewer.employees[0].preview;
  };
  const output = '✖ Broken focus /Users/test/PRIVATE\n✔ token=SECRET\nPRIVATE\n' +
    '✔ test\n'.repeat(30) + 'ℹ tests 31\nℹ pass 30\nℹ fail 1';
  item('item_completed', command('node --test', output, 1, 'failed'));
  const first = await snapshot();
  assert.equal(first.qa.failed, 1);
  assert.match(first.content, /^✖ Broken focus/);
  assert.doesNotMatch(JSON.stringify(first), /PRIVATE|SECRET/);
  item('item_started', command('node --test', '', undefined, 'in_progress'));
  assert.deepEqual((await snapshot()).qa, { status: 'running' });
  item('item_completed', command('node --test', success, 0));
  const second = await snapshot();
  assert.deepEqual(second.qa, passed);
  assert.doesNotMatch(second.content, /Broken focus/);
  assert.deepEqual(await snapshot(), second);
  screen.observe('event_msg', { type: 'task_started' }, ++sequence);
  assert.equal((await snapshot()).qa, undefined);
  screen.observe('event_msg', { type: 'exec_command_begin', command: ['node', '--test'] }, ++sequence);
  assert.equal((await snapshot()).qa.status, 'running');
  state.status = 'complete';
  assert.deepEqual((await snapshot()).qa, { status: 'incomplete' });
});

test('a malformed or untrusted summary never paints a green runner', () => {
  function preview(qa) {
    const raw = { kind: 'terminal', title: 'Tests', content: 'Result', mode: 'read', qa };
    return new FloorFeed().read({ session: 'local', agents: [], preview: raw }).preview;
  }
  for (const qa of [{ status: 'passed' }, { ...passed, passed: -3 }, { ...passed, total: '3' },
    { ...passed, failed: 1 }, { status: 'approved' }]) assert.equal(preview(qa).qa, undefined);
  assert.deepEqual(preview({ ...passed, path: 'PRIVATE' }).qa, passed);
});

test('cards and expanded screens reuse the same result and keep scroll position across polls', t => {
  class Element {
    children = [];
    dataset = {};
    style = {};
    append(...items) { this.children.push(...items); }
    replaceChildren(...items) { this.children = items; }
    setAttribute() {}
  }
  globalThis.document = { createElement: () => new Element() };
  t.after(() => delete globalThis.document);
  for (const expanded of [true, false]) {
    const node = { surface: new Element(), expanded };
    const person = { id: 'qa', status: 'working' };
    const display = { kind: 'terminal', mode: 'read', content: success, qa: passed, sequence: 8 };
    renderPreview(node, person, null, display);
    const runner = node.surface.children[0];
    assert.equal(runner.dataset.status, 'passed');
    assert.equal(runner.children[0].children[1].textContent, '3 tests');
    const output = runner.children.at(-1);
    assert.equal(output.textContent, success);
    assert.equal(output.tabIndex, expanded ? 0 : undefined);
    output.scrollTop = 73;
    renderPreview(node, { ...person, status: 'idle' }, null, display);
    assert.equal(node.surface.children[0].children.at(-1).scrollTop, 73);
    renderPreview(node, person, null, { ...display, qa: { status: 'running' } });
    assert.equal(node.surface.children[0].dataset.status, 'running');
  }
});
