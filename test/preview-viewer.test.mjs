import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FloorFeed } from '../plugins/codex-office/viewer/feed.mjs';
import { codexProfile } from '../plugins/codex-office/viewer/crew.mjs';

function snapshot(preview) {
  const agent = { id: 'a', name: 'Aya', task: 'Draw signs', detail: 'Reading brief', preview };
  return new FloorFeed().read({ session: 'local', detail: 'Reviewing directions', task: 'Map', agents: [agent], preview });
}

test('coordinator and employee previews preserve read/write events, indentation and checklist context', () => {
  for (const kind of ['code', 'terminal', 'text']) {
    for (const mode of ['read', 'write']) {
      const event = { kind, mode, title: 'route.ts', content: '  print(route)\n', sequence: 0 };
      const state = snapshot(event);
      assert.deepEqual(state.preview, event);
      assert.deepEqual(state.employees[0].preview, event);
      const board = codexProfile(state).preview.board;
      assert.equal(board.activity, 'Reviewing directions');
      assert.equal(board.tasks[0].title, 'Aya · Draw signs');
    }
  }
});

test('a visual preview passes only the private image reference and metadata to the card', () => {
  const image = { kind: 'image', src: './preview/sample-ID_1', title: 'Sketch', sequence: 12 };
  assert.deepEqual(snapshot({ ...image, content: 'notes', canvas: 'untrusted' }).employees[0].preview, image);
  for (const src of ['https://example.org/a.png', 'data:image/png;base64,abc', '/preview/a',
    '//example.org/x', './preview/../state.json', './preview/%2e%2e', './preview/a?b', './preview/a#b', './preview/']) {
    const state = snapshot({ ...image, src });
    assert.equal(state.preview, null);
    assert.equal(state.employees[0].preview.content, 'Reading brief');
  }
});

test('unknown preview types and empty events fall back to plain activity', () => {
  for (const event of [null, {}, { kind: 'html', content: '<iframe>' }, { kind: 'code', content: ' ' }]) {
    assert.equal(snapshot(event).employees[0].preview.content, 'Reading brief');
  }
});

test('only the added lines animate, preserving context and complete emoji', async () => {
  const {typingText} = await import('../plugins/codex-office/viewer/typing.mjs');
  const fixed = 'function hello() {\n';
  const lines = '  const wave = "👋";\n  return wave;';
  const event = { kind:'code', mode:'write', title:'wave.js', content:fixed + lines, added:lines.length };
  const display = snapshot(event).employees[0].preview;
  const typed = typingText(display.content, display.added);
  assert.equal(typed.fixed, fixed);
  assert.equal(typed.tail.join(''), lines);
});
