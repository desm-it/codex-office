import { aquarium, checkInChair, atOwnDesk, slideHeading, avatarSeed, personality, codexPace, printerFrame, tile, validPace, workSpeed } from './game-model.mjs';
import { isVerdict, roleMark, speechLines, verdicts } from './speech.mjs';
import { typingHabits } from './typing.mjs';
import { officeSeason } from './calendar.mjs';
import { drawSeason } from './seasons.mjs';

const ink = '#382b38';
const furniture = ['#d58a70', '#e3b46d', '#87aaa3', '#ac93c3', '#89a3c4', '#d4858f', '#99a86e', '#e4b682'];
const shirts = ['#b65553', '#6469a2', '#4c857a', '#b86b3f', '#8a527e', '#50728c', '#9d893b', '#a65368'];
const skin = ['#e9ad83', '#aa6d50', '#f4c398', '#bf7f56', '#81523e', '#dc9a71'];
const hair = ['#3d292d', '#784737', '#3a3644', '#a86138', '#4d323b', '#d29358'];
const glyphs = {
  '>': '42024', '<': '12421', '=': '07070', '.': '00002', '/': '11244', ':': '02020',
  '0': '75557', '1': '26227', '2': '71747', '3': '71717', '4': '55711', '5': '74717',
  A: '25755', C: '74447', D: '65556', E: '74647', F: '74644', H: '55755', I: '72227',
  L: '44447', M: '57555', N: '75655', O: '75557', P: '75644', Q: '75573', R: '75655',
  S: '74717', T: '72222', U: '55557', V: '55552', W: '55775', X: '55255', Y: '55222',
};
const typing = {
  DEV: ['LET X=1', 'IF X>0', '> RUN', 'TEST 2'],
  QA: ['> RUN', 'TEST 1', 'PASS 2', 'NEXT'],
  DESIGN: ['<DIV>', 'WIDTH=5', 'ART 2', '> VIEW'],
  RESEARCH: ['READ 1', 'FIND 2', 'CITE 3', '> NOTE'],
  CODEX: ['> PLAN', 'NEXT 1', 'READ 2', '> SEND'],
  STAFF: ['> OPEN', 'WRITE 1', 'EDIT 2', '> SAVE'],
};

function rect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
function shape(ctx, points, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(Math.round(x), Math.round(y)) : ctx.moveTo(Math.round(x), Math.round(y)));
  ctx.closePath();
  ctx.fill();
}
function edge(ctx, x, y, w, h, color, outline = ink) {
  rect(ctx, x + 1, y, w - 2, h, outline);
  rect(ctx, x, y + 1, w, h - 2, outline);
  rect(ctx, x + 2, y + 1, w - 4, h - 2, color);
  rect(ctx, x + 1, y + 2, w - 2, h - 4, color);
}
function shadow(ctx, x, y, w, h) {
  rect(ctx, x + 2, y, w - 4, h, '#59384436');
  rect(ctx, x, y + 2, w, h - 4, '#59384436');
}
function print(ctx, value, x, y, color, px = 7, maxWidth) {
  ctx.font = `bold ${px}px monospace`;
  ctx.textBaseline = 'top';
  ctx.fillStyle = color;
  ctx.fillText(value, Math.round(x), Math.round(y), maxWidth);
}
function random(x, y, salt = 0) {
  return ((Math.imul(x + 97, 17431) ^ Math.imul(y + 83, 94693) ^ Math.imul(salt, 11519)) >>> 5) % 97;
}

function planks(ctx, width, height) {
  rect(ctx, 0, 0, width, height, '#cf9d76');
  const tones = ['#e3b487', '#dbaa80', '#e4b88e', '#d9a77f', '#deaf84'];
  for (let y = 31, row = 0; y < height - 8; y += 11, row++) {
    for (let x = -((row * 23) % 62), column = 0; x < width; x += 62, column++) {
      const grit = random(column, row);
      rect(ctx, x, y, 61, 10, tones[grit % tones.length]);
      rect(ctx, x + 3, y + 1, 23 + grit % 25, 1, '#f5cf9d6a');
      rect(ctx, x + 9 + grit % 13, y + 7, 18 + grit % 12, 1, '#a66f4d28');
      if (grit % 3 === 0) rect(ctx, x + 40, y + 4, 8, 1, '#ad7a5656');
    }
  }
}

function rug(ctx, x, y, w, h, tone, interior) {
  shadow(ctx, x + 1, y + 2, w, h);
  edge(ctx, x, y, w, h, tone, '#8a584d');
  rect(ctx, x + 3, y + 3, w - 6, h - 6, interior);
  rect(ctx, x + 5, y + 5, w - 10, 1, '#fff0cc80');
  rect(ctx, x + 5, y + h - 6, w - 10, 1, '#723f4c48');
  for (let i = 6; i < w - 5; i += 5) {
    rect(ctx, x + i, y + 2, 1, 2, '#fff5d366');
    rect(ctx, x + i, y + h - 4, 1, 2, '#fff5d366');
  }
  for (let row = y + 10; row < y + h - 5; row += 6) {
    for (let col = x + 8 + row % 3; col < x + w - 6; col += 9) rect(ctx, col, row, 2, 1, '#fff6db29');
  }
}

function roomTiles(ctx, layout) {
  const { room, pantry, fridge, cooler } = layout;
  const x = room.x * tile + 1, y = room.y * tile, w = room.w * tile - 8, h = room.h * tile - 8;
  rect(ctx, x, y, w, h, '#a4a8aa');
  for (let row = 0; row * 12 < h; row++) {
    for (let col = 0; col * 12 < w; col++) {
      rect(ctx, x + col * 12, y + row * 12, Math.min(11, w - col * 12), Math.min(11, h - row * 12),
        (col + row) % 2 ? '#c1c9bf' : '#c9cfc5');
    }
  }
  rug(ctx, x + 21, y + 22, w - 48, h - 52, '#81658b', '#a488a3');
  const px = (pantry[0] - 1) * tile;
  const py = (pantry[1] - 1) * tile + 7;
  const endY = (cooler[1] + 3) * tile;
  const endX = (fridge[0] + fridge[2] + 1) * tile - 2;
  for (let row = py; row < endY; row += 9) {
    for (let col = px; col < endX; col += 9) {
      rect(ctx, col, row, Math.min(8, endX - col), Math.min(8, endY - row), ((row - py + col - px) / 9) % 2 ? '#ddd3ac' : '#c4b998');
    }
  }
}

function officeProp(ctx, x, y, role) {
  const dark = '#453244', paper = '#fff0ca', gold = '#ffc16d', sea = '#7db5a8', rose = '#e18881';
  const p = (dx, dy, w, h, color) => rect(ctx, x + dx, y + dy, w, h, color);
  const box = (dx, dy, w, h, color) => edge(ctx, x + dx, y + dy, w, h, color, dark);
  p(1, 11, 9, 2, '#573e4a77');
  if (role === 'DEV') {
    box(0, 1, 10, 11, '#38746a');
    for (const i of [2, 4, 6]) { p(i, 10, 1, 1, gold); p(1, i + 1, 8, 1, sea); }
    p(3, 3, 4, 5, dark); p(4, 4, 1, 1, paper); p(7, 2, 2, 2, gold);
  } else if (role === 'DESIGN') {
    box(0, 4, 10, 8, paper);
    p(7, 9, 3, 3, '#985c58'); p(8, 10, 2, 2, dark);
    p(1, 6, 2, 2, '#d64b5b'); p(3, 9, 2, 2, '#4c86b8'); p(4, 5, 2, 2, '#e99b38');
    for (let i = 0; i < 4; i++) p(8 - i, 1 + i * 2, 2, 3, dark);
    p(7, 2, 2, 2, '#edb777'); p(5, 8, 2, 2, '#369580');
  } else if (role === 'QA') {
    for (let i = 0; i < 4; i++) p(5 + i, 6 + i, 2, 3, dark);
    box(0, 1, 8, 8, '#b8e3da');
    p(2, 2, 3, 1, '#fffdf0'); p(2, 5, 1, 1, '#256a5d');
    for (let i = 0; i < 3; i++) p(3 + i, 6 - i, 1, 1, '#256a5d');
    p(8, 9, 1, 2, gold);
  } else if (role === 'RESEARCH') {
    for (const [i, color] of [sea, rose, gold].entries()) {
      const row = 2 + i * 3, col = i % 2;
      p(col, row, 9, 4, dark); p(col + 1, row + 1, 7, 2, color);
      p(col + 3, row + 1, 5, 1, paper);
    }
    p(6, 3, 1, 3, '#bd4353');
  } else if (role === 'WRITER') {
    box(0, 7, 7, 5, '#465684'); p(2, 9, 2, 1, '#aeb8e6');
    for (let i = 0; i < 4; i++) {
      p(3 + i, 6 - i * 2, 3, 3, dark); p(5 + i, 6 - i * 2, 2, 2, paper);
    }
  } else if (role === 'CODEX') {
    box(0, 1, 10, 11, '#b17a50'); p(2, 3, 6, 7, paper); box(2, 0, 6, 4, gold);
    for (const row of [5, 8]) {
      p(2, row, 1, 1, '#39755b'); p(3, row + 1, 1, 1, '#39755b');
      p(4, row - 1, 1, 2, '#39755b'); p(6, row, 2, 1, '#805b60');
    }
  } else if (role === 'PLANNER' || role === 'ANALYST') {
    box(0, 2, 10, 10, paper);
    if (role === 'PLANNER') {
      p(1, 3, 8, 3, '#c65358'); p(2, 1, 1, 3, dark); p(7, 1, 1, 3, dark);
      for (const i of [2, 4, 6]) { p(i, 7, 1, 1, dark); p(i, 9, 1, 1, dark); }
      p(4, 8, 2, 2, rose);
    } else {
      p(1, 8, 2, 3, '#c86658'); p(4, 6, 2, 5, '#df933b'); p(7, 4, 2, 7, '#3f897f');
    }
  } else {
    box(5, 5, 5, 6, '#bd896b'); box(0, 4, 7, 8, '#e1a3b8');
    p(1, 5, 5, 1, dark); p(2, 7, 1, 3, paper);
  }
}

// Fixed local clock anchors. Only the renderer reads these values.
const daylight = ['#bbdcd4', '#e8ede1', '#eeefe0', '#27305300', 0];
// The windows go dark. Cool ceiling light keeps the wood and monitors legible.
const night = ['#19263e', '#324866', '#425471', '#41649632', 1];
const sky = [
  [5, night], [7, ['#e5c4a4', '#fff0d6', '#f4dcc1', '#ffbc7316', .18]],
  [9, daylight], [16, daylight],
  [18, ['#9e657d', '#e0a492', '#bd8293', '#b36e6920', .62]], [20, night],
];

function mixColor(a, b, t) {
  const values = color => color.slice(1).match(/../g).map(pair => parseInt(pair, 16));
  const end = values(b);
  return '#' + values(a).map((value, i) =>
    Math.round(value + (end[i] - value) * t).toString(16).padStart(2, '0')).join('');
}

export function officeLight(date) {
  const hour = date.getHours() + date.getMinutes() / 60;
  const index = sky.findIndex(([end]) => hour <= end);
  let [pane, glint, trim, shade, glow] = night;
  if (index > 0) {
    const [start, a] = sky[index - 1], [end, b] = sky[index];
    const t = (hour - start) / (end - start);
    [pane, glint, trim, shade] = a.slice(0, 4).map((color, i) => mixColor(color, b[i], t));
    glow = a[4] + (b[4] - a[4]) * t;
  }
  return { pane, glint, trim, shade, glow };
}

function softLight(ctx, x, y, rx, ry, color, strength) {
  if (!strength) return;
  ctx.save();
  ctx.globalAlpha = strength;
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const falloff = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  falloff.addColorStop(0, color);
  falloff.addColorStop(.52, color + '80');
  falloff.addColorStop(1, color + '00');
  rect(ctx, -rx, -rx, rx * 2, rx * 2, falloff);
  ctx.restore();
}

function floorLamp(ctx, x, y, glow) {
  // Stepped linen shade, brass stem and a weighted foot.
  shadow(ctx, x - 6, y - 1, 13, 6);
  edge(ctx, x - 6, y - 3, 13, 6, '#624d50');
  rect(ctx, x - 4, y - 2, 9, 2, '#bd9367');
  rect(ctx, x - 1, y - 23, 3, 22, '#503943');
  rect(ctx, x, y - 20, 1, 17, '#dfb87c');
  rect(ctx, x - 2, y - 5, 5, 2, '#8e6050');
  for (let row = 0; row < 3; row++) {
    const w = 5 + row, top = y - 32 + row * 4;
    rect(ctx, x - w, top, 2 * w + 1, 5, '#533f4a');
    rect(ctx, x - w + 1, top + 1, 2 * w - 1, 4, '#ceb598');
  }
  rect(ctx, x - 4, y - 31, 8, 10, '#f2dfbd');
  rect(ctx, x - 3, y - 30, 2, 8, '#fff0d3');
  rect(ctx, x - 6, y - 20, 13, 1, '#805950');
  if (glow) {
    ctx.save();
    ctx.globalAlpha = glow;
    rect(ctx, x - 4, y - 31, 9, 9, '#ffda86');
    rect(ctx, x - 5, y - 27, 11, 6, '#ffe7a0');
    rect(ctx, x - 6, y - 23, 13, 3, '#fff6c1');
    rect(ctx, x - 3, y - 29, 2, 8, '#fff7b5');
    rect(ctx, x - 2, y - 19, 5, 1, '#ffda7e');
    ctx.restore();
  }
}

function roomLighting(ctx, layout, { glow }) {
  const { nook, meeting, pantry } = layout;
  const [col, row, width] = pantry;
  softLight(ctx, (col + width / 2) * tile, row * tile + 8,
    width * tile * .86, 35, '#f3fcff', .07 + .16 * glow);
  // Cast the light into the room, stopping at the glass and outer walls.
  for (const [room, direction] of [[nook, 1], [meeting, -1]]) {
    const [x, y] = room.lamp;
    const cx = x * tile + (room === nook ? 2 : tile - 2);
    const cy = y * tile + (room === nook ? 10 : 1);
    if (glow) {
      ctx.save();
      ctx.beginPath();
      if (room === meeting) ctx.rect(room.x * tile + 11, room.y * tile + 9, room.w * tile - 20, room.h * tile - 18);
      else ctx.rect(22, nook.partition[1] * tile - 18, 110, 108);
      ctx.clip();
      softLight(ctx, cx + direction * 9, cy - 3, 46, 28, '#ffbd59', .50 * glow);
      softLight(ctx, cx, cy - 21, 21, 21, '#ffdf86', .36 * glow);
      ctx.restore();
    }
    floorLamp(ctx, cx, cy, glow);
  }
}

function windowStrip(ctx, x, y, width, height, light) {
  edge(ctx, x - 3, y - 2, width + 6, height + 4, '#819d9d', '#5a4653');
  rect(ctx, x, y, width, height, light.pane);
  rect(ctx, x + 1, y + 1, width - 2, 3, light.glint);
  if (light.glow > .5) {
    ctx.save();
    ctx.globalAlpha = (light.glow - .5) * 2;
    for (let i = 0; i < width - 7; i += 7) {
      const h = 2 + random(i, x, 18) % 6;
      rect(ctx, x + i, y + height - h, 7, h, '#283044');
      for (let row = 2; row < h; row += 3) {
        rect(ctx, x + i + 1, y + height - row, 2, 1, '#eab271');
        if (i % 3) rect(ctx, x + i + 4, y + height - row, 1, 1, '#b9c9df');
      }
    }
    ctx.restore();
  }
  for (let i = x + 16; i < x + width; i += 20) {
    rect(ctx, i, y, 2, height, '#635664');
    rect(ctx, i + 2, y + 1, 1, height - 1, light.trim);
  }
}

function frontDoor(ctx, { entry, rows }, open) {
  const x = entry[0] * tile - 3;
  const y = rows * tile - 9;
  const end = x + 20 * (1 - open);
  const rise = 12 * open;
  shape(ctx, [[x, y], [end, y - rise], [end, y + 4 - rise], [x, y + 4]], '#674456');
  shape(ctx, [[x + 1, y + 1], [end, y + 1 - rise], [end, y + 2 - rise], [x + 1, y + 2]], '#d5a185');
}

