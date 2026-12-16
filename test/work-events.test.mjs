import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorkEvents } from '../plugins/codex-office/work-events.mjs';

const event = (type, fields) => ({ type: 'event_msg', payload: { type, ...fields } });
const response = (type, fields) => ({ type: 'response_item', payload: { type, ...fields } });
const item = (type, fields) => new WorkEvents().read(event('item_completed', { item: { type, ...fields } }));
const run = (command, output = '', fields) => item('CommandExecution', {
  status: 'completed', exit_code: 0, cwd: '/project', command, aggregated_output: output, ...fields,
});

test('native FileChange previews only a real added block with new-file line numbers', () => {
  const update = { type: 'update', move_path: '/project/after.js', unified_diff: [
    '@@ -1 +1 @@', '-old', '+before', '@@ -6,3 +8,4 @@', ' context', '-OLD_SECRET',
    '+const value = 2;', '+render(value);', ' unchanged',
  ].join('\n') };
  const changes = { '/project/before.js': update, 'obsolete.js': { type: 'delete', content: 'PRIVATE' } };
  assert.deepEqual(item('FileChange', { status: 'completed', changes }), {
    kind: 'code', path: '/project/after.js', line: 9, content: 'const value = 2;\nrender(value);',
  });
  assert.equal(item('FileChange', { status: 'failed', changes }), null);
  const added = { 'new.mjs': { type: 'add', content: 'const a = 1;\n' } };
  assert.deepEqual(new WorkEvents().read(event('patch_apply_end', { success: true, changes: added })),
    { kind: 'code', path: 'new.mjs', line: 1, content: 'const a = 1;' });
  assert.equal(new WorkEvents().read(event('patch_apply_end', { success: false, changes: added })), null);
});

test('reads accept shell argv, direct argv and native metadata without copying command strings', () => {
  const expected = { kind: 'read', path: 'src/office card.js', cwd: '/project', line: 3, endLine: 10, content: 'const x = 1;' };
  for (const command of [
    ['/bin/zsh', '-lc', "sed -n '3,10p' 'src/office card.js'"],
    ['/usr/bin/bash', '-c', "sed -n '3,10p' 'src/office card.js'"],
    ['sed','-n','3,10p','src/office card.js'],
    'sed -n 3,10p "src/office card.js"',
  ]) assert.deepEqual(run(command, 'const x = 1;\n'), expected);
  assert.deepEqual(run(undefined, 'public work', { parsed_cmd: [{ type: 'read', cmd: 'PRIVATE', path: 'README.md' }] }),
    { kind: 'read', path: 'README.md', cwd: '/project', content: 'public work' });
  assert.equal(run('cat broken', 'PRIVATE', { status: 'failed', exit_code: 1 }), null);
});

test('a chained read selects the final literal path without attributing mixed stdout to it', () => {
  const command = "export LC_ALL=C; cd Codex-Office; cat README.md; sed -n '3,10p' scripts/package.sh";
  assert.deepEqual(run(command, 'PRIVATE\nline three\n'), {
    kind: 'read', cwd: '/project/Codex-Office', path: 'scripts/package.sh', line: 3, endLine: 10,
  });
  assert.deepEqual(run("cd dir && rg -n 'PRIVATE' file | head", '13:export const a = 5;\n'), {
    kind: 'read', cwd: '/project/dir', path: 'file', line: 13, endLine: 13, content: 'export const a = 5;',
  });
  assert.equal(run('cat "$(pwd)/private"', 'PRIVATE'), null);
  assert.equal(run('echo PRIVATE; cat file', 'PRIVATE'), null);
});

