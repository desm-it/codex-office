// One 3×5 typeface for the tiny floor displays. All text is from the same
// sanitized preview the card uses. The main monitor fits 5 glyphs plus a caret.
import { isPreviewSource } from './feed.mjs';
import { avatarSeed, codexPace, workSpeed } from './game-model.mjs';
import { typingHabits } from './typing.mjs';

const glyphs = {
  '0': '75557', '1': '26227', '2': '71747', '3': '71717', '4': '55711',
  '5': '74717', '6': '74757', '7': '71111', '8': '75757', '9': '75717',
  A: '25755', B: '65656', C: '74447', D: '65556', E: '74647', F: '74644',
  G: '74557', H: '55755', I: '72227', J: '11152', K: '55655', L: '44447',
  M: '57555', N: '57555', O: '25552', P: '75644', Q: '75573', R: '75655',
  S: '74717', T: '72222', U: '55557', V: '55552', W: '55575', X: '55255', Y: '55222', Z: '71247',
  '>': '42024', '<': '12421', '=': '07070', '.': '00002', '/': '11244', ':': '02020',
  '(': '24442', ')': '21112', '{': '32423', '}': '62126', '[': '64446', ']': '31113',
  '-': '00700', '+': '02720', '*': '05250', '$': '37636', '!': '22202', '?': '71202',
  '_': '00007', '"': '55000', "'": '22000', ',': '00024', ';': '02024', '#': '57575',
  '✓': '00152', '✗': '05250', '%': '51245', '|': '22222', ' ': '00000',
};

function letters(ctx, text, x, y, color) {
  ctx.fillStyle = color;
  for (const char of text) {
    const glyph = glyphs[char] ?? '07570';
    for (let row = 0; row < 5; row++) for (let col = 0; col < 3; col++) {
      if (glyph[row] & (4 >> col)) ctx.fillRect(x + col, y + row, 1, 1);
    }
    x += 4;
  }
}

// Reuse the image already loading in the card. Codex's card normally shows
// the checklist, so its work image may need its own private image request.
function artwork(preview) {
  if (typeof HTMLCanvasElement !== 'undefined' && preview.canvas instanceof HTMLCanvasElement) return preview.canvas;
  if (!isPreviewSource(preview.src) || typeof Image === 'undefined') return null;
  const shared = Array.from(document.images).find(image => image.getAttribute('src') === preview.src);
  if (shared) return shared;
  const image = new Image();
  image.referrerPolicy = 'no-referrer';
  image.src = preview.src;
  return image;
}

// Bound retained data to the current revision per actor, even in a long-lived
// office. Polls replace preview objects but should never restart a screen.
const revisions = new WeakMap();
function revision(actor, preview) {
  const prior = revisions.get(actor);
  if (prior && prior.sequence === preview.sequence && prior.content === (preview.content ?? '') &&
      prior.src === preview.src && prior.canvas === preview.canvas && prior.kind === preview.kind &&
      prior.mode === preview.mode && prior.added === preview.added && prior.turnId === actor.person.turnId) return prior;
  const { sequence, content = '', src, canvas, kind, mode } = preview;
  const item = { turnId: actor.person.turnId, sequence, content, src, canvas, kind, mode, added: preview.added };
  if (kind === 'image' || kind === 'illustration') item.image = artwork(preview);
  else {
    const text = content.trimEnd();
    item.lines = text.split('\n').slice(-80);
    // Keep a little context when only the last few characters changed.
    item.tail = Array.from(text.slice(-Math.min(96, (preview.added || 96) + 6)).replace(/\s+/g, ' ').toUpperCase());
  }
  revisions.set(actor, item);
  return item;
}

function thumbnail(ctx, item, x, y, w) {
  const image = item.image;
  if (!image || image.complete === false) return;
  if (!item.thumb) {
    const width = image.naturalWidth ?? image.width, height = image.naturalHeight ?? image.height;
    if (!width || !height) return;
    // Freeze even animated image assets on their first decoded frame.
    const thumb = document.createElement('canvas');
    thumb.width = w;
    thumb.height = 9;
    const brush = thumb.getContext('2d');
    const scale = Math.min(w / width, 9 / height);
    const tw = Math.max(1, Math.round(width * scale)), th = Math.max(1, Math.round(height * scale));
    brush.imageSmoothingQuality = 'high';
    try {
      brush.drawImage(image, Math.floor((w - tw) / 2), Math.floor((9 - th) / 2), tw, th);
      item.thumb = thumb;
    } catch { item.image = null; }
  }
  if (item.thumb) ctx.drawImage(item.thumb, x, y, w, 9);
}