function walls(ctx, layout) {
  const w = layout.cols * tile, h = layout.rows * tile;
  rect(ctx, 0, 0, w, 10, '#483446');
  rect(ctx, 0, 10, w, 14, '#70536a');
  rect(ctx, 0, 24, w, 4, '#9d7180');
  rect(ctx, 0, 28, w, 4, '#68495a');
  rect(ctx, 0, 31, w, 4, '#5b3e4945');
  for (let x = 14; x < w - 24; x += 14) {
    rect(ctx, x, 12, 11, 1, '#b0828f55');
    if (x % 28 === 0) rect(ctx, x, 21, 13, 1, '#49374b54');
  }
  rect(ctx, 0, 0, 7, h, '#503847');
  rect(ctx, 7, 29, 4, h - 36, '#a8786e');
  rect(ctx, w - 7, 0, 7, h, '#513a4a');
  rect(ctx, w - 11, 29, 4, h - 36, '#9a716c');

  const ex = layout.entry[0] * tile + 8;
  rect(ctx, 0, h - 7, ex - 13, 7, '#503847');
  rect(ctx, ex + 13, h - 7, w - ex - 13, 7, '#503847');
  rect(ctx, ex - 13, h - 11, 2, 11, '#7f5153');
  rect(ctx, ex + 11, h - 11, 2, 11, '#7f5153');
  rect(ctx, ex - 11, h - 8, 22, 8, '#d1ac7d');
  for (let i = -10; i < 10; i += 4) rect(ctx, ex + i, h - 6, 2, 4, '#a78664');
  rug(ctx, ex - 15, h - 27, 30, 13, '#875366', '#ad7883');

}
function officeWindows(ctx, layout, light) {
  windowStrip(ctx, 37, 10, layout.compact ? 139 : 208, 11, light);
  windowStrip(ctx, layout.compact ? 267 : 411, 10, layout.compact ? 72 : 113, 11, light);
  if (light.glow === 1) return;
  ctx.save();
  ctx.globalAlpha = 1 - light.glow;
  const sunX = layout.compact ? 152 : 346;
  shape(ctx, [[sunX, 37], [sunX + 26, 37], [sunX + 54, 72], [sunX + 22, 72]], '#fff4bd43');
  shape(ctx, [[sunX + 27, 37], [sunX + 48, 37], [sunX + 74, 72], [sunX + 55, 72]], '#fff4bd32');
  ctx.restore();
}

function plant(ctx, x, y, tall) {
  shadow(ctx, x + 2, y + 8, 14, 7);
  edge(ctx, x + 2, y + 4, 12, 11, '#bd6b58', '#764754');
  rect(ctx, x + 4, y + 5, 8, 5, '#684b49');
  rect(ctx, x + 7, y + 2, 2, 7, '#496750');
  const leaves = tall ? '#5d8a64' : '#677c55';
  for (const [dx, dy, wide] of [[1, 2, 6], [7, 1, 7], [5, -2, 5], [8, 4, 6], [2, 6, 6]]) {
    edge(ctx, x + dx, y + dy, wide, 4, leaves, '#4d6652');
    rect(ctx, x + dx + 2, y + dy + 1, wide - 3, 1, '#a5b88a');
  }
}

function wood(ctx, x, y, width, depth = 22, color = '#b4785b') {
  shadow(ctx, x + 2, y + 5, width + 3, depth + 2);
  rect(ctx, x + 3, y + depth - 3, 4, 8, '#674350');
  rect(ctx, x + width - 7, y + depth - 3, 4, 8, '#674350');
  edge(ctx, x, y, width, depth, color, '#6d4650');
  rect(ctx, x + 3, y + 2, width - 6, 2, '#e6ae83');
  rect(ctx, x + 2, y + depth - 6, width - 4, 4, '#88545b');
  rect(ctx, x + 4, y + depth - 5, width - 8, 1, '#c18167');
}

// Desk animation has its own continuous clock, independent of card playback.
function deskStroke(actor, clock) {
  const seed = Number.isInteger(actor.person.avatar) ? actor.person.avatar : avatarSeed(actor.id);
  const speed = workSpeed(actor.id === 'codex' ? codexPace : actor.person.pace);
  return Math.floor((clock * speed * 500 + seed % 2000) / typingHabits(seed).key);
}

function seatedTyping(actor, layout) {
  return atOwnDesk(actor, layout) && actor.direction === 'north' &&
    (actor.id === 'codex' ? actor.person.working : ['working', 'revising'].includes(actor.person.status));
}

// Cache the visible steps for each monitor width. Even a one-character
// display advances every keystroke, with no delay for spaces or short lines.
const terminalFrames = new Map();
function terminalGlyphs(ctx, x, y, width, time, { role, count: tick }) {
  const key = role + ':' + width;
  let frames = terminalFrames.get(key);
  if (!frames) {
    const count = Math.floor((width - 1) / 4);
    frames = (typing[role] ?? typing.STAFF).flatMap(line => {
      const text = line.replaceAll(' ', '').slice(0, count);
      return Array.from(text, (_, i) => text.slice(0, i + 1));
    });
    // The last and first commands can share the same leading glyph.
    frames = frames.filter((frame, i) => frame !== frames[i - 1]);
    if (frames.length > 1 && frames[0] === frames.at(-1)) frames.pop();
    terminalFrames.set(key, frames);
  }
  const line = frames[tick % frames.length];
  const length = line.length;
  for (let char = 0; char < length; char++) {
    const bitmap = glyphs[line[char]];
    if (!bitmap) continue;
    for (let row = 0; row < 5; row++) for (let col = 0; col < 3; col++) {
      if (Number(bitmap[row]) & (4 >> col)) {
        rect(ctx, x + char * 4 + col, y + row, 1, 1, char === 0 ? '#ffd59b' : '#c9f4d5');
      }
    }
  }
  if (Math.floor(time * 3) % 2) {
    rect(ctx, x + length * 4, y, 1, 5, '#fff3ba');
  }
}

function monitor(ctx, x, y, accent, screen, size = 23, clock = 0, busy = '') {
  rect(ctx, x + size / 2 - 2, y + 13, 4, 3, '#55424f');
  rect(ctx, x + size / 2 - 4, y + 15, 8, 2, '#483844');
  edge(ctx, x, y, size, 15, '#756073', '#332732');
  rect(ctx, x + 2, y + 2, size - 4, 9, screen ? '#3d4c55' : '#544652');
  if (screen) {
    if (busy) {
      rect(ctx, x + 2, y + 2, size - 4, 9, '#263742');
      rect(ctx, x + 3, y + 9, size - 6, 1, '#5c7e77');
      terminalGlyphs(ctx, x + 3, y + 3, size - 6, clock, busy);
    } else if (screen === 'html') {
      rect(ctx, x + 3, y + 3, size - 6, 2, '#f9d1a5');
      rect(ctx, x + 4, y + 6, size / 2 - 3, 4, accent);
      rect(ctx, x + size / 2 + 1, y + 6, size / 2 - 5, 2, '#c78d96');
      rect(ctx, x + size / 2 + 1, y + 9, size / 2 - 7, 1, '#e6ddb5');
    } else {
      for (let row = 0; row < 3; row++) {
        rect(ctx, x + 4 + row % 2, y + 4 + row * 2, (size - 9 - row * 3), row === 1 ? '#d5a77c' : accent);
      }

    }
    rect(ctx, x + size - 4, y + 12, 2, 1, '#bce1a6');
  } else rect(ctx, x + 4, y + 4, size - 9, 1, '#7c6577');
}

function chair(ctx, x, y, color) {
  shadow(ctx, x - 8, y - 3, 17, 15);
  rect(ctx, x - 7, y + 7, 14, 1, '#654b55');
  rect(ctx, x, y + 5, 1, 6, '#51414e');
  edge(ctx, x - 7, y - 6, 14, 12, color, '#654c60');
  rect(ctx, x - 5, y - 4, 10, 2, '#fff1cb69');
  rect(ctx, x - 7, y + 4, 14, 2, '#5e4760');
}

function desk(ctx, layout, slot, actor, clock) {
  const d = layout.desks[slot];
  const x = d.x * tile + 2, y = d.y * tile + 3, width = d.w * tile - 4;
  const accent = furniture[slot];
  const mark = actor && roleMark(actor.person.role);
  rug(ctx, x - 4, y - 4, width + 8, 77, '#9d6d75', accent);
  if (mark) {
    const markX = x + (width - mark.length * 5.42) / 2;
    print(ctx, mark, markX, y + 62, '#fff1cb55', 9);
    print(ctx, mark, markX, y + 61, '#382431b5', 9);
  }
  const cx = d.chair[0] * tile + 8;
  const cy = d.chair[1] * tile + 6;
  chair(ctx, cx, cy, accent);
  wood(ctx, x, y, width, 24, slot % 2 ? '#b88463' : '#bd8b69');
  rect(ctx, x + 7, y + 12, 27, 6, '#775d76');
  edge(ctx, x + 12, y + 14, 19, 5, '#ede0c0', '#604e5c');
  for (let i = 14; i < 28; i += 3) rect(ctx, x + i, y + 16, 1, 1, '#9e7d77');
  rect(ctx, x + 33, y + 14, 4, 4, '#594856');
  const preview = actor?.person.preview?.kind;
  const working = ['working', 'revising'].includes(actor?.person.status);
  const screen = preview ?? (working ? 'code' : null);
  const inkTone = actor?.person.preview?.ink ?? accent;
  const keys = seatedTyping(actor, layout) && { role: mark, count: deskStroke(actor, clock) };
  monitor(ctx, x + 9, y - 2, inkTone, screen, 26, clock, keys);
  if (layout.compact || slot % 3 === 0) monitor(ctx, x + 36, y + 1, inkTone, screen, 14, clock, keys);
  if (mark) officeProp(ctx, x + width - 10, y - 3, mark);
  rect(ctx, x + 3, y + 20, width - 6, 1, '#d89d77');
  if (actor?.person.printed) sheet(ctx, x + width - 18, y + 11, actor.person.printed.kind, actor.person.printed.ink ?? accent);
  if (!actor) print(ctx, String(slot + 1).padStart(2, '0'), x + width - 13, y + 14, '#5d414c', 6);
}

function reviewChair(ctx, x, y, chief) {
  const back = x + (chief ? -9 : 6);
  const seat = chief ? '#835b82' : '#d58a70';
  const trim = chief ? '#614464' : '#a56857';
  shadow(ctx, x - 9, y + 3, 18, 8);
  for (const dx of [-6, 4]) rect(ctx, x + dx, y + 4, 2, 5, ink);
  edge(ctx, x - 7, y - 3, 15, 10, seat);
  edge(ctx, back, y - 8, 4, 15, trim);
  rect(ctx, back + 1, y - 7, 2, 8, seat);
  rect(ctx, x - 5, y + 5, 11, 1, '#fff1cb69');
}

function drawReviewFolder(ctx, x, y) {
  const p = (dx, dy, w, h, color) => rect(ctx, x + dx, y + dy, w, h, color);
  edge(ctx, x - 8, y - 5, 16, 10, '#b17a50');
  p(-7, -4, 6, 7, '#fff0ca');
  p(0, -4, 7, 7, '#fff0ca');
  p(-1, -4, 1, 8, '#a56d50');
  p(-6, -3, 5, 1, '#4c857a');
  p(-6, -1, 4, 1, '#c86658');
  p(-6, 1, 3, 1, '#b88437');
  p(1, -2, 2, 1, '#39755b');
  p(2, -3, 1, 1, '#39755b');
  p(1, 1, 2, 1, '#b58076');
  p(4, -2, 2, 1, '#b58076');
  p(4, 1, 2, 1, '#b58076');
}

// Box center stays fixed as props drop behind the front rim.
function drawMovingBox(ctx, x, y, progress, mark, packed) {
  const t = Math.min(1, Math.max(0, progress || 0));
  const p = (dx, dy, w, h, color) => rect(ctx, x + dx, y + dy, w, h, color);
  edge(ctx, x - 9, y - 3, 18, 10, '#ca935f');
  p(-7, -2, 14, 3, '#724a42');
  if (t >= .2) {
    const row = t < .32 ? -6 : -5;
    p(-7, row, 4, 5, '#fff0ca');
    p(-5, row + 1, 3, 4, '#dfc7a2');
    p(-6, row + 1, 2, 1, '#b58076');
  }
  if (t >= .45) {
    const row = t < .57 ? -7 : -6;
    p(1, row, 2, 2, '#4c857a');
    p(-1, row + 1, 2, 2, '#729868');
    p(0, row + 2, 2, 2, '#4c857a');
    p(-1, row + 4, 4, 3, '#ab6557');
  }
  if (t >= .7) {
    const row = t < .82 ? -5 : -4;
    p(7, row + 1, 2, 2, ink);
    p(8, row + 1, 1, 1, '#7db5a8');
    p(4, row, 4, 5, '#7db5a8');
    p(4, row, 3, 1, '#fff0ca');
  }
  if (packed) officeProp(ctx, x - 5, y - 10, mark);
  p(-8, 1, 16, 1, '#e5b480');
  p(-8, 2, 16, 4, '#ca935f');
  p(-1, 1, 3, 3, '#513948');
  p(-7, 5, 14, 1, '#a56d50');
}

// The departing actor owns the item even if a new hire already has this seat.
function drawDeparture(ctx, motion, actor) {
  const { layout, reduced } = motion;
  const desk = layout.desks[actor.person.seat];
  const occupied = [...motion.people.values()].some(p => p.seat === desk.index);
  const mark = roleMark(actor.person.role);
  const fromX = (desk.x + desk.w) * tile - 12;
  const fromY = desk.y * tile + (occupied ? 12 : 0);
  const packing = actor.action === 'packing';
  if (!packing && !actor.carryingBox) {
    officeProp(ctx, fromX, fromY, mark);
    return;
  }
  const progress = reduced ? 1 : actor.packProgress;
  const px = Math.round(actor.x * tile + 8), py = Math.round(actor.y * tile + 8);
  const carry = actor.carryingBox ? 1 : Math.max(0, (progress - .85) / .15);
  const x = px + Math.round(14 * (1 - carry));
  const y = py - 7 + Math.round(10 * carry);
  const lift = Math.min(1, Math.max(0, (progress - .28) / .46));
  drawMovingBox(ctx, x, y, progress, mark, lift === 1);
  if (lift < 1) {
    const ease = lift * lift * (3 - 2 * lift);
    const itemX = fromX + (x - 5 - fromX) * ease;
    const itemY = fromY + (y - 10 - fromY) * ease - Math.sin(Math.PI * lift) * 13;
    officeProp(ctx, itemX, itemY, mark);
  }
  const seed = actor.person.avatar ?? avatarSeed(actor.id);
  const hand = skin[(seed >>> 6) % skin.length];
  if (carry === 1) {
    for (const dx of [-9, 6]) rect(ctx, x + dx, y + 1, 3, 3, hand);
  } else {
    const reach = Math.round(5 * Math.sin(Math.PI * lift));
    rect(ctx, px + 5, py - 3 - reach, 4, 6 + reach, shirts[seed % shirts.length]);
    rect(ctx, px + 6, py - 5 - reach, 3, 3, hand);
  }
}

function reviewDialogue(ctx, motion) {
  const { id, line } = motion.checkInLine;
  const lead = id === 'codex';
  const actor = lead ? motion.lead : motion.actors.get(id);
  if (!actor || actor.action !== 'checkin-seated') return;
  const x = Math.round(actor.x * tile + 8), y = Math.round(actor.y * tile + 8);
  const rows = [''];
  ctx.font = 'bold 10px monospace';
  // The card retains the full warning. Long notes and unbroken filenames
  // must fit in the room without covering the conversation.
  const short = line.length > 69 ? line.slice(0, 68) + '…' : line;
  for (const word of short.match(/\S{1,24}/gu) ?? []) {
    const row = rows.at(-1);
    if (row && ctx.measureText(row + ' ' + word).width > 166) rows.push(word);
    else rows[rows.length - 1] = row ? row + ' ' + word : word;
  }
  const w = Math.ceil(Math.max(...rows.map(s => ctx.measureText(s).width))) + 12;
  const h = rows.length * 12 + 7;
  const left = Math.max(2, Math.round(x - w / 2)), top = Math.max(2, y - h - 23);
  const fill = lead ? '#fff1cd' : '#f7e7d8';
  const base = top + h;
  shadow(ctx, left, top + 2, w, h);
  edge(ctx, left, top, w, h, fill, '#614058');
  shape(ctx, [[x-5,base],[x+5,base],[x,base+6]], '#614058');
  shape(ctx, [[x-4,base-1],[x+4,base-1],[x,base+4]], fill);
  rows.forEach((s, i) => print(ctx, s, left + 6, top + 4 + i * 12, ink, 10));
}

function chiefDesk(ctx, layout, motion) {
  const [col, row, w] = layout.chiefDesk;
  const x = col * tile, y = row * tile, width = w * tile;
  if (motion.checkIn) reviewChair(ctx, layout.chief[0] * tile + 8, layout.chief[1] * tile + 8, true);
  else chair(ctx, layout.chief[0] * tile + 8, layout.chief[1] * tile + 6, '#835b82');
  wood(ctx, x, y - 2, width, 26, '#ae715b');
  rect(ctx, x + 29, y + 12, 55, 6, '#754e6f');
  edge(ctx, x + 40, y + 13, 25, 5, '#f4e3bf', '#594657');
  for (let i = 43; i <= 61; i += 3) rect(ctx, x + i, y + 15, 1, 1, '#947a73');
  const active = motion.lead.person.working;
  const clock = motion.reduced ? .24 : motion.clock;
  const keys = seatedTyping(motion.lead, layout) && { role: 'CODEX', count: deskStroke(motion.lead, clock) };
  monitor(ctx, x + 37, y - 7, '#8ac6c0', active ? 'terminal' : null, 33, clock, keys);
  const board = motion.lead.person.checklist;
  monitor(ctx, x + 69, y - 2, '#e1a584', null, 21);
  if (board) {
    const colors = { done: '#b3dfab', review: '#ffcb75', active: '#c4e6f4', attention: '#ff9e86', queued: '#b5a0b5' };
    rect(ctx, x + 71, y, 17, 9, '#303442');
    [board, ...board.tasks].slice(0, 4).forEach(({ state }, i) => {
      const row = y + 1 + i * 2;
      rect(ctx, x + 72, row, 2, 1, colors[state]);
      rect(ctx, x + 75, row, 12 - i, 1, i ? '#c1a8af' : '#ffe0ad');
    });
  }
  if (motion.checkIn) {
    const [guestX, guestY] = checkInChair(layout);
    reviewChair(ctx, guestX * tile + 8, guestY * tile + 8, false);
    drawReviewFolder(ctx, x + 18, y + 11);
  } else {
    edge(ctx, x + 10, y + 7, 14, 9, '#f7d8ac', '#875768');
    rect(ctx, x + 12, y + 9, 10, 1, '#b58076');
    rect(ctx, x + 12, y + 11, 7, 1, '#b58076');
  }
  officeProp(ctx, x + width - 16, y + 2, 'CODEX');
  print(ctx, 'CODEX', x + 7, y + 27, '#4d3e51', 7);
}

