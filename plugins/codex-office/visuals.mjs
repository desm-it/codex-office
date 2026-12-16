import { randomBytes } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open, realpath } from 'node:fs/promises';
import { extname, isAbsolute, join, relative, resolve, sep } from 'node:path';

const maxBytes = 4 * 1024 * 1024;
const maxSvg = 256 * 1024;
const formats = new Map([['.png', 'png'], ['.jpg', 'jpeg'], ['.jpeg', 'jpeg'], ['.webp', 'webp'], ['.svg', 'svg+xml']]);
const sensitive = /(?:secret|credential|password|passwd|private|api[-_]?key|token|keychain|session|cookie|node_modules|(?:^|[-_. ])(?:auth|ssh|keys?|env|pem|p12|pfx|vault)(?:[-_. ]|$))/i;
const sensitiveText = /-----BEGIN [^-]*PRIVATE KEY-----|\b(?:sk-|gh[pousr]_|github_pat_|AKIA|ASIA|xox[baprs]-|Bearer\s+)[\w.+/=-]{8,}|(?:password|passwd|secret|credential|token|authorization|cookie|api[-_]?key|access[-_]?key|private[-_]?key|database_url)["']?\s*[:=]/i;
const dimensions = (w, h) => w > 0 && h > 0 && w <= 8192 && h <= 8192 && w * h <= 16_777_216;
const signature = Buffer.from('89504e470d0a1a0a', 'hex');

// Keep the image payload. Drop metadata such as comments, location tags and
// thumbnails. Bound both compressed bytes and decoded dimensions.
function png(bytes) {
  if (!bytes.subarray(0, 8).equals(signature)) return;
  const parts = [signature];
  let data = false;
  for (let i = 8, n = 0; i + 12 <= bytes.length && n < 4096; n++) {
    const length = bytes.readUInt32BE(i), end = i + length + 12;
    const type = bytes.toString('latin1', i + 4, i + 8);
    if (end > bytes.length || (n === 0) !== (type === 'IHDR')) return;
    if (type === 'IHDR' && (length !== 13 || !dimensions(bytes.readUInt32BE(i + 8), bytes.readUInt32BE(i + 12)))) return;
    if (type === 'IDAT' && length) data = true;
    if (['IHDR','IDAT','PLTE','tRNS','IEND'].includes(type)) parts.push(bytes.subarray(i, end));
    if (type === 'IEND') return data && !length && end === bytes.length && Buffer.concat(parts);
    i = end;
  }
}

function jpeg(bytes) {
  if (bytes.readUInt16BE(0) !== 0xffd8) return;
  const parts = [bytes.subarray(0, 2)];
  let frame = false, scan = false;
  for (let i = 2, n = 0; i + 2 <= bytes.length && n < 4096; n++) {
    if (bytes[i] !== 255) return;
    const marker = bytes[i + 1];
    if (marker === 0xd9) return scan && i + 2 === bytes.length && Buffer.concat([...parts, bytes.subarray(i)]);
    const length = bytes.readUInt16BE(i + 2);
    let end = i + length + 2;
    if (length < 2 || end > bytes.length) return;
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      if (frame || length < 8 || !dimensions(bytes.readUInt16BE(i + 7), bytes.readUInt16BE(i + 5))) return;
      frame = true;
    } else if (marker === 0xda) {
      if (!frame) return;
      scan = true;
      // Entropy-coded data may include escaped FF bytes and restart markers.
      while ((end = bytes.indexOf(255, end)) !== -1) {
        const code = bytes[end + 1];
        if (code !== 0 && !(code >= 0xd0 && code <= 0xd7)) break;
        end += 2;
      }
      if (end < 0) return;
    } else if (![0xc4, 0xdb, 0xdd].includes(marker) && !(marker >= 0xe0 && marker <= 0xef) && marker !== 0xfe) return;
    if (marker < 0xe0) parts.push(bytes.subarray(i, end));
    i = end;
  }
}

