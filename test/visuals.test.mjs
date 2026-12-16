import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linkSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { OfficeVisuals } from '../plugins/codex-office/visuals.mjs';

const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const webp = 'UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';
const jpeg = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AK8AB//Z';
const drawing = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 32"><rect width="128" height="32" fill="#abc"/><text x="2" y="12">A &amp; B</text></svg>';

function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'office-images-')));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const cwd = join(root, 'Project A');
  mkdirSync(cwd);
  const write = (name, body) => {
    const path = join(cwd, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, body);
    return path;
  };
  return { cwd, write, visuals: new OfficeVisuals({ cwd }) };
}

test('actual edits get opaque in-memory routes, unchanged content is stable, deletion revokes access', async t => {
  const { cwd, write, visuals } = fixture(t);
  const path = write('drafts/Paper Plane.svg', drawing);
  assert.equal(visuals.get(path), null);
  const preview = await visuals.file('private-thread', path);
  assert.match(preview.url, /^\.\/preview\/[a-f0-9]{32}$/);
  assert.deepEqual(Object.keys(preview), ['url']);
  assert.equal(visuals.current('private-thread'), preview);
  assert.equal(await visuals.refresh('private-thread'), preview);
  assert.equal(await visuals.file('private-thread', 'drafts/Paper Plane.svg'), preview);
  const route = preview.url.slice(2);
  assert.equal(visuals.get(route).mime, 'image/svg+xml');
  assert.match(visuals.get(route).body.toString(), /A &amp; B/);
  assert.equal(visuals.get(route + '/../../' + cwd), null);
  assert.equal(new OfficeVisuals({ cwd }).get(route), null);
  writeFileSync(path, drawing.replace('#abc', '#eff0cc'));
  assert.doesNotMatch(visuals.get(route).body.toString(), /eff0cc/);
  const next = await visuals.refresh('private-thread');
  assert.notEqual(next.url, preview.url);
  assert.equal(visuals.get(route), null);
  assert.match(visuals.get(next.url.slice(2)).body.toString(), /eff0cc/);
  rmSync(path);
  assert.equal(await visuals.refresh('private-thread'), null);
  assert.equal(visuals.get(next.url.slice(2)), null);
});

test('rejects private paths, traversal, links, non-images and symlink swaps', async t => {
  const { cwd, visuals, write } = fixture(t);
  const outside = write('../Project AB/file.svg', drawing);
  const source = write('assets/icon.svg', drawing);
  assert.ok(await visuals.file('a', source));
  rmSync(source);
  symlinkSync(outside, source);
  assert.equal(await visuals.refresh('a'), null);
  const inside = write('real/file.svg', drawing);
  symlinkSync(dirname(inside), join(cwd, 'indirect'), 'dir');
  symlinkSync(inside, join(cwd, 'link.svg'));
  linkSync(outside, join(cwd, 'hardlink.svg'));
  const blocked = ['.hidden/file.svg', 'draft/.keep.svg', '.git/versions/file.svg', 'secrets/test.svg', 'password.svg',
    'api_key.svg', 'privATE/card.svg', 'node_modules/icon.svg', 'config.pem.svg', 'session.svg', 'vault/plan.svg', 'icon.html'];
  for (const path of blocked) write(path, drawing);
  for (const path of [...blocked, outside, source, '../Project AB/file.svg', 'assets/../real/file.svg', 'indirect/file.svg',
    'link.svg', 'hardlink.svg', 'https://example.com/image.svg', 'data:image/svg+xml,test.svg', 'no\0.svg']) {
    assert.equal(await visuals.file('b', path), null, path);
  }
  assert.equal(visuals.current('b'), null);
});