function loungeArmchair(ctx, seat) {
  const [x, y] = seat.cell.map(value => value * tile + 8);
  shadow(ctx, x - 14, y - 6, 28, 21);
  rect(ctx, x - 11, y + 8, 3, 5, '#43404b');
  rect(ctx, x + 8, y + 8, 3, 5, '#43404b');
  edge(ctx, x - 13, y - 9, 26, 19, '#af806d', '#65515a');
  edge(ctx, x - 8, y - 5, 17, 11, '#ce9e86', '#8d665c');
  rect(ctx, x - 5, y - 3, 11, 1, '#e3b59a');
  edge(ctx, x - 13, y - 11, 6, 21, '#9d7065', '#65515a');
  rect(ctx, x - 11, y - 8, 1, 14, '#c79680');
  for (const armY of [y - 10, y + 6]) {
    edge(ctx, x - 8, armY, 20, 5, '#b78c7b', '#65515a');
    rect(ctx, x - 5, armY + 1, 12, 1, '#d6a48c');
  }
}

function loungeSofa(ctx, nook) {
  const [col, row, span] = nook.sofa;
  const x = col * tile + 3, y = row * tile + 1, w = span * tile - 6;
  shadow(ctx, x, y + 4, w, 18);
  rect(ctx, x + 4, y + 15, 4, 5, '#42434d');
  rect(ctx, x + w - 8, y + 15, 4, 5, '#42434d');
  edge(ctx, x, y, w, 17, '#536873', '#414653');
  const cushion = (w - 17) / 2;
  for (let section = 0; section < 2; section++) {
    const left = x + 8 + section * (cushion + 1);
    edge(ctx, left, y + 2, cushion, 10, '#829394', '#52646d');
    rect(ctx, left + 3, y + 3, cushion - 6, 1, '#a2adab');
  }
  edge(ctx, x + 3, y + 11, w - 6, 7, '#5b7079', '#414653');
  rect(ctx, x + 6, y + 12, w - 12, 1, '#9da9a7');
  edge(ctx, x, y - 1, 8, 16, '#6d7f84', '#414653');
  edge(ctx, x + w - 8, y - 1, 8, 16, '#6d7f84', '#414653');
}

function loungePlant(ctx, [col, row]) {
  const x = col * tile + 8, y = row * tile + 8;
  shadow(ctx, x - 12, y + 4, 25, 10);
  shape(ctx, [[x - 9, y - 3], [x + 9, y - 3], [x + 7, y + 11], [x - 7, y + 11]], '#72696d');
  shape(ctx, [[x - 7, y - 2], [x + 7, y - 2], [x + 5, y + 9], [x - 5, y + 9]], '#b6aaa0');
  rect(ctx, x - 5, y, 2, 8, '#d5c7b6');
  edge(ctx, x - 10, y - 5, 20, 5, '#a59890', '#72696d');
  rect(ctx, x - 7, y - 4, 14, 2, '#574b4a');
  rect(ctx, x - 1, y - 27, 2, 25, '#647160');
  shape(ctx, [[x, y - 13], [x - 4, y - 23], [x - 13, y - 26], [x - 17, y - 24],
    [x - 11, y - 17], [x - 4, y - 16]], '#4f725e');
  shape(ctx, [[x, y - 17], [x + 6, y - 28], [x + 15, y - 30], [x + 17, y - 27],
    [x + 10, y - 20], [x + 4, y - 19]], '#608873');
  shape(ctx, [[x - 1, y - 21], [x - 8, y - 33], [x - 6, y - 39], [x, y - 37],
    [x + 4, y - 31], [x + 2, y - 26]], '#78917c');
  shape(ctx, [[x - 1, y - 7], [x - 9, y - 15], [x - 15, y - 14], [x - 12, y - 8],
    [x - 5, y - 7]], '#6b8f74');
  shape(ctx, [[x, y - 8], [x + 7, y - 18], [x + 14, y - 17], [x + 10, y - 11]], '#89a28a');
  rect(ctx, x - 9, y - 22, 4, 1, '#9aaf8f');
  rect(ctx, x + 7, y - 26, 5, 1, '#9aaf8f');
}

function loungeScreen(layout) {
  const [col, row, span] = layout.nook.partition;
  return { x: col * tile + span * tile / 2 - 36, y: row * tile - 26 };
}

function loungePartition(ctx, layout) {
  const [col, row, span] = layout.nook.partition;
  const [, , , depth] = layout.nook.wallReturn;
  const x = col * tile, base = row * tile + 13, w = span * tile;
  const leftDepth = depth * tile - 8;
  const h = 43;
  shadow(ctx, x + 2, base - 4, w + 3, 14);
  shape(ctx, [[x, base - h], [x + 6, base - h + 5], [x + 6, base + leftDepth],
    [x, base + leftDepth - 5]], '#757c86');
  shape(ctx, [[x, base - h], [x + 6, base - h + 5], [x + 6, base - 6],
    [x, base - 12]], '#afb1b1');
  rect(ctx, x + 2, base + 1, 4, leftDepth - 2, '#8a8b8b');
  rect(ctx, x + 6, base + leftDepth - 7, 5, 7, '#665d64');
  edge(ctx, x, base - h, w, h, '#a9adae', '#696873');
  rect(ctx, x + 2, base - h + 2, w - 4, 4, '#d3cdbe');
  rect(ctx, x + 4, base - 9, w - 8, 5, '#79818a');
  rect(ctx, x + 5, base - 3, w - 10, 2, '#655e66');
  for (const post of [x + 4, x + w - 8]) {
    rect(ctx, post, base - h + 5, 4, h - 4, '#747980');
    rect(ctx, post + 1, base - h + 6, 1, h - 8, '#c5c6bd');
    rect(ctx, post - 2, base, 8, 3, '#645c63');
  }
  const screen = loungeScreen(layout);
  shadow(ctx, screen.x - 1, screen.y + 2, 75, 35);
  rect(ctx, screen.x + 32, screen.y + 32, 8, 3, '#565967');
  rect(ctx, screen.x + 36, screen.y + 35, 1, 4, '#777a83');
  edge(ctx, screen.x, screen.y, 72, 34, '#424450', '#34343e');
}

function cartoonChannel(ctx, x, y, frame) {
  const beat = frame % 40;
  const ink = '#30252c';
  const cream = '#ffe3c9';
  const gold = '#edaf17';
  const look = beat >= 8 && beat < 25;
  const cheer = beat >= 18 && beat < 26;
  const finnY = y + (beat < 17 || beat > 21 ? 1 : 0);
  const jakeY = y + (beat % 8 > 4 ? 1 : 0);

  rect(ctx, x, y, 66, 27, '#fa8874');
  rect(ctx, x + 3, y + 2, 26, 2, '#ffb28e');
  rect(ctx, x + 1, y + 4, 19, 1, '#ffb28e');
  rect(ctx, x + 51, y + 3, 13, 1, '#ffc49e');
  rect(ctx, x + 45, y + 4, 19, 1, '#ffe2b7');
  shape(ctx, [[x, y + 8], [x + 16, y + 7], [x + 39, y + 11], [x + 66, y + 9],
    [x + 66, y + 20], [x, y + 18]], '#ffa988');
  rect(ctx, x + 31, y + 14, 14, 1, '#ffcd9e');
  rect(ctx, x + 32, y + 16, 29, 1, '#ffc38f');
  rect(ctx, x, y + 18, 66, 9, '#f5c27e');
  shape(ctx, [[x, y + 21], [x + 12, y + 19], [x + 32, y + 22], [x + 49, y + 19],
    [x + 66, y + 20], [x + 66, y + 27], [x, y + 27]], '#969254');
  rect(ctx, x, y + 24, 66, 3, '#8a7843');
  rect(ctx, x + 33, y + 24, 2, 1, '#c4ae68');

  // Pixel silhouettes stay crisp on the tiny TV. Draw the faces and arms
  // separately so their timing can change without shifting the whole scene.
  const colors = {
    K: ink, W: '#fffefa', H: '#e1dfe0', P: cream, Q: '#f0b697',
    L: '#a6ed6a', G: '#5dac27', B: '#049fd5', D: '#1873c4', J: gold, A: '#c98115',
  };
  function sprite(left, top, rows) {
    rows.forEach((row, i) => {
      for (let j = 0; j < row.length;) {
        const color = colors[row[j]];
        let end = j + 1;
        while (row[end] === row[j]) end++;
        if (color) rect(ctx, left + j, top + i, end - j, 1, color);
        j = end;
      }
    });
  }

  // Finn's hood and pack.
  sprite(x + 3, finnY + 1, [
    '............KK.........KK...',
    '...........KWWK.......KWWK..',
    '...........KWWK.......KWWK..',
    '..........KWWWKKKKKKKKWWWK..',
    '..........KWWWWWWWWWWWWWWK..',
    '..........KWWWWWWWWWWWWWWWK.',
    '..........KWWWWPPPPPPPPPWWWK',
    '..........KWWPPPPPPPPPPPPPWK',
    '..........KWPPPPPPPPPPPPPPWK',
    '..........KWPPPPPPPPPPPPPPWK',
    '..........KWPPPPPPPPPPPPPPWK',
    '..........KHWQPPPPPPPPPPQPHK',
    '..........KHWPPPPPPPPPPPPPHK',
    '.....KKKKKKKHWQPPPPPPPPQPHK.',
    '...KKLLLLLGKHHWQQQQQQQHHHK..',
    '..KLLLLLLGGKKHWWWWWWWWWKK...',
    '.KLLLLLKKLLGGKKKKKKKKKKLLGK.',
    '.KLLLLKBBKLLGGBBBBBBBBBGLGK.',
    'KLLLLGKBBBKGGGBBBBBBBBBBGGK.',
    'KLLLGGKBBBKGGKBBBBBBBBBBGBK.',
    'KGGGGGKPPPKKKBBBBBBBBBBBBBK.',
    'KGGGGGKPPPKBBBBBBBBBBBBBBBK.',
    'KGGGGGKPPPKBBBBBBBBBBBBBBBK.',
    'KGGGGGKPPPKBBBBBBBBBBBBBBBK.',
    '.KGGGGKPPPKDDDDDDDDDDDDDDDK.',
  ]);
  if (finnY === y) sprite(x + 3, y + 26, ['..KKKKKPPPKDDDDDDDDDDDDDDDK.']);
  const gaze = look ? 1 : 0;
  for (const col of [17, 25]) {
    rect(ctx, x + col + gaze, finnY + 10, beat === 7 ? 2 : 1, beat === 7 ? 1 : 2, ink);
  }
  rect(ctx, x + 19 + gaze, finnY + 13, 1, 1, ink);
  rect(ctx, x + 22 + gaze, finnY + 13, 1, 1, ink);
  rect(ctx, x + 20 + gaze, finnY + 14, 2, cheer ? 2 : 1, ink);

  // Jake's face gets more of the frame so both jowls read at 1x.
  sprite(x + 38, jakeY + 8, [
    '..........KKKKKKK..........',
    '.......KKKJJJJJJJKKK.......',
    '.....KKJJJJJJJJJJJJJKK.....',
    '....KJJJJJJJJJJJJJJJJJK....',
    '...KJJJJJJJJJJJJJJJJJJJK...',
    '..KJJJJJJJJJJJJJJJJJJJJJK..',
    '..KJJJJJJJJJJJJJJJJJJJJJJK.',
    '.KJJJJJJJJJJJJJJJJJJJJJAJK.',
    '.KJJJJJJJJJJJJJJJJJJAJJAJK.',
    '.KJJJJJJJJJJJJJJJJJJAJJAJJK',
    '.KJJJJJJJJJJJJJJJJJJJAAJJJK',
  ]);
  rect(ctx, x + 39, jakeY + 19, 26, y + 8 - jakeY, ink);
  rect(ctx, x + 40, jakeY + 19, 24, y + 8 - jakeY, gold);
  for (const col of [38, 50]) {
    const eye = x + col - gaze;
    if (beat === 12 || beat === 29) rect(ctx, eye + 1, jakeY + 15, 6, 1, ink);
    else sprite(eye, jakeY + 11, [
      '..KKKK..', '.KWWWWK.', 'KWWWWWKK', 'KWWWWWKK',
      'KWWWWWKK', 'KWWWWWKK', '.KWWWKK.', '..KKKK..',
    ]);
  }
  sprite(x + 41, jakeY + 16, [
    '....KKKKKKK....',
    '..KKJJJJJJJKK..',
    '.KJJJKKKKKJJJK.',
    '.KJJJKKKKKJJJK.',
    'KJJJJJKKKJJJJJK',
    'KJJJJKJJJKJJJJK',
    'KJJJJKAKAKJJJJK',
    '.KJJKJJJJJKJJK.',
    '..KK.......KK..',
  ]);
  if (cheer) rect(ctx, x + 48, jakeY + 23, 2, 1, '#f19277');

  // Jake winds up with a stretchy paw wave. Finn meets it for a high five.
  const wave = [0, 2, 4, 6, 4, 6, 7, 9, 11, 11, 10, 8, 5, 3, 1][beat - 8] ?? 0;
  const high = [2, 4, 7, 10, 11, 11, 9, 7, 5, 2][beat - 12] ?? 0;
  const pawX = x + 37 - Math.floor(wave / 3), pawY = y + 21 - wave;
  shape(ctx, [[x + 41, y + 21], [x + 38, y + 24], [pawX, pawY + 4],
    [pawX - 2, pawY + 1], [pawX, pawY], [pawX + 3, pawY + 1], [x + 41, y + 20]], ink);
  shape(ctx, [[x + 40, y + 21], [x + 38, y + 23], [pawX, pawY + 3],
    [pawX - 1, pawY + 1], [pawX + 2, pawY + 1], [x + 40, y + 20]], gold);
  if (!wave) sprite(x + 34, y + 20, ['.KKK...', 'KJMMK..', 'KJJJJKK', '.KJJJJJ', '..KKKKK']);
  const handX = x + 29 + Math.floor(high / 4), handY = y + 21 - high;
  shape(ctx, [[x + 28, y + 18], [x + 31, y + 18], [handX + 3, handY],
    [handX + 4, handY + 2], [x + 30, y + 25], [x + 28, y + 25]], ink);
  shape(ctx, [[x + 29, y + 19], [x + 31, y + 19], [handX + 2, handY + 1],
    [handX + 3, handY + 2], [x + 30, y + 24], [x + 29, y + 24]], cream);
  if (beat === 16 || beat === 17) {
    rect(ctx, x + 34, y + 6, 2, 5, '#fff5b4');
    rect(ctx, x + 32, y + 7, 6, 2, '#fff5b4');
    rect(ctx, x + 39, y + 5, 1, 2, '#fff5b4');
  }
}

function newsChannel(ctx, x, y, frame) {
  rect(ctx, x, y, 66, 27, '#2b5690');
  rect(ctx, x + 4, y + 3, 31, 16, '#5685af');
  rect(ctx, x + 7, y + 6, 6, 9, '#76a9bf');
  rect(ctx, x + 27, y + 7, 5, 8, '#76a9bf');
  edge(ctx, x + 15, y + 12, 14, 7, '#242d54', '#263357');
  rect(ctx, x + 19, y + 6, 7, 8, '#e5aa83');
  rect(ctx, x + 18, y + 5, 8, 3, '#593e59');
  rect(ctx, x + 21, y + 11, 3, 1 + frame % 2, '#91504b');
  rect(ctx, x + 21, y + 14, 2, 3, '#edf0e3');
  rect(ctx, x + 11, y + 17, 22, 3, '#acb9cc');
  rect(ctx, x + 39, y + 3, 23, 9, '#f3918d');
  print(ctx, 'NEWS', x + 41, y + 4, '#3c243a', 8);
  rect(ctx, x + 40, y + 15, 17, 2, '#b4d7ec');
  rect(ctx, x, y + 20, 66, 7, '#7f3b61');
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 2, y + 20, 62, 7);
  ctx.clip();
  print(ctx, '•  Office bulletin  •  Stay cozy  •  Office bulletin', x + 3 - frame % 58, y + 20, '#fff0cc', 7);
  ctx.restore();
}