function webp(bytes) {
  if (bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, 12) !== 'WEBP' ||
      bytes.readUInt32LE(4) !== bytes.length - 8) return;
  const parts = [Buffer.from(bytes.subarray(0, 12))];
  let image = false;
  for (let i = 12, n = 0; i < bytes.length; n++) {
    if (n > 32 || i + 8 > bytes.length) return;
    const type = bytes.toString('latin1', i, i + 4);
    const start = i + 8, size = bytes.readUInt32LE(i + 4), end = start + size + size % 2;
    if (end > bytes.length) return;
    if (type === 'VP8X') {
      if (n || size !== 10 || bytes[start] & 2 ||
          !dimensions(bytes.readUIntLE(start + 4, 3) + 1, bytes.readUIntLE(start + 7, 3) + 1)) return;
      const header = Buffer.from(bytes.subarray(i, end));
      header[8] &= 0x10;
      parts.push(header);
    } else if (type === 'VP8 ' || type === 'VP8L') {
      if (image) return;
      if (type === 'VP8 ') {
        if (size < 10 || bytes.readUIntBE(start + 3, 3) !== 0x9d012a ||
            !dimensions(bytes.readUInt16LE(start + 6) & 16383, bytes.readUInt16LE(start + 8) & 16383)) return;
      } else {
        if (size < 5 || bytes[start] !== 0x2f) return;
        const bits = bytes.readUInt32LE(start + 1);
        if (!dimensions((bits & 16383) + 1, ((bits >>> 14) & 16383) + 1)) return;
      }
      image = true;
      parts.push(bytes.subarray(i, end));
    } else if (type === 'ALPH') parts.push(bytes.subarray(i, end));
    else if (!['EXIF', 'XMP ', 'ICCP'].includes(type)) return;
    i = end;
  }
  if (!image) return;
  const body = Buffer.concat(parts);
  body.writeUInt32LE(body.length - 8, 4);
  return body;
}

// Rebuild a deliberately small SVG vocabulary. No CSS, links, event handlers,
// external resources, animation, XML entities, embedded HTML or scripts.
const elements = new Set('svg g defs rect circle ellipse line polyline polygon path text tspan title linearGradient radialGradient stop clipPath'.split(' '));
const attrs = new Set(('id viewBox preserveAspectRatio width height x y dx dy x1 x2 y1 y2 cx cy fx fy r rx ry d points transform ' +
  'fill fill-rule stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stroke-miterlimit opacity ' +
  'fill-opacity stroke-opacity clip-path clip-rule font-size font-weight font-family text-anchor dominant-baseline letter-spacing ' +
  'shape-rendering offset stop-color stop-opacity gradientUnits gradientTransform').split(' '));
