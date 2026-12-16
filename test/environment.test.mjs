import { test } from 'node:test';
import assert from 'node:assert/strict';
import { officeLight } from '../plugins/codex-office/viewer/game-art.mjs';
import { createLayout, tile, walkPath } from '../plugins/codex-office/viewer/game-model.mjs';
import { drawSeason } from '../plugins/codex-office/viewer/seasons.mjs';

test('evening lights fade in without turning down the entire office', () => {
  const at = (h, m = 0) => officeLight(new Date(2026, 11, 12, h, m));
  const day = at(12), night = at(23);
  assert.notEqual(day.pane, night.pane);
  assert.deepEqual(at(0), night);
  assert.equal(day.glow, 0);
  assert.equal(night.glow, 1);
  assert.ok(at(18).glow > 0 && at(18).glow < 1);
  const opacity = light => parseInt(light.shade.slice(7), 16) / 255;
  assert.ok(opacity(night) > opacity(day));
  for (let minute = 0; minute < 1440; minute += 15) {
    const light = at(0, minute);
    assert.ok(opacity(light) <= .25);
    assert.ok(light.glow >= 0 && light.glow <= 1);
  }
});

for (const compact of [false, true]) {
  const size = compact ? 'compact' : 'wide';
  test(size + ' floor keeps every desk, seat and amenity reachable around the displays', () => {
    const plan = createLayout(compact);
    const [x,y,w,h] = plan.decor;
    const obstacles = [plan.nook.lamp, plan.meeting.lamp];
    for (let i=0; i<w; i++) for (let j=0; j<h; j++) obstacles.push([x+i,y+j]);
    for (const cell of obstacles) assert.ok(plan.blocked.has(cell.join(',')), cell.join(','));
    const destinations = [plan.chief, plan.glassDoor, plan.printerStop, plan.waterStop, plan.rackStop,
      plan.fridgeStop, plan.espressoStop, ...plan.desks.flatMap(d => [d.chair,d.visit]),
      ...[...plan.nook.seats,...plan.meeting.seats].map(s => s.cell)];
    for (const target of destinations) {
      assert.deepEqual(walkPath(plan, plan.entry, target, true).at(-1), target);
      assert.deepEqual(walkPath(plan, target, plan.entry).at(-1), plan.entry);
    }
  });

  test(size + ' seasonal art stays within the display and the top wall', () => {
    const plan = createLayout(compact);
    const [left,top,width,height] = plan.decor.map(n => tile * n);
    const scenes = new Set();
    for (const name of ['christmas','easter','halloween','winter','spring','summer','autumn']) {
      const artwork = [];
      let x = 0, y = 0;
      const ctx = {
        save() {}, restore() { x = y = 0; },
        translate(dx, dy) { x += dx; y += dy; },
        fillRect(a,b,w,h) {
          const px = x+a, py = y+b;
          if (py >= 0 && py+h <= 2*tile) return;
          assert.ok(px>=left && px+w<=left+width && py>=top && py+h<=top+height,
            name+' at '+[px,py,w,h]);
          artwork.push([px,py,w,h,this.fillStyle]);
        },
      };
      drawSeason(ctx,plan,name,0);
      assert.ok(artwork.length > 2, name);
      scenes.add(JSON.stringify(artwork));
    }
    assert.equal(scenes.size,7);
  });
}