function stocksChannel(ctx, x, y, frame) {
  rect(ctx, x, y, 66, 27, '#203b48');
  for (const line of [10, 16, 22]) rect(ctx, x + 4, y + line, 58, 1, '#365768');
  for (let i = 0; i < 10; i++) {
    const height = [2, 5, 4, 7, 5, 9, 11, 9, 13, 14][i];
    const rise = (i + frame) % 4 !== 0;
    const xx = x + 6 + i * 5;
    const yy = y + 21 - height + (i > 6 ? (frame + i) % 3 : 0);
    rect(ctx, xx + 1, yy - 1, 1, 7, rise ? '#66dcbb' : '#f298a0');
    rect(ctx, xx, yy + 1, 3, 4, rise ? '#8df4c8' : '#f7a8a5');
  }
  print(ctx, 'STOCKS', x + 4, y + 2, '#d6f4ce', 7);
  rect(ctx, x + 56, y + 22, 5, 2, '#8df4c8');
}

function loungeDisplay(ctx, layout, tv, elapsed) {
  const { x, y } = loungeScreen(layout);
  if (!tv) {
    rect(ctx, x + 3, y + 3, 66, 27, '#262a34');
    rect(ctx, x + 6, y + 5, 20, 1, '#393c48');
  } else {
    const broadcast = { cartoons: cartoonChannel, news: newsChannel, stocks: stocksChannel }[tv.channel];
    const rate = tv.channel === 'stocks' ? 3 : 8;
    broadcast(ctx, x + 3, y + 3, Math.floor(elapsed * rate));
  }
  rect(ctx, x + 65, y + 31, 2, 1, tv ? '#c6e6a3' : '#a66f72');
}

function lounge(ctx, layout) {
  const [x, y, w, h] = layout.nook.rug.map(value => value * tile);
  rug(ctx, x, y, w, h, '#687784', '#a6adac');
  for (let row = y + 8; row < y + h - 5; row += 4) {
    rect(ctx, x + 6, row, w - 12, 1, row % 3 ? '#c5c5b88a' : '#7b8b9080');
  }
  rect(ctx, x + 6, y + h - 8, w - 12, 1, '#dfc6a9');
  loungePartition(ctx, layout);
  loungePlant(ctx, layout.nook.plant);
  loungeArmchair(ctx, layout.nook.seats[0]);
  loungeSofa(ctx, layout.nook);
  const [cx, cy] = layout.nook.table.map(value => value * tile + 8);
  shadow(ctx, cx - 10, cy + 2, 21, 12);
  rect(ctx, cx - 8, cy + 4, 2, 5, '#69606a');
  rect(ctx, cx + 7, cy + 4, 2, 5, '#69606a');
  edge(ctx, cx - 11, cy - 5, 22, 12, '#a98b76', '#755f5c');
  rect(ctx, cx - 8, cy - 4, 16, 1, '#dbc1a3');
  rect(ctx, cx - 8, cy - 1, 6, 4, '#d4c7b8');
  rect(ctx, cx - 7, cy, 4, 1, '#838e91');
  edge(ctx, cx + 2, cy - 3, 6, 6, '#f2e7d4', '#856e66');
  rect(ctx, cx + 4, cy - 2, 2, 1, '#9b7761');
  rect(ctx, cx + 7, cy - 2, 2, 1, '#f2e7d4');
  if (layout.table) {
    const [tx, ty, tw, th] = layout.table.map(value => value * tile);
    wood(ctx, tx, ty, tw - 3, Math.min(20, th), '#c7956d');
    edge(ctx, tx + 6, ty + 5, 11, 8, '#efdfb9', '#a37970');
    rect(ctx, tx + 9, ty + 8, 6, 1, '#986d79');
    edge(ctx, tx + tw - 14, ty + 4, 6, 6, '#97a4ad', '#776274');
  }
}

function conferenceRoom(ctx, { meeting: room, compact }) {
  if (!room) return;
  const x = room.x * tile + 5, y = room.y * tile + 3;
  const w = room.w * tile - 8, h = room.h * tile - 6;
  const [tx, ty, tw] = room.table.map(n => n * tile);
  const mid = tx + tw / 2;
  const gap = room.door[1] * tile;
  // Muted woven carpet and a glass return beside the entrance.
  shadow(ctx, x + 1, y + 3, w, h);
  edge(ctx, x, y, w, h, '#a2b7ad', '#56596a');
  for (let j = 0; j < 6; j++) for (let i = j % 2; i < room.w - 1; i += 2) {
    rect(ctx, x + 5 + i * tile, y + 5 + j * tile, tile, tile, '#b8c5ae');
  }
  for (let row = y + 5; row < y + h - 4; row += 4) {
    for (let col = x + 4; col < x + w - 6; col += 8) {
      rect(ctx, col + (row % 8 < 4 ? 1 : 4), row, 2, 1, '#ebebcf45');
    }
  }
  rug(ctx, tx - 12, ty - 20, tw + 40, 62, '#6d7f89', '#80939b');
  function pane(left, top, length, vertical = false) {
    edge(ctx, left, top, vertical ? 6 : length, vertical ? length : 6, '#acd0cc', '#556274');
    rect(ctx, left + 1, top + 1, vertical ? 1 : length - 2, vertical ? length - 2 : 1, '#f4f4d9');
    for (let i = 13; i < length - 6; i += 22) {
      rect(ctx, left + (vertical ? 0 : i), top + (vertical ? i : 0), vertical ? 6 : 2, vertical ? 2 : 6, '#5e6272');
      rect(ctx, left + (vertical ? 3 : i + 3), top + (vertical ? i + 3 : 3), vertical ? 1 : 3, vertical ? 3 : 1, '#e5eee2');
    }
  }
  pane(x, y, w);
  pane(x, y, gap - y - 3, true);
  pane(x, gap + 19, y + h - gap - 19, true);
  pane(x + w - 6, y, h, true);
  pane(x, y + h - 6, w);
  rect(ctx, x + 1, gap - 3, 5, 22, '#eed4a8');
  for (const dx of [-1, 1]) {
    const start = mid + (dx < 0 ? -45 : 30);
    edge(ctx, start, y - 4, 15, 17, '#875952', '#583e4c');
    for (let i = 2; i < 15; i += 4) rect(ctx, start + i, y - 3, 2, 15, '#cf976a');
    rect(ctx, start + 5, y, 5, 5, '#ffe2a3');
    rect(ctx, start + 6, y + 1, 3, 3, '#fff5d5');
  }
  if (!compact) {
    // Pinboard, with sticky notes and two marker pens on its ledge.
    const bx = x + 22;
    edge(ctx, bx, y - 5, 38, 21, '#716073');
    rect(ctx, bx + 2, y - 3, 34, 17, '#f7eccc');
    ['#e7b958','#c98289','#7fb3a0','#ce9060'].forEach((color, i) => {
      const px = bx + 5 + i * 7, py = y + (i % 2 ? 3 : 0);
      rect(ctx, px, py, 5, 6, color);
      rect(ctx, px + 1, py + 2, 3, 1, '#6a454966');
    });
    rect(ctx, bx + 20, y + 14, 7, 2, '#4d6176');
    rect(ctx, bx + 28, y + 14, 5, 2, '#b7615b');
    plant(ctx, x + w - 25, y - 1, false);
  }
  // Upholstered chairs with the chairperson at the short end.
  for (const [i, seat] of room.seats.entries()) {
    const sx = seat.cell[0] * tile + 8, sy = seat.cell[1] * tile + 8;
    shadow(ctx, sx - 7, sy - 5, 15, 15);
    edge(ctx, sx - 7, sy - 6, 14, 13, i ? '#75546e' : '#815873');
    rect(ctx, sx - 4, sy - 4, 8, 8, i ? '#b088a0' : '#e5b97e');
    rect(ctx, sx - 4, sy - 4, 8, 1, '#f8ead380');
    if (i) {
      const by = sy + (seat.facing === 'north' ? 4 : -8);
      edge(ctx, sx - 7, by, 14, 5, '#66475e');
      rect(ctx, sx - 5, by + 1, 10, 1, '#d7aabb');
    } else edge(ctx, sx + 4, sy - 8, 5, 16, '#6d4965');
  }
  // Rounded walnut table, inset edge, central speakerphone and stationery.
  const top = ty - 3;
  shadow(ctx, tx + 1, top + 3, tw, 23);
  rect(ctx, tx + 4, top, tw - 8, 23, ink);
  edge(ctx, tx, top + 3, tw, 17, '#805049');
  edge(ctx, tx + 2, top + 1, tw - 4, 20, '#a8644d', '#75464a');
  edge(ctx, tx + 2, top + 1, tw - 4, 18, '#d69664', '#945546');
  rect(ctx, tx + 5, top + 2, tw - 10, 2, '#efbc81');
  for (let i = 7; i < tw - 14; i += 13) rect(ctx, tx + i, top + 6 + i % 9, 9, 1, '#ae65564f');
  edge(ctx, mid - 7, ty + 4, 14, 8, '#5c4d58');
  rect(ctx, mid - 4, ty + 6, 8, 2, '#a39188');
  rect(ctx, mid - 1, ty + 9, 2, 1, '#b7e7b6');
  for (const px of [tx + 7, tx + tw - 18]) {
    rect(ctx, px, ty + 4, 9, 10, '#985549');
    rect(ctx, px, ty + 3, 9, 10, '#fff0cc');
    for (let j = 0; j < 3; j++) rect(ctx, px + 2, ty + 5 + j * 2, 5 - j, 1, '#ba9691');
    rect(ctx, px + 10, ty + 4, 1, 7, '#514461');
  }
}

function compactLabel(text, limit) {
  const characters = Array.from(text);
  return characters.length <= limit ? text : characters.slice(0, limit - 1).join('').trimEnd() + '…';
}

function presentation(ctx, motion) {
  const room = motion.layout.meeting;
  if (!room) return;
  const [left, , width] = room.table;
  const x = (left + width / 2) * tile - 29, y = room.y * tile - 11;
  shadow(ctx, x + 1, y + 3, 58, 31);
  edge(ctx, x, y, 58, 31, '#4e4151');
  rect(ctx, x + 2, y + 2, 54, 26, '#292738');
  rect(ctx, x + 48, y + 29, 4, 1, motion.meeting ? '#b7efac' : '#e89685');
  if (!motion.meeting) {
    shape(ctx, [[x+5,y+3],[x+23,y+3],[x+11,y+25],[x+3,y+25],[x+3,y+6]], '#383547');
    return;
  }
  const i = motion.meetingLine?.index ?? 0;
  const accent = ['#da6346', '#478582', '#845589'][i % 3];
  rect(ctx, x + 2, y + 2, 54, 26, '#fff4da');
  rect(ctx, x + 2, y + 2, 54, 4, accent);
  rect(ctx, x + 4, y + 8, 15, 15, accent);
  print(ctx, 'P', x + 8, y + 9, '#fff6db', 11);
  const heading = motion.meetingLine?.actorIds
    ? slideHeading(motion).split(' + ').map(name => Array.from(name)[0]).join(' + ')
    : motion.meetingLine ? slideHeading(motion) : 'Team';
  print(ctx, compactLabel(heading, 7), x + 22, y + 8, ink, 7, 32);
  const page = motion.meetingLine ? (i + 1) + ' / ' + motion.meeting.lines.length : motion.meeting.attendees.length + ' + 1';
  print(ctx, page, x + 22, y + 17, accent, 7);
  if (motion.meetingLine) rect(ctx, x + 2, y + 26, Math.ceil(54 * (i + 1) / motion.meeting.lines.length), 2, accent);
}

function meetingDialogue(ctx, motion, labels) {
  const { meetingLine: line, layout } = motion;
  const owners = line.actorIds ?? [line.actorId];
  const room = layout.meeting;
  const w = layout.compact ? 184 : 192;
  const x = layout.compact ? (room.x + room.w) * tile - w : room.x * tile - w - 5;
  const rows = line.actorIds ? line.text.split(' / ') : [];
  const words = rows.length ? [] : Array.from(line.text.replace(/\s+/g, ' '));
  while (words.length && rows.length < 4) {
    let n = Math.min(27, words.length);
    if (n < words.length) {
      const gap = words.lastIndexOf(' ', n);
      if (gap > 11) n = gap;
    }
    rows.push(words.splice(0, n).join('').trim());
    if (words[0] === ' ') words.shift();
  }
  if (words.length) rows[rows.length - 1] = compactLabel(rows.at(-1) + '…', 27);
  const h = 21 + rows.length * 12;
  const y = layout.compact ? room.y * tile - h - 15 : room.door[1] * tile + 8 - Math.floor(h / 2);
  const accent = ['#b64832', '#306d67', '#75476d'][line.index % 3];
  shadow(ctx, x + 1, y + 3, w, h);
  edge(ctx, x, y, w, h, '#fff3d9', '#543b50');
  rect(ctx, x + 1, y + 1, w - 2, 14, accent);
  print(ctx, compactLabel(slideHeading(motion), 22), x + 6, y + 3, '#fff8dd', 10, w - 40);
  print(ctx, (line.index + 1) + '/' + motion.meeting.lines.length, x + w - 31, y + 4, '#fff2d6', 8);
  rows.forEach((text, i) => print(ctx, text, x + 6, y + 17 + i * 12, ink, 10, w - 12));
  if (!layout.compact) {
    shape(ctx, [[x+w-1,y+23],[x+w+6,y+28],[x+w-1,y+33]], '#543b50');
    shape(ctx, [[x+w-2,y+24],[x+w+4,y+28],[x+w-2,y+32]], '#fff3d9');
  }
  for (const [actor, [px, py]] of labels) {
    if (!owners.includes(actor.id)) continue;
    const below = actor.direction === 'north';
    const base = py + (below ? 17 : -23), tip = base + (below ? -6 : 6);
    shape(ctx, [[px-6,base],[px+6,base],[px,tip]], ink);
    shape(ctx, [[px-4,base],[px+4,base],[px,tip+(below ? 2 : -2)]], '#ffcb5b');
  }
}

function storage(ctx, layout) {
  copier(ctx, layout);
  if (!layout.shelf) return;
  const [x, y, w] = layout.shelf.map(value => value * tile);
  wood(ctx, x, y, w - 4, 13, '#ad785f');
  for (let i = 4; i < w - 8; i += 13) {
    const tone = furniture[(i / 13 | 0) % furniture.length];
    edge(ctx, x + i, y + 3, 10, 5, tone, '#886372');
    rect(ctx, x + i + 2, y + 4, 5, 1, '#f4dbae');
  }
}

function copier(ctx, layout) {
  const { x, y, w, h } = printerFrame(layout);
  const lid = h - 15;
  const rim = '#60495c';
  const part = (dx, dy, width, height, color) => rect(ctx, x + dx, y + dy, width, height, color);
  shadow(ctx, x - 1, y + h - 4, w + 3, 7);
  part(3, h, 4, 1, '#51414f');
  part(w - 7, h, 4, 1, '#51414f');
  edge(ctx, x, y + 3, w, h - 3, '#cec3b8', rim);
  part(w - 4, 5, 3, h - 7, '#978391');

  // Broad scanner lid with a shallow document feeder and a raised guide.
  edge(ctx, x, y, w - 1, lid, '#dfd6c9', rim);
  part(2, 1, w - 5, 1, '#fff0d6');
  part(3, 3, w - 8, lid - 6, '#958c93');
  part(4, 4, w - 10, lid - 8, '#b0c1bf');
  part(7, 3, w - 15, lid - 8, '#faf0da');
  part(9, 5, w - 20, 1, '#b6aaa3');
  part(5, 3, 2, lid - 7, '#776977');
  part(6, 4, 1, lid - 9, '#b7a5a2');
  part(w - 13, lid - 5, 11, 6, '#534352');
  part(w - 12, lid - 4, 5, 3, '#80aaa4');
  part(w - 12, lid - 4, 5, 1, '#b1d0c1');
  part(w - 5, lid - 3, 2, 2, '#c0d69f');

  // Deep output slot with a tray lip and a separate paper cassette.
  part(2, lid + 1, 15, 13, '#86717b');
  part(3, lid + 2, 13, 11, '#b39b9e');
  part(2, lid + 1, 15, 6, '#493a49');
  part(3, lid + 1, 13, 2, '#362c3a');
  part(4, lid + 3, 11, 3, '#fff0cf');
  for (const dx of [5, 13]) part(dx, lid + 8, 1, 4, '#958089');
  part(3, lid + 13, 13, 1, '#f4e3c9');
  part(18, lid + 3, w - 23, 4, '#e9dfcc');
  part(19, lid + 5, 1, 1, '#ab9798');
  part(17, lid + 9, w - 21, 1, '#917c89');
  part(18, lid + 11, w - 23, 1, '#796370');
}

function copierOutput(ctx, layout, printing, reduced) {
  if (!printing) return;
  const { x, y, w, h } = printerFrame(layout);
  const slot = y + h - 13;
  const progress = reduced ? 1 : Math.max(0, Math.min(1, printing.progress));
  // Leave the finished page in view for the last part of the print cycle.
  const feed = Math.round(12 * Math.min(1, progress * 1.4));
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 4, slot, 11, 12);
  ctx.clip();
  sheet(ctx, x + 4, slot - 12 + feed, printing.kind, printing.ink);
  ctx.restore();
  rect(ctx, x + w - 5, y + h - 18, 2, 2, '#dbfcb2');
  rect(ctx, x + w - 12, y + h - 17, Math.ceil(5 * progress), 1, '#e3f4dc');
}