function svg(bytes) {
  if (bytes.length > maxSvg) return;
  const xml = new TextDecoder('utf-8', { fatal: true }).decode(bytes).trim()
    .replace(/^<\?xml\s[^<>?]*\?>/, '').replace(/<!--(?:[^-]|-(?!-))*-->/g, '').trim();
  const stack = [], out = [];
  for (const token of xml.match(/<[^<>]*>|[^<>]+|[<>]/g) || []) {
    if (out.length > 10_000 || stack.length > 64 || (!stack.length && out.length)) return;
    if (!token.startsWith('<')) {
      if (!stack.length || /[<>]|&(?!(amp|quot|apos|lt|gt);)/.test(token) || sensitiveText.test(token)) return;
      if (['text', 'tspan', 'title'].includes(stack.at(-1))) out.push(token);
      else if (token.trim()) return;
      continue;
    }
    if (token.startsWith('</')) {
      if (token !== '</' + stack.pop() + '>') return;
      out.push(token);
      continue;
    }
    const match = /^<([a-zA-Z]+)([^<>]*?)(\/?)>$/.exec(token);
    if (!match) return;
    const [, tag, fields, empty] = match;
    if (!elements.has(tag) || (tag === 'svg') !== !stack.length) return;
    out.push('<' + tag + (tag === 'svg' ? ' xmlns="http://www.w3.org/2000/svg"' : ''));
    const field = /\s+([a-zA-Z-]+)\s*=\s*(["'])([^"'<>]*)\2/y;
    const seen = new Set();
    let m, end = 0;
    while ((m = field.exec(fields))) {
      const [, name, , value] = m;
      if (seen.has(name)) return;
      seen.add(name);
      end = field.lastIndex;
      if (name === 'xmlns' && tag === 'svg' && value === 'http://www.w3.org/2000/svg') continue;
      if (name === 'role' || name.startsWith('aria-')) continue;
      if (tag === 'svg' && ['width','height'].includes(name) &&
          !/^(?:\d+(?:\.\d+)?|\.\d+)(?:px|%)?$/.test(value)) return;
      if (tag === 'svg' && ['width','height'].includes(name) && parseFloat(value) > 8192) return;
      if (!attrs.has(name) || !/^[\w\s.,#%()+-]*$/.test(value) ||
          (/url/i.test(value) && !/^url\(#[\w.-]+\)$/.test(value))) return;
      out.push(' ' + name + '="' + value + '"');
    }
    if (fields.slice(end).trim()) return;
    if (!empty) stack.push(tag);
    out.push(empty ? '/>' : '>');
  }
  if (out.length && !stack.length) return Buffer.from(out.join(''));
}

function image(bytes, format) {
  if (!bytes?.length || bytes.length > maxBytes) return;
  for (const [type, decode] of [['png', png], ['jpeg', jpeg], ['webp', webp], ['svg+xml', svg]]) {
    if (format && format !== type) continue;
    const body = decode(bytes);
    if (body) return { mime: 'image/' + type, body };
  }
}

async function projectFile(root, path, prior) {
  if (typeof path !== 'string' || path.length > 4096 || /[\0-\x1f\\:]/.test(path)) return;
  const format = formats.get(extname(path).toLowerCase());
  if (!format || path.split(sep).includes('..')) return;
  const absolute = resolve(root, path);
  const local = relative(root, absolute);
  if (!local || isAbsolute(local)) return;
  const parts = local.split(sep);
  if (parts.some(part => part.startsWith('.') || sensitive.test(part))) return;
  if (!(await lstat(root)).isDirectory()) return;
  const expected = join(await realpath(root), local);
  let file = root;
  for (const part of parts) {
    file = join(file, part);
    const stat = await lstat(file);
    if (file === absolute ? !stat.isFile() : !stat.isDirectory()) return;
  }
  if (await realpath(file) !== expected) return;
  const fd = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await fd.stat();
    if (!stat.isFile() || stat.nlink !== 1 || !stat.size || stat.size > (format === 'svg+xml' ? maxSvg : maxBytes)) return;
    const current = await lstat(file);
    if (current.dev !== stat.dev || current.ino !== stat.ino || await realpath(file) !== expected) return;
    const stamp = [stat.dev, stat.ino, stat.mtimeMs, stat.ctimeMs, stat.size].join(':');
    if (prior?.path === path && prior.stamp === stamp) return prior;
    const bytes = Buffer.alloc(stat.size);
    if ((await fd.read(bytes, 0, stat.size, 0)).bytesRead !== stat.size || (await fd.stat()).ctimeMs !== stat.ctimeMs) return;
    const result = image(bytes, format);
    if (result) return { ...result, path, stamp };
  } finally { await fd.close(); }
}

export class OfficeVisuals {
  #entries = new Map();
  constructor({ cwd }) {
    this.root = resolve(cwd);
  }

  #store(id, asset) {
    if (!asset) return null;
    const old = this.#entries.get(id);
    const descriptor = old?.body.equals(asset.body) ? old.descriptor :
      Object.freeze({ url: './preview/' + randomBytes(16).toString('hex') });
    this.#entries.delete(id);
    this.#entries.set(id, { ...asset, descriptor });
    // Eight employees and Codex. Routes never access a path on demand.
    if (this.#entries.size > 9) this.#entries.delete(this.#entries.keys().next().value);
    return descriptor;
  }

  current(id) { return this.#entries.get(id)?.descriptor ?? null; }
  clear(id) { this.#entries.delete(id); }

  async file(id, path) {
    const previous = this.#entries.get(id);
    try {
      const asset = await projectFile(this.root, path, previous);
      if (this.#entries.get(id) !== previous) return this.current(id);
      return this.#store(id, asset);
    }
    catch { return null; }
  }

  async refresh(id) {
    const entry = this.#entries.get(id);
    if (!entry?.path) return this.current(id);
    const next = await this.file(id, entry.path);
    if (!next && entry === this.#entries.get(id)) this.clear(id);
    return next;
  }

  generated(id, value) {
    if (typeof value !== 'string' || value.length > Math.ceil(maxBytes / 3) * 4 + 64) return null;
    const prefix = /^data:image\/(png|jpeg|webp|svg\+xml);base64,/.exec(value);
    const raw = value.slice(prefix?.[0].length || 0);
    if (!/^[\da-zA-Z+/]+={0,2}$/.test(raw)) return null;
    try { return this.#store(id, image(Buffer.from(raw, 'base64'), prefix?.[1])); }
    catch { return null; }
  }

  get(name) {
    if (!/^preview\/[a-f0-9]{32}$/.test(name)) return null;
    for (const { descriptor, mime, body } of this.#entries.values()) {
      if (descriptor.url === './' + name) return { mime, body };
    }
    return null;
  }
}