const qaColors = { passed: '#a4f6b6', failed: '#ff8979', running: '#ffd583', incomplete: '#d8c6f7' };
function testRun(ctx, qa, x, y, w, beat) {
  const signal = qaColors[qa.status];
  const mark = { passed: '✓', failed: '✗', running: '>', incomplete: '?' }[qa.status];
  const count = qa.status === 'failed' ? qa.failed : qa.passed;
  const n = Number.isSafeInteger(count) ? count : qa.status === 'passed' ? qa.total : null;
  const text = Number.isSafeInteger(n) && n <= 9999 ? mark + n : mark;
  letters(ctx, text.length * 4 < w ? text : mark, x + 1, y + 1, signal);
  ctx.fillStyle = signal;
  if (qa.status === 'running') ctx.fillRect(x + 1 + (beat % (w - 4)), y + 7, 2, 1);
  else if (qa.total) ctx.fillRect(x + 1, y + 7, Math.round((w - 2) * Math.min(1, (n || 0) / qa.total)), 1);
}

function reading(ctx, lines, x, y, w, beat, kind) {
  const plain = kind === 'text' || kind === 'task';
  ctx.fillStyle = plain ? '#ffeac5' : '#292737';
  ctx.fillRect(x, y, w, 9);
  // A short reread between downward steps. Top and bottom reverse smoothly.
  const limit = Math.max(0, lines.length - 4);
  const step = Math.floor(beat / 6);
  const offset = Math.floor(step / 5) * 3 + [0, 1, 2, 1, 2][step % 5];
  const first = limit ? limit - Math.abs(limit - offset % (2 * limit)) : 0;
  for (let i = 0; i < 4; i++) {
    const line = lines[first + i];
    if (!line?.trim()) continue;
    const indent = Math.min(2, line.length - line.trimStart().length);
    const length = Math.min(w - 4 - indent, Math.max(1, Math.ceil(line.trim().length / 2)));
    ctx.fillStyle = plain ? (first + i ? '#825365' : '#b14d43')
      : /^\s*(const|def|let|import|function|return)\b/.test(line) ? '#ffa4c3' : '#accff2';
    ctx.fillRect(x + 1 + indent, y + 1 + i * 2, length, 1);
  }
  if (limit) {
    ctx.fillStyle = plain ? '#ba785c' : '#e8b778';
    ctx.fillRect(x + w - 2, y + Math.round(first * 6 / limit), 1, 3);
  }
}

export function paintMonitor(ctx, actor, x, y, w, clock, active, secondary = false) {
  const preview = actor?.person.preview;
  if (!preview) return;
  const item = revision(actor, preview);
  const seed = actor.person.avatar ?? avatarSeed(actor.id);
  const pace = actor.id === 'codex' ? codexPace : actor.person.pace;
  // Same uninterrupted, tier-scaled clock as the original desk displays.
  const beat = active ? Math.floor((clock * workSpeed(pace) * 500 + seed % 2000) / typingHabits(seed).key) : 0;
  const terminal = preview.kind === 'terminal';
  ctx.fillStyle = terminal ? '#182b3d' : '#30283b';
  ctx.fillRect(x, y, w, 9);
  if (item.image) thumbnail(ctx, item, x, y, w);
  else if (terminal && Object.hasOwn(qaColors, preview.qa?.status)) testRun(ctx, preview.qa, x, y, w, beat);
  else if (item.lines && (secondary || !terminal && (preview.mode === 'read' || preview.kind === 'task'))) {
    reading(ctx, item.lines, x, y, w, beat, preview.kind);
  } else if (item.tail?.length) {
    const count = Math.floor((w - 2) / 4);
    const end = active ? 1 + beat % item.tail.length : item.tail.length;
    const text = item.tail.slice(Math.max(0, end - count), end);
    letters(ctx, text, x + 1, y + 1, terminal ? '#ffd486' : '#cdd5ff');
    ctx.fillStyle = terminal ? '#d48643' : '#966c9f';
    ctx.fillRect(x + 1, y + 7, Math.max(1, Math.round((w - 2) * end / item.tail.length)), 1);
    if (active && Math.floor(clock * 3) % 2) ctx.fillRect(x + 1 + text.length * 4, y + 1, 1, 5);
  }
  if (!active) {
    ctx.fillStyle = '#21172b59';
    ctx.fillRect(x, y, w, 9);
  }
}