function coffeeCup(ctx, x, y, full) {
  // The sipping sprite still passes a boolean. The counter passes a fill fraction.
  const level = Number(full);
  rect(ctx, x + 7, y + 2, 3, 4, '#674859');
  rect(ctx, x + 7, y + 3, 2, 2, '#fff0bd');
  shape(ctx, [[x, y + 1], [x + 1, y], [x + 7, y],
    [x + 8, y + 1], [x + 7, y + 6], [x + 1, y + 6]], '#674859');
  rect(ctx, x + 2, y + 2, 4, 4, '#edc18f');
  rect(ctx, x + 2, y + 2, 1, 3, '#fff0bd');
  rect(ctx, x + 1, y + 1, 6, 1, '#fff0bd');
  if (level > 0) {
    const width = Math.ceil(5 * level);
    rect(ctx, x + 4 - Math.floor(width / 2), y + 1, width, 1, '#533027');
  }
}

function coffeeMaker(ctx, layout, visit, clock) {
  const x = layout.pantry[0] * tile + 23;
  const y = layout.pantry[1] * tile - 13;
  const brewing = visit?.phase === 'brew';
  const smooth = value => {
    const t = Math.max(0, Math.min(1, value));
    return t * t * (3 - 2 * t);
  };
  const time = brewing ? (clock - visit.started) / (visit.until - visit.started) : 0;
  const reach = smooth(time / .22) * (1 - smooth((time - .81) / .19));
  const tilt = smooth((time - .22) / .09) * (1 - smooth((time - .71) / .10));
  const fill = smooth((time - .31) / .40);

  // Rear column, filter basket and hot plate leave the carafe bay open.
  rect(ctx, x, y + 5, 3, 16, '#443440');
  rect(ctx, x + 1, y + 7, 1, 12, '#7f9c9b');
  edge(ctx, x, y, 17, 7, '#acb9b5', '#443440');
  rect(ctx, x + 3, y + 1, 11, 1, '#e3ece0');
  rect(ctx, x + 3, y + 4, 2, 1, brewing ? '#ffb663' : '#705361');
  rect(ctx, x + 7, y + 7, 8, 2, '#443440');
  rect(ctx, x + 1, y + 21, 18, 2, '#443440');
  rect(ctx, x + 3, y + 21, 15, 1, '#a49296');

  // Round in canvas space so the glass and stream share the same pixel spout.
  const spoutX = Math.round(x + 19 + 15 * reach);
  const spoutY = Math.round(y + 10 - 2 * reach);
  const angle = tilt * .58;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const point = (px, py) => [spoutX + px * cos - py * sin, spoutY + px * sin + py * cos];
  const pot = (points, color) => shape(ctx, points.map(([px, py]) => point(px, py)), color);

  pot([[-12, 2], [-15, 2], [-16, 4], [-16, 7], [-13, 9], [-12, 7]], '#443440');
  pot([[-13, 3], [-15, 4], [-15, 6], [-13, 7]], '#a7b7b2');
  pot([[0, 0], [-4, 0], [-12, 1], [-14, 6], [-14, 9],
    [-12, 11], [-4, 11], [-2, 9], [-2, 5], [-2, 2]], '#443440');
  const glass = [[-1, 1], [-5, 1], [-11, 2], [-13, 6], [-13, 9],
    [-11, 10], [-5, 10], [-3, 8], [-3, 4]];
  pot(glass, '#b8dbdc');

  ctx.save();
  ctx.beginPath();
  glass.forEach(([px, py], index) => {
    const [gx, gy] = point(px, py).map(Math.round);
    if (index) ctx.lineTo(gx, gy);
    else ctx.moveTo(gx, gy);
  });
  ctx.closePath();
  ctx.clip();
  // Clip a horizontal liquid surface to the rotating glass.
  const surface = spoutY + 5 - tilt * (4 - 2 * fill);
  rect(ctx, x, surface, 36, 16, '#472b29');
  rect(ctx, x, surface, 36, 1, '#ab6749');
  pot([[-11, 3], [-10, 3], [-11, 8], [-12, 8]], '#eff9e1b5');
  ctx.restore();
  pot([[-12, 0], [-5, 0], [-5, 1], [-12, 1]], '#443440');

  if (visit?.phase !== 'sip') coffeeCup(ctx, x + 30, y + 17, fill);
  if (time > .31 && time < .71) {
    const lip = y + 18;
    rect(ctx, spoutX, spoutY, 1, lip - spoutY + 1, '#533027');
    const ripple = Math.floor((clock - visit.started) * 32) % (lip - spoutY - 1);
    rect(ctx, spoutX, spoutY + 1 + ripple, 1, 2, '#bd7950');
  }
}

function breakRoom(ctx, layout, motion) {
  const [x, y, w] = layout.pantry.map(value => value * tile);
  wood(ctx, x, y, w, 19, '#b47c5f');
  const gap = Math.min(17, w / 3);
  edge(ctx, x + 4, y + 3, gap, 9, '#b1bfc1', '#675967');
  edge(ctx, x + 7, y + 4, gap - 5, 6, '#7e9ca4', '#847788');
  rect(ctx, x + 6, y + 1, 5, 2, '#d5ddd0');
  rect(ctx, x + 10, y + 2, 1, 3, '#ede9d3');

  const [fx, fy] = layout.fridge.map(value => value * tile);
  const rx = fx + 2, ry = fy + 1;
  shadow(ctx, rx + 2, ry + 6, 29, 28);
  edge(ctx, rx, ry, 29, 31, '#fcdfb4', '#705667');
  rect(ctx, rx + 3, ry + 1, 23, 3, '#fff0d0');
  rect(ctx, rx + 3, ry + 13, 23, 1, '#b78282');
  rect(ctx, rx + 23, ry + 6, 2, 5, '#a86f76');
  rect(ctx, rx + 23, ry + 16, 2, 7, '#a86f76');
  rect(ctx, rx + 7, ry + 4, 5, 4, '#e5a892');
  rect(ctx, rx + 12, ry + 17, 4, 3, '#8aafa6');
  if (motion.fridge > .01) {
    rect(ctx, rx + 2, ry + 4, 25, 23, '#ebdabb');
    rect(ctx, rx + 4, ry + 6, 21, 17, '#a2adad');
    rect(ctx, rx + 4, ry + 13, 21, 1, '#e7e5d1');
    edge(ctx, rx + 7, ry + 8, 4, 5, '#ad6c76', '#707483');
    edge(ctx, rx + 14, ry + 14, 6, 6, '#ddba7a', '#818593');
    const swing = 16 * motion.fridge;
    shape(ctx, [[rx + 26, ry + 5], [rx + 26 + swing, ry + 2], [rx + 26 + swing, ry + 27], [rx + 26, ry + 29]], '#9a6f7a');
    shape(ctx, [[rx + 27, ry + 6], [rx + 25 + swing, ry + 4], [rx + 25 + swing, ry + 26], [rx + 27, ry + 27]], '#ffe8c7');
  }

  const [cx, cy] = layout.cooler.map(value => value * tile);
  shadow(ctx, cx, cy + 10, 16, 20);
  edge(ctx, cx + 1, cy + 9, 14, 19, '#ddd1c0', '#6b596c');
  edge(ctx, cx + 2, cy, 12, 14, '#7aabba', '#547a8a');
  rect(ctx, cx + 4, cy + 3, 2, 7, '#c1e0d9');
  rect(ctx, cx + 7, cy + 9, 4, 3, '#518c9d');
  rect(ctx, cx + 4, cy + 17, 8, 4, '#957586');
  rect(ctx, cx + 7, cy + 19, 3, 1, '#89b7b6');
  if (motion.water > .05) {
    const drip = Math.floor(motion.clock * 13) % 4;
    rect(ctx, cx + 8, cy + 21 + drip, 1, 2, '#4fa0b0');
    edge(ctx, cx + 6, cy + 25, 5, 4, '#d0e0cb', '#7b8e9b');
  }
  coffeeMaker(ctx, layout, motion.coffee, motion.clock);
}

function glass(ctx, layout, amount) {
  const { room, glassDoor } = layout;
  const left = room.x * tile;
  const right = (room.x + room.w - 1) * tile + 8;
  const bottom = (room.y + room.h - 1) * tile + 8;
  const top = room.y * tile;
  const doorX = glassDoor[0] * tile;
  function pane(x, y, w, h, horizontal) {
    rect(ctx, x + 1, y + 2, w, h, '#5141573b');
    edge(ctx, x, y, w, h, '#a9c5bf', '#566372');
    if (horizontal) {
      rect(ctx, x + 1, y + 1, w - 2, 1, '#e7ebd8');
      for (let bx = x + 16; bx < x + w - 3; bx += 23) {
        rect(ctx, bx, y, 2, h, '#596779');
        if (bx + 4 < x + w) rect(ctx, bx + 3, y + 2, 2, 1, '#f9f0cf');
      }
    } else {
      rect(ctx, x + 1, y + 1, 1, h - 2, '#e5ebd9');
      for (let by = y + 15; by < y + h - 3; by += 21) {
        rect(ctx, x, by, w, 2, '#596779');
        rect(ctx, x + 2, by + 3, 1, 5, '#e8e9d8');
      }
    }
  }
  pane(right - 3, top, 7, bottom - top + 2, false);
  pane(left, bottom - 3, doorX - left, 7, true);
  pane(doorX + tile, bottom - 3, right - doorX - tile + 4, 7, true);
  rect(ctx, doorX, bottom - 3, 2, 7, '#5d5971');
  rect(ctx, doorX + tile - 2, bottom - 3, 2, 7, '#65556c');
  const x = doorX + 1, y = bottom;
  const angle = -amount * Math.PI * .48;
  const tx = x + Math.cos(angle) * (tile - 2);
  const ty = y + Math.sin(angle) * (tile - 2);
  shape(ctx, [[x - 1, y - 2], [tx, ty - 2], [tx + 1, ty + 2], [x, y + 2]], '#536272');
  shape(ctx, [[x, y - 1], [tx, ty - 1], [tx, ty + 1], [x, y + 1]], '#c4dfd1');
  rect(ctx, tx - 2, ty - 1, 2, 2, '#b48075');
}

function sheet(ctx, x, y, kind, tint = '#b37990') {
  edge(ctx, x, y, 11, 12, '#fff1d2', '#8d6575');
  rect(ctx, x + 2, y + 2, 7, kind === 'html' ? 4 : 1, tint ?? '#b37990');
  rect(ctx, x + 2, y + 7, 6, 1, '#ac8791');
  rect(ctx, x + 2, y + 9, 4, 1, '#c7a6a6');
}

function drawTransferredFolder(ctx, motion) {
  const transfer = motion.transfer;
  if (!transfer || !['carry', 'pass'].includes(transfer.phase)) return;
  const sender = motion.actors.get(transfer.fromId);
  const recipient = motion.actors.get(transfer.toId);
  if (!sender || !recipient) return;
  const fromX = sender.x * tile + 8 + (sender.direction === 'west' ? -9 : 9);
  const fromY = sender.y * tile + 7;
  const reach = transfer.phase !== 'pass' ? 0 : motion.reduced ? Number(transfer.progress >= .55) : transfer.progress;
  const toX = recipient.x * tile + 15;
  const toY = recipient.y * tile + (recipient.direction === 'north' ? 3 : 8);
  const x = fromX + (toX - fromX) * reach - 5;
  const y = fromY + (toY - fromY) * reach - (motion.reduced ? 0 : Math.sin(Math.PI * reach) * 4);
  const ink = '#694d64';
  if (transfer.source === 'message') {
    // A native conversation only exposes its endpoints. No text or work product is inferred.
    edge(ctx, x - 1, y - 1, 13, 9, '#f8d994', ink);
    shape(ctx, [[x,y],[x+11,y],[x+5,y+5]], '#99505b');
    shape(ctx, [[x,y],[x+11,y],[x+5,y+4]], '#fff3d4');
    rect(ctx, x + 4, y + 3, 3, 3, '#ba5441');
    return;
  }
  const color = { design: '#e5a56f', code: '#74bbad', report: '#94a1ce' }[transfer.kind];
  edge(ctx, x + 1, y - 2, 6, 6, '#fff3d4', ink);
  edge(ctx, x, y + 1, 11, 7, color, ink);
  rect(ctx, x + 2, y + 2, 7, 1, '#fff0d3');
  if (transfer.kind === 'design') {
    rect(ctx, x + 3, y + 4, 2, 2, '#c36c79');
    rect(ctx, x + 6, y + 4, 2, 2, '#806eaa');
  } else if (transfer.kind === 'code') {
    shape(ctx, [[x + 5, y + 3], [x + 3, y + 5], [x + 5, y + 7], [x + 4, y + 7], [x + 2, y + 5], [x + 4, y + 3]], ink);
    rect(ctx, x + 6, y + 5, 2, 1, ink);
  } else {
    rect(ctx, x + 3, y + 4, 1, 1, ink);
    rect(ctx, x + 4, y + 5, 1, 1, ink);
    rect(ctx, x + 5, y + 4, 3, 1, ink);
  }
}

function transferCaption(ctx, motion) {
  const { fromId, toId, source, label } = motion.transfer;
  const sender = motion.actors.get(fromId), recipient = motion.actors.get(toId);
  const title = (source === 'message' ? 'Message' : 'Folder') + ' · ' +
    compactLabel(sender.person.name, 9) + ' → ' + compactLabel(recipient.person.name, 9);
  const detail = label && compactLabel(label, 30);
  ctx.font = 'bold 9px monospace';
  const w = Math.ceil(Math.max(ctx.measureText(title).width, ctx.measureText(detail).width)) + 14;
  const x = Math.round(Math.max(4, Math.min(motion.layout.cols * tile - w - 4,
    (recipient.x + 1.5) * tile - w / 2)));
  const y = Math.round(recipient.y * tile + 20);
  shadow(ctx, x + 1, y + 2, w, detail ? 29 : 16);
  edge(ctx, x, y, w, detail ? 29 : 16, '#fff3d9', ink);
  rect(ctx, x + 1, y + 1, w - 2, 14, source === 'message' ? '#774868' : '#306d67');
  print(ctx, title, x + 7, y + 3, '#fff8dd', 9);
  if (detail) print(ctx, detail, x + 7, y + 16, ink, 9);
}

// Alternate hands at 3 to 4.5 presses per second, independently of monitor speed.
export function typingReach(clock, pace, seed) {
  const rate = 2.5 + validPace(pace) * .5;
  return Math.round(2 * Math.sin(Math.PI * clock * rate + seed % 13));
}

function rackFrame(layout) {
  const [col, row, cols, rows] = layout.rack;
  const x = col * tile + 1, y = row * tile - 12;
  const w = cols * tile - 2, h = rows * tile + 12;
  return { x, y, w, h, portX: x + 7, portY: y + h - 10 };
}

function drawServerRack(ctx, motion) {
  if (!motion.layout.rack) return;
  const { x, y, w, h, portX, portY } = rackFrame(motion.layout);
  const d = motion.deployment;
  const p = Math.max(0, Math.min(1, Number(d?.progress) || 0));
  const active = d && ['insert', 'deploy', 'success'].includes(d.phase);

  shadow(ctx, x + 1, y + h - 5, w - 2, 8);
  for (const foot of [x + 3, x + w - 8]) rect(ctx, foot, y + h - 2, 5, 3, ink);
  edge(ctx, x, y, w, h, '#586472', ink);
  rect(ctx, x + 2, y + 1, w - 4, 5, '#87969f');
  rect(ctx, x + 3, y + 1, w - 6, 1, '#c2c8bc');
  for (let vent = 6; vent < w - 6; vent += 3) rect(ctx, x + vent, y + 3, 2, 2, '#53606f');
  rect(ctx, x + 3, y + 6, w - 6, h - 10, '#293740');
  rect(ctx, x + 3, y + 6, 2, h - 10, '#81918d');
  rect(ctx, x + w - 5, y + 6, 2, h - 10, '#202d37');

  for (let i = 0; i < 3; i++) {
    const sy = y + 8 + i * 8;
    edge(ctx, x + 7, sy, w - 14, 7, '#536774', '#202c37');
    rect(ctx, x + 9, sy + 2, w - 22, 1, '#a0b0aa');
    rect(ctx, x + 9, sy + 3, w - 22, 2, '#283d48');
    for (let bay = 10; bay < w - 14; bay += 5) rect(ctx, x + bay, sy + 3, 1, 2, '#687784');
    const blink = !motion.reduced && (active ? Math.floor(motion.clock * 6) % 3 === i
      : (Math.floor(motion.clock * 3) + i * 5) % 17 === 0);
    rect(ctx, x + w - 11, sy + 2, 2, 2, blink ? '#ffe780' : '#86d9b2');
  }
  // Port is left of the standing worker's head in both footprints.
  const flash = d?.phase === 'insert' && p >= 0.9;
  rect(ctx, portX - 2, portY - 2, 10, 7, flash ? '#fff7b2' : active ? '#f5bc57' : '#85949d');
  rect(ctx, portX - 1, portY - 1, 8, 5, '#26333d');
  rect(ctx, portX, portY, 6, 1, active ? '#fff4bd' : '#b5c3c4');

  const bx = x + 16, by = y + h - 10, bw = w - 20;
  rect(ctx, bx, by, bw, 4, '#24323b');
  const amount = d?.phase === 'success' ? 1 : d?.phase === 'deploy' ? p : 0;
  if (amount > 0) rect(ctx, bx + 1, by + 1, Math.round((bw - 2) * amount), 2, '#91efba');
  if (d?.phase === 'success') {
    const cx = x + w / 2, cy = y + 17;
    edge(ctx, cx - 7, cy - 6, 15, 13, '#234a48', '#90d8a6');
    for (const [dx, dy] of [[-4, 0], [-3, 1], [-2, 2], [-1, 1], [0, 0], [1, -1], [2, -2], [3, -3]]) {
      rect(ctx, cx + dx, cy + dy, 2, 2, '#bbf6ba');
    }
  }
}

