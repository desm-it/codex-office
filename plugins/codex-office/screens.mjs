import { constants } from 'node:fs';
import { lstat, open, realpath } from 'node:fs/promises';
import { basename, extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { isUtf8 } from 'node:buffer';
import { fileURLToPath } from 'node:url';
import { WorkEvents } from './work-events.mjs';

const allowed = /\.(?:[cm]?[jt]sx?|tsx?|vue|svelte|astro|css|scss|less|html?|xml|json|ya?ml|toml|sql|graphql|pyi?|go|rs|rb|java|swift|kt|c|h|cpp|hpp|cs|php|sh|zsh|bash|lua|dart|scala|mdx?|rst|txt)$/i;
const blocked = /(?:credential|secret|password|passwd|private|api[-_]?key|token|keychain|session|cookie|node_modules|\.min\.|lock\.json|(?:^|[-_. ])(?:auth|ssh|keys?|env|pem|p12|pfx|vault)(?:[-_. ]|$))/i;
const privateKey = /-----BEGIN [^-]*PRIVATE KEY-----/i;
const assignment = /(?:password|passwd|secret|credential|token|authorization|cookie|api[-_]?key|access[-_]?key|private[-_]?key|client[-_]?secret|database_url)["']?\s*[:=]/i;
function clean(value) {
  if (privateKey.test(value)) return '';
  return value.replace(/\x1b\[[\d;]*[a-z]/gi, '').replace(/[\x00-\x08\x0b-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g, '')
    .split('\n').map(line => assignment.test(line) ? '[redacted]' : line
      .replace(/(?:\w+:\/\/|\/(?:Users|home|private|var|etc|tmp)\/|[a-z]:\\)[^\s"'<>]+/gi, '[link]')
      .replace(/\b(?:sk-|gh[pousr]_|github_pat_|AKIA|ASIA|xox[baprs]-|Bearer\s+|eyJ)[\w.+/=-]+/gi, '[redacted]')
      .replace(/\b[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\b/gi, '[id]')
      .replace(/[\w+/-]{40,}={0,2}/g, '[redacted]').slice(0, 360)).join('\n');
}

// Only resolve file references from this thread's completed operations. The
// HTTP layer has no filename argument and cannot trigger an arbitrary read.
function local(root, event) {
  // The desktop app uses file URLs for ImageView, and plain paths for edits.
  const normalize = value => value?.startsWith('file:///') ? fileURLToPath(value) : value;
  const file = normalize(event.path), cwd = normalize(event.cwd || '.');
  if (!file || [file, cwd].some(p => typeof p !== 'string' ||
      /[\x00-\x1f\\]/.test(p) || p.split(sep).includes('..'))) return;
  const path = resolve(root, cwd, file);
  const name = relative(root, path);
  if (!name || isAbsolute(name) || name.split(sep).some(p => p.startsWith('.') || blocked.test(p))) return;
  return path;
}

async function source(path) {
  if (!allowed.test(path) && !['Makefile', 'Dockerfile'].includes(basename(path))) return;
  if (await realpath(path) !== path) return;
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.nlink !== 1 || !stat.size || stat.size > 2 * 1024 * 1024) return;
    const current = await lstat(path);
    if (stat.ino !== current.ino || stat.dev !== current.dev || await realpath(path) !== path) return;
    const bytes = Buffer.alloc(stat.size);
    if ((await file.read(bytes, 0, bytes.length, 0)).bytesRead !== bytes.length || bytes.includes(0) || !isUtf8(bytes)) return;
    const text = bytes.toString().replace(/\r\n/g, '\n');
    if (!privateKey.test(text)) return text;
  } finally { await file.close(); }
}

async function render(root, id, visuals, event) {
  const { kind, sequence } = event;
  if (kind === 'terminal' || kind === 'web') {
    const content = clean(event.content);
    if (event.qa) return { kind, mode: 'read', content: content || 'No test summary recorded',
      title: 'Test run', qa: event.qa, sequence };
    if (!content.trim()) return;
    return { kind: kind === 'web' ? 'text' : kind, mode: 'read', content, sequence,
      title: kind === 'web' ? 'Sources' : 'Terminal · exit ' + event.exitCode };
  }
  const path = local(root, event);
  if (kind === 'image') {
    const image = event.path ? path && await visuals.file(id, path) : visuals.generated(id, event.content);
    if (image) return { kind, sequence, title: path ? clean(basename(path)) : 'Generated image', src: image.url };
    return;
  }
  const text = path && await source(path);
  if (!text) return;
  const read = kind === 'read';
  // Never send a command's raw output as file contents. Match it against the
  // current file first, or use the known range of a literal read.
  const excerpt = event.content?.replace(/\r\n/g, '\n').trimEnd();
  let line = event.line;
  if (line && (!Number.isSafeInteger(line) || line < 1 || line > text.length + 1)) return;
  let sample, context = '';
  if (read) {
    // Chained commands discard mixed stdout. Reconstruct only the requested
    // range, never the surrounding lines. A stale excerpt must not be replaced
    // with an unrelated revision written to the same file by another chat.
    let selected = text.endsWith('\n') ? text.slice(0, -1) : text;
    if (event.tailLines || event.endLine || line > 1) {
      const rows = selected.split('\n', event.endLine);
      if (event.tailLines) line = Math.max(1, rows.length - event.tailLines + 1);
      selected = rows.slice(line - 1).join('\n');
    }
    line ??= 1;
    if (excerpt && !selected.startsWith(excerpt)) {
      const boundary = selected.indexOf('\n' + excerpt);
      if (boundary < 0) return;
      line += selected.slice(0, boundary).split('\n').length;
      selected = selected.slice(boundary + 1);
    }
    sample = excerpt ? selected.slice(0, excerpt.length) : selected;
  } else {
    // Edits can be superseded on disk before the next poll. The successful
    // diff still contains the real added lines, even in that case.
    const start = excerpt ? text.indexOf(excerpt) : -1;
    if (!line && start >= 0) line = text.slice(0, start).split('\n').length;
    sample = excerpt || text.slice(-8000);
    if (excerpt && line > 1 && start >= 0) {
      // Include a few preceding lines only when the patch is still at the
      // declared location. The renderer holds this prefix still.
      const before = text.split('\n', line - 1);
      const offset = before.join('\n').length + 1;
      if (text.startsWith(excerpt, offset)) context = clean(before.slice(-10).join('\n')) + '\n';
    }
    if (!excerpt && line === 1 && text.length > 8000) line = undefined;
  }
  const lines = sample.split('\n', read ? 60 : undefined);
  const content = clean(lines.slice(-60).join('\n'));
  if (!content.trim()) return;
  const label = clean(basename(path)).slice(0, 90);
  return { kind: /^\.(?:mdx?|rst|txt)$/i.test(extname(path)) ? 'text' : 'code',
    mode: read ? 'read' : 'write', title: label + (line ? ':' + line : ''),
    content: read ? content.slice(0, 8000) : (context + content).slice(-8000),
    ...(!read && { added: Math.min(content.length, 8000) }), sequence };
}

// Reduce the rollout before doing any IO. Keep a small window for fallback
// when the last operation was private, and at most one generated image.
export class WorkScreen {
  events = new WorkEvents();
  pending = [];
  reset = true;

  observe(type, payload, sequence) {
    if (type === 'event_msg' && payload.type === 'task_started') {
      this.pending = [];
      this.reset = true;
      this.current = this.design = undefined;
    }
    const candidate = this.events.read({ type, payload });
    if (!candidate) return;
    if (candidate.kind === 'image') this.pending = this.pending.filter(x => x.kind !== 'image');
    this.pending.unshift({ ...candidate, sequence });
    this.pending.length = Math.min(6, this.pending.length);
  }

  async show(root, state, visuals) {
    const { id, status } = state;
    if (this.reset) { visuals.clear(id); this.reset = false; }
    let next;
    for (const candidate of this.pending) {
      if (next && (candidate.kind !== 'image' || next.kind === 'image')) continue;
      const view = await render(root, id, visuals, candidate).catch(() => undefined);
      if (!view) continue;
      if (view.kind === 'image') this.design = view;
      next ??= view;
    }
    this.pending = [];
    if (next) this.current = next;
    if (this.design && next?.kind !== 'image') {
      const updated = await visuals.refresh(id);
      if (!updated) {
        this.design = undefined;
        if (this.current?.kind === 'image') this.current = undefined;
      } else if (updated.url !== this.design.src) {
        this.current = this.design = { ...this.design, src: updated.url };
      }
    }
    if (this.current?.qa?.status === 'running' && status !== 'working') {
      this.current = { ...this.current, qa: { status: 'incomplete' }, content: 'No final test result recorded' };
    }
    return status === 'complete' && this.design && !this.current?.qa ? this.design : this.current;
  }
}