test('only recognized diagnostic output follows a build, lint or test run', () => {
  const output = 'PRIVATE\n> npm test -- PRIVATE\n✔ tab order\nℹ pass 1\nℹ fail 0\n';
  assert.deepEqual(run('export LC_ALL=C; cd src; node --test | tail -10', output),
    { kind: 'terminal', content: '✔ tab order\nℹ pass 1\nℹ fail 0', exitCode: 0 });
  assert.deepEqual(run('npm run build', 'src/view.ts(10,8): error TS2554\nPRIVATE', { status: 'failed', exit_code: 1 }),
    { kind: 'terminal', content: 'src/view.ts(10,8): error TS2554', exitCode: 1 });
  for (const command of ['env', 'echo PRIVATE', 'node -e "PRIVATE"', 'npm test && echo PRIVATE']) {
    assert.equal(run(command, output), null);
  }
});

test('heredocs and redirects supply write paths only, including design files', () => {
  assert.deepEqual(run("cat > 'demo card.js' <<'EOF'\nPRIVATE\nEOF"), {
    kind: 'code', path: 'demo card.js', cwd: '/project',
  });
  assert.deepEqual(run("cat <<'EOF' > design.svg\nPRIVATE\nEOF"), {
    kind: 'image', path: 'design.svg', cwd: '/project',
  });
  assert.deepEqual(item('FileChange', { status: 'completed', changes: { 'assets/logo.svg': { type: 'add', content: 'PRIVATE' } } }),
    { kind: 'image', path: 'assets/logo.svg' });
});

test('only deliberate office image handoffs and completed generations are considered', () => {
  for (const ext of ['png', 'JPG', 'jpeg', 'webp', 'svg']) {
    const path = 'screen.office.' + ext;
    assert.deepEqual(item('ImageView', { path }), { kind: 'image', path });
  }
  for (const path of ['private.png', 'otheroffice.png', 'user.office.gif', 'input.office.png.bak']) {
    assert.equal(item('ImageView', { path }), null);
  }
  const parse = status => new WorkEvents().read(response('image_generation_call', { status, result: 'QUJD', revised_prompt: 'PRIVATE' }));
  assert.deepEqual(parse('completed'), { kind: 'image', content: 'QUJD' });
  assert.equal(parse('in_progress'), null);
  assert.equal(item('ImageView', { path: 'screen.office.png', status: 'failed' }), null);
});

test('native web previews omit prompts, queries, URLs and snippets', () => {
  assert.deepEqual(item('Extension', { kind: 'web.search', query: 'PRIVATE', results: [
    { title: 'Source title', url: 'https://private', snippet: 'PRIVATE' }, { title: 'https://private' }] }),
    { kind: 'web', content: 'Source title' });
  assert.equal(item('WebSearch', { query: 'PRIVATE' }), null);
});

test('legacy tool output requires a matching call ID and turn and never executes input', () => {
  const parser = new WorkEvents();
  const read = record => parser.read(record);
  const call = response('function_call', { name: 'exec_command', arguments: JSON.stringify({ cmd: 'cat app.js' }), call_id: 'c' });
  const result = id => response('function_call_output', { call_id: id,
    output: 'Chunk ID: PRIVATE\nProcess exited with code 0\nOriginal token count: 8\nOutput:\nconst a = 1;\n' });
  assert.equal(read(call), null);
  assert.equal(read(result('other')), null);
  assert.deepEqual(read(result('c')), { kind: 'read', path: 'app.js', line: 1, content: 'const a = 1;' });
  assert.equal(read(result('c')), null);
  read(call);
  read(event('task_started'));
  assert.equal(read(result('c')), null);
  const input = '*** Begin Patch\n*** Update File: app.js\n@@\n-PRIVATE\n+const a = 2;\n*** End Patch';
  const patch = response('custom_tool_call', { name: 'apply_patch', input, call_id: 'p' });
  const finish = output => response('custom_tool_call_output', { call_id: 'p', output });
  assert.equal(read(patch), null);
  assert.equal(read(finish('Patch rejected')), null);
  read(patch);
  assert.deepEqual(read(finish('Success. Updated the following files:\nM app.js')),
    { kind: 'code', path: 'app.js', content: 'const a = 2;' });
});