function drawDeploymentUSB(ctx, motion, actor) {
  const d = motion.deployment;
  if (!d || !motion.layout.rack || actor.id !== d.employeeId) return;
  const p = Math.max(0, Math.min(1, Number(d.progress) || 0));
  if (d.phase === 'pickup' && actor.path.length) return;
  const { portX, portY } = rackFrame(motion.layout);
  const px = Math.round(actor.x * tile + 8);
  const py = Math.round(actor.y * tile + 8);
  // Align with pixelPerson's left hand, including its walking gait and bob.
  const walking = actor.path.length > 0;
  const step = walking ? Math.floor(actor.walked * 3.8) % 4 : 0;
  const gait = [0, 3, 0, -3][step];
  const handY = py + (walking && step % 2 ? -1 : 0) + 3 + gait / 2;
  const handX = px - 7;
  // Lift the drive, seat its silver plug and withdraw it after the check.
  const reach = d.phase === 'insert' ? Math.min(1, p * 1.2) : d.phase === 'deploy' ? 1
    : d.phase === 'success' ? Math.min(1, (1 - p) * 2.5) : 0;
  const lift = reach * reach * (3 - 2 * reach);
  const x = Math.round(handX - 6 + (portX - handX + 6) * lift);
  const pickup = d.phase === 'pickup' ? 9 * (1 - p) : 0;
  const y = Math.round((handY - 5 - pickup) * (1 - lift) + (portY + 1) * lift);
  if (lift > 0 || pickup > 0) {
    const seed = actor.person.avatar ?? avatarSeed(actor.id);
    const sleeve = shirts[seed % shirts.length];
    for (const outline of [true, false]) {
      for (let i = 0; i <= 10; i++) {
        const ax = Math.round(handX + (x + 5 - handX) * i / 10);
        const ay = Math.round(handY + (y + 6 - handY) * i / 10);
        if (outline) rect(ctx, ax - 1, ay - 2, 5, 5, ink);
        else rect(ctx, ax, ay - 1, 3, 3, i > 7 ? skin[(seed >>> 6) % skin.length] : sleeve);
      }
    }
  }
  if (lift < .9) {
    rect(ctx, x, y - 4, 6, 5, ink);
    rect(ctx, x + 1, y - 3, 4, 3, '#e1e9e1');
    rect(ctx, x + 2, y - 2, 2, 1, '#636072');
  }
  edge(ctx, x - 1, y, 8, 8, '#f4a836', '#583444');
  rect(ctx, x, y + 1, 6, 3, '#ffe475');
  rect(ctx, x + 2, y + 5, 2, 2, '#975046');
}

function heldCoffee(ctx, px, y, direction, coat, face) {
  const left = direction === 'west';
  const hand = px + (left ? -9 : 6);
  const top = y + (direction === 'north' ? -5 : -2);
  rect(ctx, hand + (left ? 1 : -2), top + 3, 5, 3, coat);
  rect(ctx, hand, top + 3, 3, 3, face);
  const cup = hand + (left ? -5 : 2);
  edge(ctx, cup, top, 7, 7, '#fff0bd', '#624357');
  rect(ctx, cup + 2, top + 1, 3, 1, '#9f6147');
  rect(ctx, cup + 2, top + 2, 1, 3, '#fff8dc');
  const handle = cup + (left ? -2 : 6);
  rect(ctx, handle, top + 2, 3, 4, '#624357');
  rect(ctx, handle + 1, top + 3, 1, 2, '#fff0bd');
}

// Both sprites use the same local clock. The fish trails a tap by a fraction of a second.
const pawSwing = age => Math.sin(age * 2.4);

function drawAquarium(ctx, x, y, clock, mode, age) {
  const p = (dx, dy, w, h, color) => rect(ctx, x + dx, y + dy, w, h, color);
  const feed = mode === 'feed';
  const watch = mode === 'watch';
  const blend = Math.max(0, Math.min(1, age / .6, ((feed ? 2.4 : 5) - age) / .55));
  const swimX = 22 + Math.sin(clock * 1.15) * 9;
  const swimY = 12 + Math.sin(clock * 1.7) * 2;
  // Follow the paw across the front of the glass, then ease back into the swim loop.
  const targetX = feed ? 11 : 24 + pawSwing(age - .13) * 6;
  const targetY = feed ? 9 + Math.sin(age * 7) : 17;
  const fx = Math.round(swimX + ((feed || watch) ? (targetX - swimX) * blend : 0));
  const fy = Math.round(swimY + ((feed || watch) ? (targetY - swimY) * blend : 0));
  const left = blend < .3 ? Math.cos(clock * 1.15) < 0 : feed || pawSwing(age) < 0;
  const flick = Math.sin(clock * 9) >= 0 ? 1 : 0;

  shadow(ctx, x + 2, y + 26, 44, 6);
  edge(ctx, x + 3, y + 23, 42, 8, '#b87550', '#69434b');
  p(5, 24, 38, 2, '#e1a273');
  p(7, 27, 34, 1, '#8e544b');
  p(6, 30, 5, 2, '#69434b');
  p(37, 30, 5, 2, '#69434b');

  edge(ctx, x + 3, y + 1, 42, 24, '#8ed0c8', '#526d73');
  p(5, 4, 38, 18, '#459f9b');
  p(5, 4, 38, 2, '#a7e0d1');
  p(6, 6, 36, 1, '#71c5b9');
  p(5, 21, 38, 2, '#c9ad7b');
  for (const [gx, gy, color] of [[7,21,'#eee0aa'],[12,22,'#977c68'],[17,21,'#e5c992'],[23,22,'#967c69'],[29,21,'#f1d59f'],[35,22,'#a78d72'],[40,21,'#ead2a0']]) p(gx, gy, 2, 1, color);

  p(36, 15, 2, 6, '#347b68');
  p(33, 12, 2, 5, '#50a678');
  p(34, 16, 3, 2, '#50a678');
  p(39, 11, 2, 5, '#50a678');
  p(37, 16, 3, 2, '#75bc86');
  for (let i = 0; i < 3; i++) {
    const by = 7 + ((i * 5 + Math.floor(clock * 3)) % 13);
    p(31 + i % 2, 20 - by + 7, 1, 1, '#d6f4df');
  }
  if (feed && age < 2.4) {
    for (let i = 0; i < 3; i++) {
      const drop = age - .26 - i * .34;
      if (drop >= 0 && drop < .65) p(8 + i, 2 + Math.floor(drop * 12), 1, 1, '#ffe2a0');
    }
  }

  // Body center is (fx, fy); tail changes width on each flick.
  const tailX = left ? fx + 4 : fx - 6 - flick;
  p(tailX, fy - 3, 2 + flick, 2, '#e77e2c');
  p(tailX, fy + 1, 2 + flick, 2, '#e77e2c');
  p(left ? fx + 3 : fx - 4, fy - 1, 2, 2, '#f49a2e');
  p(fx - 3, fy - 2, 7, 5, '#e78624');
  p(fx - 2, fy - 3, 5, 7, '#ffb52e');
  p(fx - 2, fy - 2, 4, 2, '#ffd35c');
  p(fx, fy + 1, 2, 2, '#f39628');
  p(left ? fx - 3 : fx + 2, fy - 1, 1, 1, ink);
  p(left ? fx - 4 : fx + 3, fy, 1, 1, '#ffe5a0');

  // Front glass edge and small highlights remain in front of the fish.
  p(4, 3, 1, 19, '#c8f2df');
  p(6, 7, 1, 5, '#b9ece0');
  p(41, 5, 1, 8, '#c8f2df');
  p(7, 23, 34, 1, '#aee2d4');
  p(4, 0, 40, 2, '#52767a');
  p(6, 0, 36, 1, '#bce6d6');
}

function drawOfficeCat(ctx, x, y, facing, pose, t = 0) {
  const cream = '#fff0d4', fur = '#514556', pink = '#d99594';
  const green = '#d6e5ac', collar = '#ba5966', gold = '#f3bd69';
  const side = facing === 'east' || facing === 'west';
  const north = facing === 'north';
  const west = facing === 'west';
  const left = (dx, w) => west ? x + 1 - dx - w : x + dx;
  const p = (dx, dy, w, h, color = ink) =>
    rect(ctx, left(dx, w), y + dy, w, h, color);
  const box = (dx, dy, w, h) => edge(ctx, left(dx, w), y + dy, w, h, fur);
  const walk = pose === 'walk', happy = pose === 'purr', reach = pose === 'paw';
  const step = walk ? Math.floor(t * 8) % 4 : 0;
  const swish = Math.sin(t * (happy ? 8 : 4)) > .45 ? 1 : 0;
  const ear = (dx, dy, inner) => {
    p(dx, dy, 1, 1);
    p(dx, dy + 1, 2, 1);
    p(dx, dy + 2, 3, 2);
    p(dx, dy + 2, 1, 1, inner);
  };
  shadow(ctx, x - 8, y - 3, 16, 5);

  if (pose === 'sleep') {
    const breath = Math.sin(t * 2.8) > .4 ? 1 : 0;
    box(-8, -8 - breath, 15, 9 + breath);
    p(-5, -6, 6, 1, '#625367');
    ear(0, -9, pink);
    ear(6, -9, pink);
    box(0, -7, 8, 7);
    p(3, -3, 4, 2, cream);
    p(5, -3, 1, 1, pink);
    p(2, -4, 2, 1);
    p(-7, -4, 2, 4);
    p(-6, -1, 9, 2);
    p(1, -2, 3, 1);
    p(-5, 0, 5, 1, fur);
    return;
  }

  const headX = side ? 0 : -5;
  const stretch = reach ? Math.round(4 * Math.min(1, t / .45, Math.max(0, (5 - t) / .45))) : 0;
  const headY = (walk ? -10 : -11) - stretch;
  const bodyX = side ? -7 : -5;
  const bodyY = walk ? -8 : -7;
  if (side && walk) {
    p(-10, -8 - swish, 2, 5);
    p(-9, -5 - swish, 5, 2);
  } else {
    const tailX = side ? -8 : 4;
    p(tailX, -2, 5, 2);
    p(side ? -9 : 8, -5 - swish, 2, 4 + swish);
  }

  const stride = step === 1 ? 1 : step === 3 ? -1 : 0;
  const feet = side && walk ? [-6 - stride, -3 + stride, 2 - stride, 5 + stride]
    : side ? [-4, 3] : [-4, 2];
  feet.forEach((dx, i) => {
    const lift = walk && (i % 2 === 0 ? step === 1 : step === 3) ? 1 : 0;
    p(dx, -4 - lift, 2, 5);
  });
  box(bodyX, bodyY - stretch, side ? 13 : 10, 7 + stretch);
  const bibX = side ? 3 : -2;
  if (!north) {
    p(bibX, -6, side ? 2 : 4, 4, cream);
    p(bibX + (side ? 0 : 1), -2, 2, 1, cream);
  }
  feet.forEach((dx, i) => {
    const lift = walk && (i % 2 === 0 ? step === 1 : step === 3) ? 1 : 0;
    p(dx, -1 - lift, 2, 2, cream);
  });

  ear(headX + 1, headY - 3, north ? fur : pink);
  // Mirror the second ear's stair-step toward the crown.
  p(headX + 7, headY - 3, 1, 1);
  p(headX + 6, headY - 2, 2, 1);
  p(headX + 5, headY - 1, 3, 2);
  p(headX + 7, headY - 1, 1, 1, north ? fur : pink);
  box(headX, headY, side ? 9 : 10, 7);
  const neck = side ? 2 : -3;
  p(neck, headY + 6, side ? 4 : 6, 1, collar);
  if (!north) {
    p(side ? 5 : 0, headY + 7, 1, 1, gold);
    if (side) {
      p(6, headY + 3, 2, 1, happy ? ink : green);
      p(6, headY + 4, 3, 2, cream);
      p(8, headY + 4, 1, 1, pink);
    } else {
      p(-3, headY + 3, 2, 1, happy ? ink : green);
      p(1, headY + 3, 2, 1, happy ? ink : green);
      if (happy) {
        p(-4, headY + 4, 1, 1);
        p(3, headY + 4, 1, 1);
      }
      p(-2, headY + 4, 4, 2, cream);
      p(-1, headY + 4, 2, 1, pink);
    }
  }

  if (reach) {
    // Bat at the glass with alternating paws. The fish follows a beat later.
    const swing = pawSwing(t);
    const dx = swing > 0 ? 5 : -7;
    const top = -7 - Math.round(Math.abs(swing) * stretch * 3.75);
    p(dx, top + 1, 3, -3 - top);
    p(dx + 1, top + 2, 1, -6 - top, fur);
    p(dx, top, 3, 3, cream);
    p(dx + 1, top + 1, 1, 1, pink);
  }
}

function drawPetResponse(ctx, motion, interaction, actor, catX, catY) {
  if (!actor || motion.reduced || motion.actors.get(interaction?.id) !== actor ||
      actor.leaving || actor.arrival || actor.path.length || actor.person.status !== 'idle' ||
      actor.person.working || actor.person.handoff) return;
  const { kind, age } = interaction;
  const pet = kind === 'pet';
  const x = Math.round((actor.x + .5) * tile), y = Math.round((actor.y + .5) * tile);
  if (pet ? !atOwnDesk(actor, motion.layout) || catX !== x + tile || catY !== y + 5
    : kind !== 'feed' || actor.action !== 'water') return;
  const seed = actor.person.avatar ?? avatarSeed(actor.id);
  const coat = shirts[seed % shirts.length], hand = skin[(seed >>> 6) % skin.length];
  const lift = Math.min(1, age / (pet ? .38 : .24), ((pet ? 2.8 : 1.85) - age) / .4);
  if (!(lift > 0)) return;
  const stroke = Math.sin(age * 12);
  // The compact water stop is one tile higher relative to the rim.
  const reachY = pet ? catY - y - 13 + Math.abs(stroke) : Math.min(-4, aquarium(motion.layout)[1] * tile - y + 10) + stroke;
  const dx = Math.round(7 + lift * ((pet ? catX - x - 10 : 3) + stroke));
  const dy = Math.round(3 + lift * (reachY - 3));

  // Bend at the elbow and cover the standing sprite's resting hand.
  if (!pet) rect(ctx, x + 6, y + 3, 2, 2, coat);
  const steps = Math.max(dx - 5, Math.abs(dy), 1);
  for (const r of [2, 1]) for (let i = 0; i <= steps; i++) {
    const t = i / steps, bend = 6 * t * (1 - t);
    rect(ctx, x + 5 + (dx - 5) * t + (pet ? 0 : bend) - r, y + dy * t + (pet ? bend : 0) - r,
      2 * r, 2 * r, r === 2 ? ink : coat);
  }
  const hx = x + dx, hy = y + dy;
  if (!pet) {
    // A little striped shaker tips toward the left end of the tank.
    const tip = Math.round(lift * 3);
    edge(ctx, hx - 2, hy - 6, 6, 7, '#ec9450');
    rect(ctx, hx - 1, hy - 4, 4, 2, '#fff0bd');
    rect(ctx, hx - 1 + tip, hy - 8, 4, 3, ink);
    rect(ctx, hx + tip, hy - 7, 3, 1, '#adddd1');
  } else if (age > .5 && age < 1.72) {
    const cx = catX + 1, cy = catY - 16 - Math.floor((age - .5) * 7);
    rect(ctx, cx, cy, 2, 2, '#ff8795'); rect(ctx, cx + 3, cy, 2, 2, '#ff8795');
    rect(ctx, cx + 1, cy + 1, 3, 2, '#ed5878'); rect(ctx, cx + 2, cy + 3, 1, 1, '#ad394f');
  }
  rect(ctx, hx - 1, hy - 1, 3, 2, hand);
}

// Short asides use the same voice as desk thoughts and break-room dialogue.
const petLines = {
  coffee: ['My purr-colator!', 'No espresso, promise.'],
  dry: ['My new supervisor.', 'Fine dining again.'],
  precise: ['Both ears. Evenly.', 'Exactly three flakes.'],
  detective: ['Found the culprit!', 'Any leads down there?'],
  snacker: ['Not my sandwich!', 'Snack buddies!'],
  showman: ['Cue the purrs!', 'Bravo, little fin!'],
};

function petAside(interaction, actor) {
  if (!actor || interaction.age < .25 || interaction.age > 2.25) return null;
  const lines = petLines[personality(actor.person)];
  return { id: actor.id, line: lines[interaction.kind === 'feed' ? 1 : 0] };
}

