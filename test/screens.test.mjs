import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { WorkScreen } from '../plugins/codex-office/screens.mjs';
import { OfficeVisuals } from '../plugins/codex-office/visuals.mjs';

function workspace(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'office-read-')));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const cwd = join(root, 'Project');
  mkdirSync(cwd);
  const write = (name, data) => {
    const path = join(cwd, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data);
    return path;
  };
  function chat(id = 'employee') {
    const screen = new WorkScreen();
    const images = new OfficeVisuals({ cwd });
    let sequence = 0;
    const event = (type, fields) => screen.observe('event_msg', { type, ...fields }, ++sequence);
    const item = body => event('item_completed', { item: { status: 'completed', cwd, ...body } });
    return {
      start: () => event('task_started'),
      run: (command, output = '') => item({ type: 'CommandExecution', command, aggregated_output: output, exit_code: 0 }),
      update: (path, diff) => item({ type: 'FileChange', changes: { [path]: { type: 'update', unified_diff: diff } } }),
      show: () => screen.show(cwd, { id, status: 'working' }, images),
    };
  }
  return { write, chat, cwd };
}

test('mixed native reads honor sed, head and tail boundaries without copying mixed stdout', async t => {
  const { write, chat } = workspace(t);
  write('context.md', 'UNRELATED');
  write('src/page.js', 'top\nsecond\nthird\nfourth\nbottom\n');
  for (const [command, line, expected] of [
    ["sed -n '2,3p'", 2, 'second\nthird'],
    ['sed -n 4p', 4, 'fourth'],
    ["sed -n '4,$p'", 4, 'fourth\nbottom'],
    ['head -n 2', 1, 'top\nsecond'],
    ['tail -2', 4, 'fourth\nbottom'],
  ]) {
    const worker = chat();
    worker.run('cat context.md; cd src; ' + command + ' page.js', 'UNRELATED\n' + expected + '\n');
    const view = await worker.show();
    assert.equal(view.title, 'page.js:' + line, command);
    assert.equal(view.content, expected, command);
    assert.equal(view.mode, 'read');
  }
  const search = chat();
  search.run('cat context.md; rg -n fourth src/page.js', 'UNRELATED\n4:fourth');
  assert.equal(await search.show(), undefined);
});

test('two chats sharing a checkout keep distinct screens when a newer edit supersedes a read', async t => {
  const { write, chat } = workspace(t);
  const left = chat('left'), right = chat('right');
  const path = write('ui.js', 'shared\nLEFT\n');
  left.run('sed -n 2p ui.js', 'LEFT\n');
  write('ui.js', 'shared\nRIGHT\nLEFT\n');
  right.update(path, '@@ -2 +2 @@\n-LEFT\n+RIGHT');
  const [a, b] = await Promise.all([left.show(), right.show()]);
  assert.equal(a, undefined);
  assert.equal(b.mode, 'write');
  assert.equal(b.content, 'shared\nRIGHT');
  assert.equal(b.content.slice(-b.added), 'RIGHT');
  left.run('cat ui.js', 'OLD_CONTENT');
  assert.equal(await left.show(), undefined);
  assert.deepEqual(await right.show(), b);
  right.start();
  assert.equal(await right.show(), undefined);
});

test('piped reads follow the actual output and never expand an empty or mixed result', async t => {
  const { write, chat } = workspace(t);
  write('list.txt', 'first\nsecond\nthird\n');
  const worker = chat();
  worker.run('cat list.txt | head -n 0');
  assert.equal(await worker.show(), undefined);
  worker.run('cat list.txt; cat list.txt | tail -n 1', 'first\nsecond\nthird\nthird\n');
  assert.equal(await worker.show(), undefined);
  worker.run('cat list.txt | tail -n 1', 'third\n');
  const view = await worker.show();
  assert.equal(view.title, 'list.txt:3');
  assert.equal(view.content, 'third');
});

test('superseded edits retain only their own added block, omit stale context and redact sensitive assignments', async t => {
  const { chat, write } = workspace(t);
  const worker = chat();
  const path = write('theme.ts', 'OTHER_CHAT\nconst shade = 3;\n');
  worker.update(path, '@@ -2 +2,2 @@\n-DO_NOT_SHOW\n+const shade = 2;\n+const apiKey = "SENSITIVE";');
  const view = await worker.show();
  assert.equal(view.content, 'const shade = 2;\n[redacted]');
  assert.equal(view.added, view.content.length);
  assert.equal(view.title, 'theme.ts:2');
  assert.doesNotMatch(JSON.stringify(view), /OTHER_CHAT|SENSITIVE|DO_NOT_SHOW/);
});

test('sensitive and invalid follow-ups fall back to the latest safe preview from the same turn', async t => {
  const { cwd, write, chat } = workspace(t);
  const outside = write('../Project B/app.js', 'HIDDEN');
  const alias = join(cwd, 'alias.js');
  symlinkSync(outside, alias);
  write('app.js', 'safe\n');
  write('data.txt', '-----BEGIN PRIVATE KEY-----\nHIDDEN');
  write('.config/app.js', 'HIDDEN');
  write('config.env.json', 'HIDDEN');
  write('odd.md', Buffer.from([255, 0, 254]));
  const worker = chat();
  worker.run('cat app.js', 'safe');
  for (const path of [alias, 'data.txt', '.config/app.js', 'config.env.json', 'odd.md']) {
    worker.update(path, '@@ -1 +1 @@\n-old\n+HIDDEN');
  }
  const view = await worker.show();
  assert.equal(view.content, 'safe');
  assert.equal(view.sequence, 1);
  worker.start();
  worker.run(['cat', outside], 'HIDDEN');
  assert.equal(await worker.show(), undefined);
});
