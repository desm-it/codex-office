// The seasonal display is anchored to the bottom center of its reserved tiles.
// All artwork uses whole pixels at the office's native resolution.
const ink = '#503647';
const cream = '#fff2ca';
const gold = '#ffca58';
const coral = '#da4b4d';
const shadow = '#60334245';

function box(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function block(ctx, x, y, w, h, color, edge = ink) {
  box(ctx, x + 1, y, w - 2, h, edge);
  box(ctx, x, y + 1, w, h - 2, edge);
  box(ctx, x + 1, y + 1, w - 2, h - 2, color);
}

function gleam(ctx, x, y, color) {
  box(ctx, x - 2, y, 5, 1, color);
  box(ctx, x, y - 2, 1, 5, color);
}

function parcel(ctx, x, y, w, h, color, ribbon) {
  block(ctx, x, y, w, h, color);
  box(ctx, x + 1, y + 2, w - 2, 1, ribbon);
  const mid = x + Math.floor(w / 2);
  box(ctx, mid - 1, y, 2, h, ribbon);
  for (const dx of [-3, 0]) block(ctx, mid + dx, y - 2, 3, 3, ribbon, '#a35e39');
}

function evergreen(ctx, compact, festive, beat) {
  const high = compact ? 44 : 56;
  const tiers = compact ? [9, 14, 18] : [11, 17, 22];
  const tip = -high;
  const trunk = '#754848';
  block(ctx, -8, -14, 16, 13, '#ae6051');
  box(ctx, -6, -6, 12, 2, '#de9356');
  block(ctx, -4, -22, 8, 13, trunk);
  // Overlap stepped boughs from the lowest tier upward.
  for (let layer = 2; layer >= 0; layer--) {
    const r = tiers[layer];
    const y = tip + layer * (compact ? 8 : 10);
    const depth = r + 4;
    for (let i = 0; i <= depth; i += 2) {
      const w = Math.min(r, i + 1);
      box(ctx, -w - 1, y + i, 2 * w + 3, 4, '#304449');
    }
    for (let i = 0; i <= depth; i += 2) {
      const w = Math.min(r, i + 1);
      const base = y + i;
      box(ctx, -w, base + 1, 2 * w + 1, 2, '#256459');
      box(ctx, -w, base + 1, w + 1, 2, '#418658');
      if (w >= 4) box(ctx, -w + 1, base + 1, 3, 2, '#81ad69');
    }
    const hem = y + depth + 2;
    for (let x = -r + 2; x < r; x += 6) {
      box(ctx, x - 1, hem - 1, 5, 3, '#304449');
      box(ctx, x, hem - 2, 3, 3, '#336858');
    }
    // Tinsel for December, otherwise snow along the lower branches.
    for (let x = -r + 1; x < r; x += 2) {
      const rise = Math.round(4 * (x / r) ** 2);
      box(ctx, x, hem - rise - 3, 2, festive ? 1 : 3, festive ? gold : '#def3ef');
    }
    const colors = [coral, '#82dfdb', '#fa9291', '#ffdc69'];
    for (let i = -layer - 1; i <= layer + 1; i++) {
      const x = i * (compact ? 5 : 6);
      const by = hem - (Math.abs(i) % 2 ? 5 : 8);
      const index = i + layer * 3 + 4;
      if (festive) {
        block(ctx, x - 2, by - 2, 5, 5, colors[index % 4]);
        box(ctx, x - 1, by - 1, 1, 1, cream);
      }
      if ((index + beat) % 5 === 0) gleam(ctx, x, by, '#fffdd5');
    }
  }
  if (festive) {
    // Five pointed tree topper and wrapped parcels.
    const star = ['.....x.....','....xxx....','....xxx....','xxxxxxxxxxx',
      '.xxxxxxxxx.','..xxxxxxx..','..xxxxxxx..','..xxx.xxx..','.xx.....xx.'];
    for (const [row, line] of star.entries()) {
      for (let i = 0; i < line.length; i++) if (line[i] === 'x') {
        box(ctx, i - 5, tip + row - 7, 1, 2, '#aa572f');
        box(ctx, i - 5, tip + row - 7, 1, 1, gold);
      }
    }
    gleam(ctx, 0, tip - 3, beat % 3 ? cream : '#ffffff');
    parcel(ctx, compact ? -19 : -23, -10, 13, 10, coral, gold);
    parcel(ctx, compact ? 6 : 8, -11, 13, 11, '#9b78ba', cream);
    parcel(ctx, 1, -6, 9, 8, '#59a6a4', gold);
  }
}

// A short strand only on blank wall, between the first window and the rack.
function lights(ctx, compact, beat) {
  const left = compact ? 185 : 273;
  const span = compact ? 31 : 63;
  const colors = ['#fc796b', gold, '#89d8ba'];
  for (let dx = 0; dx <= span; dx++) {
    const y = 12 + Math.round(5 * Math.sin(Math.PI * dx / span));
    box(ctx, left + dx, y, 1, 2, '#2e514d');
    if (dx % 8 === 3) {
      const bulb = Math.floor(dx / 8);
      block(ctx, left + dx - 1, y + 1, 4, 5, (bulb + beat) % 5 ? colors[bulb % 3] : cream);
    }
  }
}

function basket(ctx, x, y, small) {
  const r = small ? 10 : 15;
  const weave = '#cb8052';
  // Curved willow handle, grass, then eggs, all behind the woven rim.
  for (const outline of [true, false]) {
    for (let dx = 0; dx < r - 2; dx++) {
      const top = y - r - 9 - Math.round(Math.sqrt((r - 2) ** 2 - dx ** 2));
      for (const side of [-1, 1]) {
        const left = x + side * dx;
        if (outline) box(ctx, left - 1, top, 3, 5, ink);
        else box(ctx, left, top + 1, 1, 3, '#efa568');
      }
    }
  }
  for (const dx of [-r + 1, r - 3]) block(ctx, x + dx - 1, y - r - 10, 4, r + 4, weave);
  block(ctx, x - r, y - 14, r * 2, 6, '#5e9d54');
  const eggs = ['#da72a5', '#7ed3c7', gold, '#b895d6', '#f69562'];
  for (let i = 0; i < (small ? 3 : 5); i++) {
    const left = x - r + 1 + i * 5;
    const top = y - (i % 2 ? 23 : 21);
    const color = eggs[small ? (i + 2) % 5 : i];
    block(ctx, left, top + 3, 8, 8, color);
    block(ctx, left + 1, top, 6, 8, color);
    box(ctx, left + 1, top + 5, 6, 4, color);
    box(ctx, left + 2, top + 2, 2, 2, cream);
    box(ctx, left + 1, top + 6, 6, 1, cream);
    box(ctx, left + 3, top + 5, 2, 1, cream);
  }
  block(ctx, x - r + 2, y - 10, r * 2 - 4, 11, weave);
  block(ctx, x - r, y - 12, r * 2, 5, '#ffc178');
  for (let row = 0; row < 2; row++) {
    for (let dx = 3 + row * 2; dx < 2 * r - 6; dx += 5) box(ctx, x - r + dx, y - 7 + row * 3, 3, 2, '#efa568');
  }
  for (const dx of [-5, 0]) block(ctx, x + dx, y - 12, 5, 5, small ? '#7dd0ca' : coral);
  box(ctx, x - 1, y - 11, 2, 3, gold);
}

function pumpkin(ctx, x, y, large, beat) {
  const r = large ? 12 : 8;
  const h = large ? 18 : 13;
  block(ctx, x - 2, y - h - 4, 5, 8, '#607f46');
  block(ctx, x - r, y - h + 2, 2 * r + 1, h - 3, '#b84b32');
  block(ctx, x - r + 3, y - h, 2 * r - 5, h, '#ed7c34');
  box(ctx, x - r + 2, y - h + 4, r * 2 - 3, h - 8, '#ed7c34');
  for (const dx of [-r + 4, r - 4]) box(ctx, x + dx, y - h + 2, 1, h - 5, '#c85834');
  box(ctx, x - 3, y - h + 1, 6, 2, '#ffb34e');
  const glow = beat % 3 ? gold : cream;
  for (const dx of [-1, 1]) {
    const eye = x + dx * (large ? 5 : 3);
    block(ctx, eye - 2, y - h + 4, 5, 5, glow);
    box(ctx, eye - dx - 1, y - h + 4, 2, 2, ink);
  }
  if (large) {
    box(ctx, x - 7, y - 7, 15, 3, ink);
    box(ctx, x - 5, y - 6, 11, 1, glow);
    box(ctx, x - 4, y - 5, 9, 3, ink);
    box(ctx, x - 2, y - 5, 2, 1, glow);
    box(ctx, x + 1, y - 5, 2, 1, glow);
  } else box(ctx, x - 2, y - 3, 5, 1, ink);
}

function flowers(ctx, season) {
  const summer = season === 'summer';
  const fall = season === 'autumn';
  const petals = summer ? [gold, '#efa632'] : ['#f68fad', '#ffe4d5'];
  const height = summer ? 43 : 37;
  if (fall) {
    block(ctx, -3, -40, 6, 27, '#925445');
    for (let dx = 0; dx <= 11; dx++) {
      box(ctx, -dx, -21 - dx, 3, 5, '#713f37');
      box(ctx, dx - 2, -20 - dx, 3, 4, '#713f37');
    }
  }
  const stems = fall ? [[-11,-32], [10,-30], [8,-40], [-6,-42], [0,-35]]
    : [[-11, -height + 9], [10, -height + 5], [0, -height]];
  for (const [x, y] of stems) {
    if (fall) {
      const leaf = x === 10 ? '#f59631' : x < 0 ? '#c9473d' : '#e55b30';
      for (const [i, width] of [1,2,2,3,7,6,6,5,8,7,6,5,6,3,1].entries()) {
        box(ctx, x - width, y - 9 + i, 2 * width + 1, 1, '#863d39');
        box(ctx, x - width + 1, y - 9 + i, 2 * width - 1, 1, leaf);
      }
      box(ctx, x, y - 5, 1, 11, '#ffb64f');
      for (const d of [1,2,3,4]) {
        box(ctx, x - d, y + 3 - d, 1, 1, gold);
        box(ctx, x + d, y + 3 - d, 1, 1, gold);
      }
    } else {
      block(ctx, x - 1, y, 3, -y - 10, '#518550', '#416052');
      for (const side of [-1, 1]) {
        const row = y + 10 + (side < 0 ? 2 : 5);
        block(ctx, x + side * 4 - 4, row, 8, 5, '#518550', '#415649');
        box(ctx, x + side * 4 - 2, row + 1, 4, 1, '#adc66a');
      }
      const r = summer ? 6 : 5;
      for (const [i, [dx, dy]] of [[-r,0], [r,0], [0,-r], [0,r], [-4,-4], [4,4], [-4,4], [4,-4]].entries()) {
        block(ctx, x + dx - 2, y + dy - 2, 5, 5, petals[i % 2], '#955353');
      }
      block(ctx, x - 3, y - 3, 7, 7, summer ? '#884934' : gold);
      box(ctx, x - 1, y - 2, 2, 2, summer ? '#d07a43' : cream);
    }
  }
  block(ctx, -13, -14, 27, 14, '#b6654c');
  block(ctx, -16, -16, 33, 6, '#df8d67');
  box(ctx, -13, -15, 26, 1, '#ffbd7d');
  box(ctx, -11, -9, 3, 7, '#dd8159');
  box(ctx, -8, -8, 17, 1, '#ffb98f');
  box(ctx, -8, -5, 17, 1, '#ffb98f');
  if (fall) {
    for (const [x, y] of [[-18,-4], [-8,1], [13,-2]]) {
      block(ctx, x, y, 6, 4, gold, '#b35329');
      box(ctx, x + 3, y - 1, 2, 2, '#de6f30');
    }
  }
}

export function drawSeason(ctx, layout, season, time = 0) {
  if (!layout.decor || !season) return;
  const [col, row, w, h] = layout.decor;
  const { compact } = layout;
  const beat = Math.floor(time / 650);
  if (season === 'christmas') lights(ctx, compact, beat);
  ctx.save();
  ctx.translate((col + w / 2) * 16, (row + h) * 16 - (compact ? 10 : 13));
  const half = compact ? 19 : 24;
  box(ctx, -half, -3, half * 2, 6, shadow);
  box(ctx, -half + 4, -5, half * 2 - 8, 10, shadow);
  if (season === 'christmas' || season === 'winter') evergreen(ctx, compact, season === 'christmas', beat);
  else if (season === 'easter') {
    basket(ctx, -6, -6, false);
    basket(ctx, 10, 1, true);
  } else if (season === 'halloween') {
    pumpkin(ctx, -7, -5, true, beat);
    pumpkin(ctx, 10, 0, false, beat + 1);
    // Two little paper bats on wire picks.
    for (const [x, y] of [[-10, -40], [8, -34]]) {
      box(ctx, x, y + 3, 1, 14, '#654050');
      block(ctx, x - 2, y - 1, 5, 6, ink);
      for (const side of [-1, 1]) {
        box(ctx, x + side * 4 - 2, y - 2, 5, 5, ink);
        box(ctx, x + side * 6 - 2, y - 3, 5, 3, ink);
        box(ctx, x + side, y + 1, 1, 1, gold);
      }
    }
  } else flowers(ctx, season);
  ctx.restore();
}