function canGesture(motion, actor) {
  if (!atOwnDesk(actor, motion.layout) || actor.direction !== 'south') return false;
  const { id, person } = actor;
  return motion.petInteraction?.id !== id && person.status === 'idle' && !person.working && !person.printed && !person.handoff && !actor.delivery &&
    !motion.hasDeskVisit(actor) && !motion.hasDeployment(id) && !motion.hasTransfer(id) &&
    motion.transferTask?.toId !== id && !motion.transferQueue.some(t => t.toId === id && t.at <= motion.time) &&
    motion.coffee?.id !== id && !motion.meetingSeats.has(id) && !motion.breakPair?.ids.includes(id) &&
    !motion.speech.active.get(id)?.priority && !motion.speech.pending.get(id)?.priority;
}

// Keep animation timing on the renderer. Pick the least recently seen eligible
// desk instead of reserving fixed slots that can coincide with every break.
function deskGesture(art, motion, showMotion) {
  const state = art.deskGestures;
  const now = motion.clock;
  if (showMotion && state.id && now >= state.start && now - state.start < 1.65 &&
      canGesture(motion, motion.actors.get(state.id))) return state;
  state.id = null;
  if (!showMotion || now < state.after) return null;
  state.after = now + .25;
  for (const id of state.last.keys()) if (!motion.actors.has(id)) state.last.delete(id);
  let oldest = Infinity;
  for (const actor of motion.actors.values()) {
    if (!canGesture(motion, actor)) continue;
    const seed = actor.person.avatar ?? avatarSeed(actor.id);
    const last = state.last.get(actor.id) ?? -40 + seed % 13;
    if (now - last < 16 + seed % 7 || last >= oldest) continue;
    oldest = last;
    state.id = actor.id;
    state.start = now;
    state.after = now + 4 + seed % 13 / 10;
  }
  if (state.id) state.last.set(state.id, now);
  return state.id ? state : null;
}

function drawDeskGesture(ctx, habit, age, x, y, coat, face) {
  const lift = Math.min(1, age / .38, (1.65 - age) / .38);
  const p = (dx, dy, w, h, color) => rect(ctx, x + dx, y + dy, w, h, color);
  const arm = (dx, dy) => {
    // Sleeve from shoulder to wrist, with one pixel of outline.
    const steps = Math.max(1, dx - 5, 1 - dy);
    for (const r of [2, 1]) for (let i = 0; i <= steps; i++) {
      p(5 + (dx - 5) * i / steps - r, 1 + (dy - 1) * i / steps - r,
        2 * r + 1, 2 * r + 1, r === 2 ? ink : coat);
    }
    p(dx - 1, dy - 1, 3, 3, face);
  };
  if (habit === 'coffee') {
    // Raise an empty cup, tip it twice and peer inside.
    const tip = lift === 1 && Math.sin(age * 11) > 0;
    const top = 1 - Math.round(10 * lift) - (tip ? 2 : 0);
    arm(8, top + 4);
    coffeeCup(ctx, x + 7, y + top, false);
    if (tip) p(8, top + 2, 6, 1, '#fff0bd');
    if (lift > .7) {
      p(-4, -8, 8, 4, face);
      p(-1, -7, 1, 1, ink); p(2, -7, 1, 1, ink);
    }
  } else if (habit === 'dry') {
    // Long sideways glance, one eyebrow up, palm turned out.
    const glance = age > .18 && age < 1.42 ? -1 : 0;
    const shrug = Math.round(4 * lift);
    arm(8, 2 - shrug);
    p(7, 1 - shrug, 6, 2, face);
    p(-4, -8, 8, 4, face);
    if (age < .24 || age > .36) {
      p(-3, -7, 3, 1, '#fff0db'); p(0, -7, 3, 1, '#fff0db');
      p(-2 + glance, -7, 1, 1, ink); p(1 + glance, -7, 1, 1, ink);
    } else p(-3, -7, 6, 1, ink);
    p(0, -8 - Math.round(lift * 2), 3, 1, ink);
    if (glance) p(0, -5, 2, 1, ink);
  } else if (habit === 'precise') {
    // Slide two pencils to the desk edge and tap their ends flush.
    const top = -1 - Math.round(15 * lift);
    const offset = age < .62 ? 3 : age < .95 ? 1 : 0;
    arm(8 + (age > .5 && age < .95 ? 1 : 0), top + 6);
    for (let i = 0; i < 2; i++) {
      const dx = 8 + (i ? offset : 0), dy = top + i * 3;
      p(dx, dy, 10, 3, ink); p(dx + 1, dy + 1, 7, 1, i ? '#ffc25e' : '#89e0cf');
      p(dx + 8, dy + 1, 1, 1, '#fff0db');
    }
  } else if (habit === 'detective') {
    const cx = 8 - Math.round(6 * lift) + (lift === 1 ? Math.round(Math.sin(age * 7)) : 0);
    const cy = -Math.round(7 * lift);
    arm(cx + 6, cy + 6);
    for (let i = 2; i <= 5; i++) {
      p(cx + i, cy + i, 2, 2, ink); p(cx + i, cy + i, 1, 1, '#e39946');
    }
    edge(ctx, x + cx - 3, y + cy - 3, 7, 7, '#b4e1df', ink);
    p(cx - 1, cy - 2, 2, 1, '#fffcec');
    if (lift > .7) {
      p(cx - 1, cy - 1, 3, 3, ink); p(cx - 1, cy - 1, 1, 1, '#fffcec');
    }
  } else if (habit === 'snacker') {
    const bite = age > .68;
    const reach = lift * (bite ? Math.max(0, 1 - (age - .68) * 3) : 1);
    const cx = 10 - Math.round(7 * reach), cy = 1 - Math.round(5 * reach);
    arm(cx + 2, cy + 3);
    for (let row = -3; row <= 3; row++) {
      const w = Math.abs(row) === 3 ? 1 : Math.abs(row) === 2 ? 2 : 3;
      const left = bite && row < 0 ? 1 : -w;
      p(cx + left, cy + row, w - left + 1, 1, '#84402d');
      if (w > 1) p(cx + left + 1, cy + row, w - left - 1, 1, '#ffc364');
    }
    p(cx - 1, cy + 1, 1, 1, ink); p(cx + 1, cy - 1, 1, 1, ink);
    const fall = Math.floor((age - .68) * 22);
    if (bite && fall < 9) { p(2, fall - 4, 2, 1, '#ffdc85'); p(4, fall - 2, 1, 1, '#ffdc85'); }
  } else if (habit === 'showman') {
    const wave = Math.round(Math.sin(age * 12) * 3 * lift);
    const dx = 10 + wave, dy = 2 - Math.round(11 * lift);
    arm(dx, dy);
    p(dx - 2, dy - 2, 5, 4, face);
    for (const i of [-2, 0, 2]) p(dx + i + Math.sign(wave), dy - 4, 1, 2, face);
    p(dx - 3, dy, 1, 2, face);
  }
}

function pixelPerson(ctx, actor, clock, coffee = false, animateCoffee = false, layout = null, gesture = null) {
  const px = Math.round(actor.x * tile + 8), py = Math.round(actor.y * tile + 8);
  const seed = Number.isInteger(actor.person.avatar) ? actor.person.avatar : avatarSeed(actor.id);
  const chief = actor.id === 'codex';
  const face = chief ? '#d19874' : skin[(seed >>> 6) % skin.length];
  const cap = chief ? '#493844' : hair[(seed >>> 4) % hair.length];
  const coat = chief ? '#f0d9bb' : shirts[seed % shirts.length];
  const walking = actor.path.length > 0;
  const step = walking ? (Math.floor(actor.walked * 3.8) % 4) : 0;
  const gait = [0, 3, 0, -3][step];
  const bob = walking && step % 2 ? -1 : 0;
  const loungeSeat = !walking && (actor.action === 'break-seated' || actor.action === 'meeting-seated' || actor.action === 'checkin-seated');
  const seated = !walking && (actor.action === 'desk' || loungeSeat);
  const north = actor.direction === 'north';
  const typing = seatedTyping(actor, layout);
  const south = actor.direction === 'south';
  const side = !north && !south;
  const lean = typing ? (chief ? 7 : 4) : 0;
  const y = py - (seated ? 1 : 0) - lean + bob;

  shadow(ctx, px - 8, py + 1, 17, 10);
  if (animateCoffee) {
    const tremor = (Math.floor(clock * (walking ? 24 : 20)) + seed % 6) % 6;
    ctx.save();
    ctx.translate([0, 1, 0, -1, 0, 0][tremor], !seated && tremor === 4 ? -1 : 0);
  }
  if (loungeSeat) {
    if (!side) {
      rect(ctx, px - 5, y + 4, 3, 5, '#524051');
      rect(ctx, px + 2, y + 4, 3, 5, '#524051');
    } else {
      const facing = actor.direction === 'east' ? 1 : -1;
      rect(ctx, px + facing * 3 - 2, y + 3, 5, 4, '#524051');
      rect(ctx, px + facing * 5 - 2, y + 6, 5, 2, '#382c3b');
    }
  } else if (!seated) {
    rect(ctx, px - 4, y + 4 + gait, 3, 5, '#524051');
    rect(ctx, px + 1, y + 4 - gait, 3, 5, '#524051');
    rect(ctx, px - 5, y + 8 + gait, 4, 2, '#382c3b');
    rect(ctx, px + 1, y + 8 - gait, 4, 2, '#382c3b');
  }
  edge(ctx, px - (side ? 5 : 6), y - 4, side ? 11 : 13, 11, coat, '#604454');
  rect(ctx, px - 3, y + 3, 6, 2, chief ? '#bd9091' : '#2c2d383d');
  if (typing) {
    const level = chief ? codexPace : actor.person.pace;
    const reach = typingReach(clock, level, seed);
    for (const side of [-1, 1]) {
      const hand = y - 13 + side * reach;
      const x = px + side * 7 - 1;
      rect(ctx, x - 1, hand - 1, 5, y - hand + 2, '#604454');
      rect(ctx, x, hand + 3, 3, y - hand - 3, coat);
      rect(ctx, x, hand, 3, 3, face);
    }
  } else if (loungeSeat && !side) {
    rect(ctx, px - 7, y - 2, 3, 4, coat);
    rect(ctx, px + 4, y - 2, 3, 4, coat);
  } else if (loungeSeat) {
    const x = px + (actor.direction === 'east' ? 3 : -7);
    rect(ctx, x, y, 4, 3, coat);
    rect(ctx, x + (actor.direction === 'east' ? 2 : 0), y + 2, 2, 2, face);
  } else if (!seated) {
    rect(ctx, px - 7, y + 1 + gait / 2, 3, 4, coat);
    rect(ctx, px - 7, y + 3 + gait / 2, 2, 2, face);
    rect(ctx, px + 5, y + 1 - gait / 2, 3, 4, coat);
    rect(ctx, px + 6, y + 3 - gait / 2, 2, 2, face);
  }
  const hx = side ? (actor.direction === 'east' ? px - 3 : px - 5) : px - 5;
  edge(ctx, hx, y - 13, 10, 12, cap, '#443544');
  rect(ctx, hx + 2, y - 12, 5, 1, '#efd0a467');
  if (!north) {
    rect(ctx, hx + (actor.direction === 'east' ? 4 : 1), y - 8, side ? 5 : 8, 4, face);
    rect(ctx, hx + (actor.direction === 'west' ? 2 : 6), y - 7, 1, 1, '#4d3441');
    if (south) rect(ctx, hx + 3, y - 7, 1, 1, '#4d3441');
  }
  if (seed % 5 === 0 && !chief) {
    rect(ctx, hx - 1, y - 10, 11, 2, coat);
    rect(ctx, hx + 1, y - 14, 7, 4, coat);
  }
  if (chief) rect(ctx, px - 1, y + 1, 3, 3, '#ba7867');
  if (coffee) heldCoffee(ctx, px, y, actor.direction, coat, face);
  else if (actor.action === 'coffee-sipping') {
    const lift = Math.sin(clock * 10) > -.2;
    coffeeCup(ctx, px + (lift ? 1 : 4), y - (lift ? 8 : 3), true);
  }
  if (actor.delivery === 'carrying') sheet(ctx, px + 6, y - 2, actor.person.handoff?.kind, actor.person.handoff?.ink);
  if (gesture && actor.id === gesture.id) drawDeskGesture(ctx, personality(actor.person), clock - gesture.start, px, y, coat, face);
  if (animateCoffee) ctx.restore();
  return [px, py];
}

function drawPizza(ctx, motion) {
  const scene = motion.pizza;
  if (!scene || motion.reduced) return;
  const { courier, party, opened, taken, exiting } = scene;
  const [x, py] = pixelPerson(ctx, courier, motion.clock);
  const y = py - (courier.path.length && Math.floor(courier.walked * 3.8) % 2 ? 1 : 0);
  const red = '#be3941', tomato = '#ed5342', cream = '#fff1c4', crust = '#c07833';
  const brim = courier.direction === 'west' ? -3 : courier.direction === 'east' ? 3 : 0;
  // Red baseball cap, gold slice badge and two-tone uniform.
  edge(ctx, x - 6, y - 16, 13, 7, red);
  rect(ctx, x - 4, y - 15, 8, 2, tomato);
  rect(ctx, x - 6 + brim, y - 11, 13, 2, '#942939');
  rect(ctx, x - 2, y - 14, 5, 2, cream);
  rect(ctx, x - 1, y - 12, 3, 2, '#ffc24a');
  rect(ctx, x - 5, y - 1, 11, 6, red);
  rect(ctx, x - 5, y + 2, 11, 1, cream);
  if (exiting) return;

  const open = opened !== null;
  const age = open ? motion.clock - opened : 0;
  const bx = x + (courier.path.length ? (brim < 0 ? -8 : 8) : 0);
  const by = y + (open ? 2 : -1);
  shadow(ctx, bx - 14, by + 7, 29, 10);
  edge(ctx, bx - 15, by, 31, 16, '#be7842');
  edge(ctx, bx - 15, by, 31, 13, cream, '#864742');
  for (let i = -12; i <= 12; i += 4) rect(ctx, bx + i, by + 12, 2, 2, red);
  if (!open) {
    rect(ctx, bx - 12, by + 2, 25, 9, red);
    print(ctx, 'PIZZA', bx - 10, by + 3, cream, 7);
    rect(ctx, bx - 11, by + 13, 4, 2, skin[0]);
    rect(ctx, bx + 8, by + 13, 4, 2, skin[0]);
    return;
  }

  // Hinged lid and four separate pepperoni wedges, removed as hands reach in.
  const lid = Math.min(5, 1 + Math.floor(age * 20));
  edge(ctx, bx - 15, by - lid, 31, lid + 2, '#edbc80', '#88463e');
  for (let i = -12; i <= 12; i += 4) rect(ctx, bx + i, by - lid + 1, 2, 2, red);
  for (let i = taken; i < 4; i++) {
    const side = i % 2 ? 1 : -1, row = i < 2 ? -1 : 1;
    for (const [j, width] of [11, 10, 9, 7, 4].entries()) {
      const px = bx + (side < 0 ? -width : 1), dy = by + 6 + (j + 1) * row;
      rect(ctx, px, dy, width, 1, crust);
      if (j < 4) rect(ctx, px + (side < 0 ? 2 : 0), dy, width - 2, 1, '#ffc844');
    }
    rect(ctx, bx + side * 5 - 1, by + 6 + row * 3, 3, 2, red);
    rect(ctx, bx + side * 2, by + 6 + row * 2, 1, 1, '#61804f');
  }
  for (let i = 0; i < taken; i++) {
    const { id, side } = party[i];
    const actor = motion.actors.get(id);
    if (actor?.action !== 'pizza') continue;
    const t = age - .55 - (i + 1) * .95;
    const reach = Math.min(1, t * 3);
    const bite = t > .55 && Math.sin(t * 5) < 0;
    const hand = actor.x * tile + 8 - side * (bite ? 6 : 10);
    const lift = actor.y * tile + 8 - (bite ? 4 : 0);
    const sx = bx + (hand - bx) * reach;
    const sy = by + 6 + (lift - by - 6) * reach - Math.sin(Math.PI * reach) * 5;
    rect(ctx, sx - 3, sy + 2, 6, 2, skin[((actor.person.avatar ?? avatarSeed(id)) >>> 6) % skin.length]);
    rect(ctx, sx - 4, sy - 3, 9, 2, crust);
    for (let j = 0; j < 4; j++) rect(ctx, sx - 3 + j, sy - 1 + j, 7 - j * 2, 1, '#ffd257');
    rect(ctx, sx - 1, sy - 1, 2, 2, tomato);
  }
}

function labelPerson(ctx, actor, point, visit, quiet, discussingPay) {
  const [x, y] = point;
  let label = actor.person.name;
  const reviewing = actor.action === 'checkin-seated';
  const limit = reviewing ? 10 : actor.action === 'break-seated' ? 11 : 13;
  if (label.length > limit) label = label.slice(0, limit - 1) + '…';
  const w = label.length * 5 + 6;
  const active = ['working', 'revising'].includes(actor.person.status) || actor.person.working;
  const beside = discussingPay || actor.action === 'watching';
  const labelX = reviewing ? x - w / 2 : beside ? Math.max(2, x - w - 9)
    : actor.id === 'codex' && !['desk', ''].includes(actor.action) ? x + 9 : x - w / 2;
  const labelY = labelX === x + 9 || beside ? y - 2 : y + 11;
  edge(ctx, labelX, labelY, w, 11, '#fff0d2', active ? '#8a5663' : '#9a776b');
  print(ctx, label, labelX + 3, labelY + 2, '#483644', 8);
  if (quiet || actor.leaving || actor.action === 'checkin-seated') return;
  const action = visit || (actor.delivery === 'printing' ? 'Print' : '') || actor.thought ||
    (!actor.path.length && ['chat', 'water', 'fridge'].includes(actor.action) ? '···' : '');
  if (!action) return;
  const box = Math.max(12, action.length * 5 + 6);
  const bubble = Math.max(2, Math.min(ctx.canvas.width - box - 2, x - box / 2));
  const below = actor.delivery === 'printing';
  const top = below ? y + 26 : y - 28;
  edge(ctx, bubble, top, box, 11, '#fff2d6', '#7e5a69');
  rect(ctx, x - 1, below ? top - 2 : top + 11, 2, 2, '#7e5a69');
  print(ctx, action, bubble + 3, top + 2, '#624553', 7);
}