test('accepts PNG, JPEG and WebP outputs only when type and signatures match', async t => {
  const { visuals, write } = fixture(t);
  for (const [type, data] of Object.entries({ png, jpeg, webp })) {
    const bytes = Buffer.from(data, 'base64');
    const file = write('photo.' + type, bytes);
    const preview = await visuals.file('file', file);
    const native = visuals.generated('native', data);
    assert.ok(native && native.url !== preview.url);
    assert.equal(visuals.generated('native', 'data:image/' + type + ';base64,' + data), native);
    assert.equal(visuals.get(native.url.slice(2)).mime, 'image/' + type);
    assert.equal(visuals.get(preview.url.slice(2)).mime, 'image/' + type);
    assert.equal(visuals.generated('input', { type: 'input_image', image_url: data }), null);
    assert.equal(visuals.generated('native', 'data:image/svg+xml;base64,' + data), null);
    assert.equal(visuals.generated('native', 'https://example.com/' + data), null);
    assert.equal(visuals.generated('native', bytes.subarray(0, -6).toString('base64')), null);
    assert.equal(await visuals.file('file', write('fake.' + type, drawing)), null);
    assert.equal(await visuals.file('file', write('fake.svg', bytes)), null);
    assert.equal(await visuals.refresh('native'), native);
    visuals.clear('native');
    assert.equal(visuals.get(native.url.slice(2)), null);
  }
});

test('SVG is rebuilt from static shapes and text only', async t => {
  const { visuals, write } = fixture(t);
  const xml = '<?xml version="1.0"?>' + drawing.replace('<svg ', '<svg role="img" aria-label="diagram" ')
    .replace('<rect', '<!-- personal note --><rect');
  const ok = await visuals.file('designer', write('safe.svg', xml));
  const result = visuals.get(ok.url.slice(2)).body.toString();
  assert.equal(result, drawing);
  const malicious = [
    '<svg onload="alert(1)"/>', '<svg><script>alert(1)</script></svg>',
    '<svg><foreignObject><iframe/></foreignObject></svg>',
    '<svg><image href="https://example.org/a.png"/></svg>',
    '<svg><use href="file:///tmp/test"/></svg>', '<svg><g onclick="run()"/></svg>',
    '<svg><style>@import "example.css"</style></svg>', '<svg><rect style="fill:red"/></svg>',
    '<svg><path fill="url(https://example.org/)"/></svg>', '<svg><rect fill="url(&#35;injected)"/></svg>',
    '<svg><animate attributeName="href"/></svg>', '<svg><text>&local;</text></svg>',
    '<svg><text>password=example</text></svg>', '<svg><text>Bearer fixturetoken</text></svg>',
    '<svg width="1000000" height="1000000"/>', '<svg width="1e20" height="1e20"/>',
    '<!DOCTYPE svg><svg/>', '<?xml-stylesheet href="file.css"?><svg/>',
    '<svg xmlns="http://www.w3.org/1999/xhtml"/>', '<svg/><html/>', '<svg><path></svg>',
    '<html><body>hello</body></html>', '<svg><rect fill="red" fill="blue"/></svg>',
  ];
  for (const source of malicious) {
    assert.equal(await visuals.file('x', write('broken.svg', source)), null, source);
    assert.equal(visuals.generated('x', Buffer.from(source).toString('base64')), null, source);
  }
});

test('metadata, encoded size, decoded dimensions and retained images are bounded', async t => {
  const { visuals, write } = fixture(t);
  const raw = Buffer.from(jpeg, 'base64');
  const exif = Buffer.concat([raw.subarray(0, 2), Buffer.from([255, 225, 0, 8]), Buffer.from('hidden'), raw.subarray(2)]);
  const preview = visuals.generated('designer', exif.toString('base64'));
  assert.equal(visuals.get(preview.url.slice(2)).body.includes('hidden'), false);
  assert.equal(await visuals.file('big', write('huge.png', Buffer.alloc(4 * 1024 * 1024 + 1))), null);
  assert.equal(visuals.generated('big', 'a'.repeat(6_000_000)), null);
  assert.equal(await visuals.file('big', write('huge.svg', drawing + ' '.repeat(256 * 1024))), null);
  const huge = Buffer.from(png, 'base64');
  huge.writeUInt32BE(5000, 16);
  huge.writeUInt32BE(5000, 20);
  assert.equal(visuals.generated('big', huge.toString('base64')), null);
  for (let i = 0; i < 9; i++) assert.ok(visuals.generated('employee-' + i, png));
  assert.equal(visuals.current('designer'), null);
  assert.equal(visuals.get(preview.url.slice(2)), null);
  assert.ok(visuals.current('employee-0'));
});