function speechBubble(ctx, actor, point, { cue, alternate, localLine, side, coffeeLine, pay }, used, furniture) {
  const [x, y] = point;
  const review = isVerdict(cue) ? verdicts[cue] : null;
  const printing = actor.delivery === 'printing';
  const message = printing && cue === 'printing' ? 'Printing…' : localLine ?? (review && alternate ? review.alternate : speechLines[cue]);
  const fill = pay ? (pay.to > pay.from ? '#ffedac' : '#ffd6cf') : localLine ? '#fff1db' : !review ? '#ffefce' :
    review.delta > 0 ? '#d9f4d0' : review.delta < 0 ? '#ffd6cf' : '#ffe4ad';
  const size = review ? 12 : 10;
  const width = pay && actor.id === 'codex' ? 128 : review || localLine ? 114 : 105;
  ctx.font = `bold ${size}px monospace`;
  const lines = [''];
  for (const word of message.split(' ')) {
    const text = lines.at(-1);
    if (text && ctx.measureText(text + ' ' + word).width > width) lines.push(word);
    else lines[lines.length - 1] = text ? text + ' ' + word : word;
  }
  const w = Math.ceil(Math.max(...lines.map(line => ctx.measureText(line).width))) + 11;
  const h = lines.length * (size + 1) + 8;
  const atDesk = actor.action === 'desk' && !actor.path.length && !coffeeLine;
  const bottom = y - (atDesk ? (actor.id === 'codex' ? 50 : 43) : 22);
  const clamp = (value, limit) => Math.min(limit - 4, Math.max(4, value));
  // Follow the floor position, independent of the sprite's stride and nearby desks.
  // Keep the entire coffee quip to the right, even as the visitor leaves a colleague's desk.
  const following = actor.path.length > 0 || coffeeLine;
  const below = printing || (pay && actor.id === 'codex');
  const tries = below && pay ? [[0, 0]] : printing ? [[0, 0], [-w / 2, 0], [0, h + 4]] : following
    ? [[coffeeLine ? w / 2 - 7 : 0, 0]]
    : [[0, 0], ...(localLine ? [[0, 13], [w / 2 + 20, 13]] : []),
      [-w / 2, 0], [w / 2, 0], [0, -h - 3], [0, h + 45]];
  const overlaps = (a, b) => a.left < b.left + b.w + 3 && a.left + a.w + 3 > b.left &&
    a.top < b.top + b.h + 3 && a.top + a.h + 3 > b.top;
  const options = tries.map(([dx, dy]) => ({
    left: clamp(x - w / 2 + dx, ctx.canvas.width - w),
    top: clamp((below ? y + (printing ? 30 : 20) : bottom - h) + dy, ctx.canvas.height - h), w, h,
  }));
  if (following && used.length) {
    // At most two speakers. Shift the runner's line to the nearest free side.
    const [other] = used;
    const [anchor] = options;
    for (const left of [Math.floor(other.left - w - 3), Math.ceil(other.left + other.w + 3)]) {
      options.push({ ...anchor, left: clamp(left, ctx.canvas.width - w) });
    }
    options.sort((a, b) => Math.abs(a.left - anchor.left) - Math.abs(b.left - anchor.left));
  } else if (side) options.unshift({ left: x + 14, top: y - 22, w, h, side: true });
  const clear = options.filter(a => !used.some(b => overlaps(a, b)));
  const box = following ? clear[0] : clear.find(a => !furniture.some(b => overlaps(a, b))) ?? clear[0];
  if (!box) return;
  used.push(box);
  const { left, top } = box;
  shadow(ctx, left, top + 2, w, h);
  edge(ctx, left, top, w, h, fill, '#69455a');
  if (box.side) {
    const tail = Math.max(top + 6, Math.min(top + h - 5, y - 8));
    shape(ctx, [[left + 1, tail - 4], [left + 1, tail + 4], [left - 6, tail + 1]], '#69455a');
    shape(ctx, [[left + 2, tail - 2], [left + 2, tail + 2], [left - 3, tail + 1]], fill);
  } else {
    const under = top + h < y;
    const tip = under ? top + h : top;
    const root = Math.max(left + 7, Math.min(left + w - 7, x));
    const tail = Math.max(root - 5, Math.min(root + 5, x));
    const tailY = tip + (under ? 6 : -6);
    shape(ctx, [[root - 4, tip - (under ? 1 : -1)], [root + 4, tip - (under ? 1 : -1)],
      [tail, tailY]], '#69455a');
    shape(ctx, [[root - 2, tip - (under ? 2 : -2)], [root + 2, tip - (under ? 2 : -2)],
      [tail, tailY + (under ? -2 : 2)]], fill);
  }
  lines.forEach((line, index) => print(ctx, line, left + 6, top + 4 + index * (size + 1), '#4b3448', size));
}

export function headshot(person) {
  const avatar = document.createElement('canvas');
  avatar.width = avatar.height = 24;
  avatar.className = 'portrait crew-portrait';
  avatar.setAttribute('aria-hidden', 'true');
  const ctx = avatar.getContext('2d');
  rect(ctx, 0, 0, 24, 24, person.id === 'codex' ? '#ac93c3' : furniture[person.seat] ?? '#dfbd9e');
  rect(ctx, 2, 2, 19, 19, '#fff0d754');
  rect(ctx, 2, 19, 20, 3, '#9a677f33');
  const actor = { id: person.id, person, x: .25, y: .55, direction: 'south', path: [], action: 'desk' };
  ctx.setTransform(2, 0, 0, 2, -12, -4);
  pixelPerson(ctx, actor, 0);
  return avatar;
}

export class OfficeArt {
  constructor(canvas, layout) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.back = document.createElement('canvas');
    // Hot updates clone renderer fields. Keep only IDs and times here.
    this.deskGestures = { after: .4, last: new Map() };
    this.resize(layout);
  }

  resize(layout) {
    this.coffeeWake = null;
    this.canvas.width = this.back.width = layout.cols * tile;
    this.canvas.height = this.back.height = layout.rows * tile;
    this.ctx.imageSmoothingEnabled = false;
    const ctx = this.back.getContext('2d', { alpha: false });
    planks(ctx, this.back.width, this.back.height);
    roomTiles(ctx, layout);
    walls(ctx, layout);
    lounge(ctx, layout);
    storage(ctx, layout);
    conferenceRoom(ctx, layout);
    for (const [x, y] of layout.plants) plant(ctx, x * tile + 1, y * tile, (x + y) % 2);
  }

  drawCoffeeWake(actor, clock) {
    if (!actor?.path.length) {
      this.coffeeWake = null;
      return;
    }
    const x = actor.x * tile + 8;
    const y = actor.y * tile + 15;
    const previous = this.coffeeWake;
    const distance = previous ? Math.hypot(x - previous.x, y - previous.y) : Infinity;
    if (previous?.id !== actor.id || clock < previous.at || distance > tile * 3) {
      this.coffeeWake = { id: actor.id, x, y, at: clock, puffs: [], foot: 1 };
      return;
    }
    if (distance >= 5 && clock - previous.at >= .065) {
      const dx = (previous.x - x) / distance;
      const dy = (previous.y - y) / distance;
      previous.puffs.push({
        x: previous.x + dx * 4 + dy * 8 * previous.foot,
        y: previous.y + dy * 4 - dx * 3 * previous.foot, dx, dy, at: clock,
      });
      previous.foot *= -1;
      Object.assign(previous, { x, y, at: clock });
    }
    previous.puffs = previous.puffs.filter(puff => clock - puff.at < .22);
    for (const puff of previous.puffs) {
      const t = (clock - puff.at) / .22;
      const px = puff.x + puff.dx * t * 5;
      const py = puff.y + puff.dy * t * 5 - t * 2;
      const radius = t < .55 ? 2 : 1;
      rect(this.ctx, px - radius, py, radius * 2 + 1, 2, t < .65 ? '#b77c67a6' : '#b77c674d');
      rect(this.ctx, px - radius + 1, py - 1, radius * 2 - 1, 2, t < .65 ? '#fae5becc' : '#fae5be55');
      if (t > .25) rect(this.ctx, px + radius + 2, py - 2, 1, 1, '#f4d2a4aa');
    }
  }

  draw(motion, visible = true) {
    this.drawScene(motion, visible);
    // A warning is persistent status. Draw it last, independently of labels,
    // speech, review turns, and the sprite's walking or typing animation.
    for (const actor of motion.actors.values()) {
      if (actor.leaving || actor.action === 'arrival-queued' || actor.person.employment !== 'at_risk') continue;
      const x = Math.round(actor.x * tile + 15);
      const y = Math.round(actor.y * tile - 12);
      edge(this.ctx, x, y, 10, 11, '#ffdb83', '#763f3c');
      print(this.ctx, '!', x + 2, y + 1, '#692e32', 9);
    }
  }

  drawScene(motion, visible) {
    const { ctx } = this;
    const { layout } = motion;
    const clock = motion.reduced ? .24 : motion.clock;
    ctx.drawImage(this.back, 0, 0);
    const now = motion.time || Date.now();
    const minute = Math.floor(now / 60000);
    if (this.minute !== minute) {
      this.minute = minute;
      const local = new Date(now);
      this.light = officeLight(local);
      this.season = officeSeason(local);
    }
    const light = this.light;
    officeWindows(ctx, layout, light);
    presentation(ctx, motion);
    const tv = motion.loungeTV;
    loungeDisplay(ctx, layout, tv, tv && !motion.reduced ? Math.max(0, clock - tv.onAt) : 0);
    const actors = [...motion.actors.values()];
    for (const d of layout.desks) desk(ctx, layout, d.index, actors.find(actor => !actor.leaving && actor.person.seat === d.index), clock);
    chiefDesk(ctx, layout, motion);
    copierOutput(ctx, layout, motion.printing, motion.reduced);
    breakRoom(ctx, layout, motion);
    drawServerRack(ctx, motion);
    const [tankX, tankY, tankW, tankH] = aquarium(layout);
    const encounter = visible && !motion.reduced ? motion.petInteraction : null;
    const visitor = encounter?.id && motion.actors.get(encounter.id);
    drawAquarium(ctx, tankX * tile, tankY * tile, clock, encounter?.kind ?? 'swim', encounter?.age ?? 0);
    frontDoor(ctx, layout, motion.frontDoor);
    drawSeason(ctx, layout, this.season, clock * 1000);
    // Shade the floor and furniture, keeping people, labels and speech legible.
    rect(ctx, 0, 0, layout.cols * tile, layout.rows * tile, light.shade);
    roomLighting(ctx, layout, light);
    const boosted = actors.find(actor => !actor.leaving && !actor.person.handoff &&
      actor.person.status === 'idle' && motion.hasCoffeeBoost(actor));
    const showMotion = visible && !motion.reduced;
    this.drawCoffeeWake(showMotion ? boosted : null, clock);
    const gesture = deskGesture(this, motion, showMotion);
    const ordered = [...actors.filter(actor => actor.action !== 'arrival-queued'), motion.lead].sort((a, b) => a.y - b.y);
    const labels = ordered.map(actor => {
      // Free the visitor’s hand for the shaker or the cat, even during a coffee boost.
      const holdingCup = actor === boosted && actor !== visitor;
      return [actor, pixelPerson(ctx, actor, clock, holdingCup, showMotion && holdingCup, layout, gesture)];
    });
    const cat = motion.cat;
    const catX = Math.round((cat.x + .5) * tile);
    const catY = Math.round((cat.y + .5) * tile) + 5;
    const catTime = cat.pose === 'paw' ? (encounter?.age ?? 0) : clock;
    drawOfficeCat(ctx, catX, catY, cat.direction, cat.pose, catTime);
    if (visitor) drawPetResponse(ctx, motion, encounter, visitor, catX, catY);
    const carrier = motion.actors.get(motion.deployment?.employeeId);
    if (carrier) drawDeploymentUSB(ctx, motion, carrier);
    if (visible && motion.pizza) drawPizza(ctx, motion);
    drawTransferredFolder(ctx, motion);
    for (const actor of actors) if (actor.departure) drawDeparture(ctx, motion, actor);
    const lead = motion.lead;
    const seated = lead.action === 'desk' && !lead.path.length &&
      lead.x === layout.chief[0] && lead.y === layout.chief[1];
    const regular = motion.speech.show(motion.time, new Set(ordered.map(actor => actor.id)), visible, seated);
    const payLine = visible && motion.paySpeech;
    const deskLine = payLine || (visible && motion.briefingSpeech);
    const speakers = deskLine ? new Map([[deskLine.id, { localLine: deskLine.line, pay: motion.visit?.pay }]]) : regular;
    const quip = motion.coffeeSpeech;
    const activeLine = quip ?? motion.breakSpeech ?? (speakers.size ? null : petAside(encounter, visitor));
    const chat = !deskLine && !motion.checkInLine && visible && activeLine && speakers.size < 2 && !speakers.has(activeLine.id) &&
      ![...speakers.values()].some(event => isVerdict(event.cue) || event.cue === 'review') ? activeLine : null;
    glass(ctx, layout, motion.glass);
    // A passing employee's label must not obscure the person receiving a review.
    const recipient = (motion.reviewVisit || payLine) && labels.find(([actor]) =>
      actor !== lead && (payLine ? actor.id === motion.visit.id : actor.person.seat === motion.reviewVisit.seat));
    for (const [actor, point] of labels) {
      if (actor.action === 'meeting-seated' || (actor.action === 'pizza' && actor.path.length <= 2)) continue;
      if (recipient && actor !== lead && actor !== recipient[0] &&
          Math.abs(point[0] - recipient[1][0]) < 32 && Math.abs(point[1] - recipient[1][1]) < 12) continue;
      const review = actor === motion.lead && motion.reviewVisit?.reviewing && motion.time >= motion.reviewVisit.arrivesAt;
      const visit = actor === motion.lead && motion.visit && !motion.visit.pay && !actor.path.length ? motion.visit.action : '';
      labelPerson(ctx, actor, point, review ? 'Review' : visit, speakers.size > 0 || Boolean(chat || motion.checkInLine),
        Boolean(motion.visit?.pay && actor.id === motion.visit.id && !lead.path.length && !actor.path.length));
    }
    if (visible && motion.checkInLine && !motion.verdictPending) {
      reviewDialogue(ctx, motion);
      return;
    }
    if (visible && motion.meetingLine && !payLine) {
      meetingDialogue(ctx, motion, labels);
      return;
    }
    if (visible && motion.transfer?.phase === 'pass' && !payLine && !motion.reviewVisit) {
      transferCaption(ctx, motion);
      return;
    }
    if (!speakers.size && !chat) return;
    const boxes = [];
    const [chiefCol, chiefRow] = layout.chiefDesk;
    const screen = loungeScreen(layout);
    const printer = printerFrame(layout);
    const furniture = [{ left: tankX * tile, top: tankY * tile, w: tankW * tile, h: tankH * tile },
      { left: printer.x, top: printer.y, w: printer.w, h: printer.h },
      { left: chiefCol * tile + 35, top: chiefRow * tile - 7, w: 56, h: 16 },
      { left: screen.x, top: screen.y, w: 72, h: 34 }];
    if (layout.rack) {
      const [x, y, w, h] = layout.rack;
      furniture.push({ left: x * tile, top: y * tile - 12, w: w * tile, h: h * tile + 12 });
    }
    for (const actor of actors) {
      if (actor.leaving) continue;
      const { x, y, w } = layout.desks[actor.person.seat];
      furniture.push({ left: x * tile + 10, top: y * tile, w: 42, h: 16 },
        { left: x * tile + 7, top: y * tile + 64, w: w * tile - 14, h: 10 });
    }
    const bubbles = [];
    for (const [id, event] of speakers) {
      // Separate identical consecutive reactions even if Codex hasn't moved.
      if (event.cue === motion.speech.reviews[0]?.cue && event.until - motion.time < 150) continue;
      const label = labels.find(([actor]) => actor.id === id);
      if (label) bubbles.push([...label, event]);
    }
    if (chat) {
      const label = labels.find(([actor]) => actor.id === chat.id);
      if (label) bubbles.push([...label, {
        localLine: chat.line, coffeeLine: Boolean(quip),
        side: layout.compact && label[0].action === 'break-seated' && label[0].direction === 'east',
      }]);
    }
    // A passing employee should never displace a seated speaker.
    bubbles.sort(([a], [b]) => Number(a.path.length > 0) - Number(b.path.length > 0));
    for (const [actor, point, event] of bubbles) {
      speechBubble(ctx, actor, point, event, boxes, furniture);
    }
  }
}
