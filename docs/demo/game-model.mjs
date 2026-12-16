import { SpeechQueue } from './speech.mjs';

export const tile = 16;
const baseWorkPace = 1.2;
const workTiers = ['luna', 'terra', 'sol', 'astra'];
export const paceLevel = tier => Math.max(1, workTiers.indexOf(tier) + 1);
export const validPace = level => Number.isInteger(level) && level >= 1 && level <= 4 ? level : 1;
export const workSpeed = level => (validPace(level) + 2) / 3;
export const codexPace = 4;
const escortSpeed = 8.5;
const loungeChannels = ['cartoons', 'news', 'stocks'];
const announceAt = .28, replyAt = 2.45, leaveAt = 4.85;
const entryMeeting = ([x, y]) => [x, y - 1];
export const visitTypes = new Map([
  ['hire', 'Welcome'], ['reassign', 'Briefing'], ['review', 'Review'], ['warning', 'Feedback'],
  ['final_warning', 'Feedback'], ['feedback', 'Feedback'], ['dismiss', 'Check-in'],
]);

const key = (x, y) => `${x},${y}`;
const equals = (a, b) => a[0] === b[0] && a[1] === b[1];
const near = (x, y, point, range) => Math.hypot(x - point[0], y - point[1]) < range;
const at = (x, y) => [x, y];
const meetingAction = actor => actor.action === 'meeting-walk' || actor.action === 'meeting-seated';
const checkInAction = actor => actor.action === 'checkin-walk' || actor.action === 'checkin-seated';
const checkInTurn = 3400;
const packingSeconds = 3;
const priorityVisit = visit => visit?.pay || ['Review', 'Feedback'].includes(visit?.action);
const deploymentWindow = 120_000;
const deploymentSeconds = { pickup: .7, insert: .8, deploy: 3.2, success: 1.1 };
const deploymentNext = { pickup: 'carry', carry: 'insert', insert: 'deploy', deploy: 'success', success: 'return' };
const deployAction = actor => actor.action.startsWith('deploy-');

export function reviewedDeployment(person, report) {
  const grade = person?.lastVerdict;
  return Boolean(person && report && grade && Number.isInteger(person.seat) &&
    typeof report.id === 'string' && /^[a-zA-Z0-9._:-]{1,128}$/.test(report.id) &&
    typeof report.turnId === 'string' && report.turnId && Number.isFinite(report.at) &&
    person.result === 'complete' && person.turnId === report.turnId && person.id === report.employeeId &&
    grade.employeeId === person.id && grade.turnId === person.turnId && Number.isFinite(grade.at) && grade.at <= report.at &&
    ['excellent', 'adequate'].includes(grade.verdict));
}

// Store only opaque event IDs, once the scene actually starts in this tab.
function sceneHistory(kind) {
  const key = 'codex-office-' + kind;
  const seen = new Set();
  try {
    const saved = JSON.parse(globalThis.window?.sessionStorage?.getItem(key) ?? '[]');
    if (Array.isArray(saved)) for (const id of saved.slice(-60)) if (typeof id === 'string') seen.add(id);
  } catch { /* Tab storage can be disabled. */ }
  return {
    has: id => seen.has(id),
    add(id) {
      seen.add(id);
      if (seen.size > 60) seen.delete(seen.values().next().value);
      try { globalThis.window?.sessionStorage?.setItem(key, JSON.stringify([...seen])); } catch { /* Keep in-memory deduplication. */ }
    },
  };
}

export const transferLifetime = 120_000;
export const slideSeconds = 2.8;
const transferAction = actor => actor.action.startsWith('transfer-');
const transferKinds = new Set(['design', 'code', 'report']);

function meetingLayout(compact) {
  const [x, y, w, h] = compact ? [13, 32, 10, 7] : [26, 21, 19, 7];
  const row = y + 3;
  const [left, width] = compact ? [15, 5] : [31, 10];
  const columns = compact ? [16, 18, 15, 19] : [34, 37, 32, 39];
  const head = left + width;
  return {
    x, y, w, h, door: at(x, row), table: [left, row, width, 1],
    lamp: at(x + w - 2, y + h - 1),
    seats: [
      { cell: at(head, row), facing: 'west', approach: at(head + 1, row) },
      ...columns.flatMap(col => [
        { cell: at(col, row - 1), facing: 'south', approach: at(col, row - 2) },
        { cell: at(col, row + 1), facing: 'north', approach: at(col, row + 2) },
      ]),
    ],
  };
}

export function aquarium(layout) {
  return layout.compact ? [18, 6, 3, 2] : [42, 10, 3, 2];
}

export function createLayout(compact) {
  const size = compact ? { cols: 24, rows: 40 } : { cols: 46, rows: 29 };
  const room = compact ? { x: 2, y: 2, w: 12, h: 8 } : { x: 2, y: 2, w: 14, h: 10 };
  const glassDoor = compact ? at(9, 9) : at(10, 11);
  const entry = at(12, size.rows - 1);
  const chief = compact ? at(7, 6) : at(8, 7);
  const chiefDesk = compact ? [4, 4, 7, 2] : [5, 5, 7, 2];
  const fridge = compact ? [20, 3, 2, 2] : [42, 4, 2, 2];
  const cooler = compact ? [16, 5, 1, 2] : [40, 10, 1, 2];
  const pantry = compact ? [16, 3, 4, 2] : [39, 3, 5, 1];
  const table = compact ? [1, 13, 2, 2] : null;
  const nookBack = compact ? 34 : 20;
  const chairRow = compact ? 36 : 24;
  const sofaRow = compact ? 38 : 26;
  const nook = {
    seats: [
      { cell: at(3, chairRow), approach: at(4, chairRow), facing: 'east' },
      { cell: at(7, sofaRow), approach: at(7, sofaRow - 1), facing: 'north' },
    ],
    partition: [1, nookBack, 8, 1],
    wallReturn: [1, nookBack + 1, 1, 3],
    chair: [2, chairRow, 2, 1],
    sofa: [4, sofaRow, 5, 1],
    table: at(5, chairRow),
    lamp: at(2, nookBack + (compact ? 1 : 2)),
    plant: at(8, nookBack + 2),
    rug: [1.25, nookBack + .55, 8.7, compact ? 4.75 : 6.85],
  };
  const meeting = meetingLayout(compact);
  const shelf = compact ? [20, 10, 3, 1] : null;
  const printer = compact ? [21, 19, 2, 1] : [40, 17, 3, 2];
  const rack = compact ? [14, 2, 2, 2] : [22, 2, 3, 2];
  const rackStop = at(rack[0] + 1, rack[1] + rack[3]);
  // All seasonal displays share one footprint so routes stay valid at midnight.
  const decor = compact ? [1, 28, 3, 4] : [3, 13, 4, 5];
  const plants = compact ? [at(2, 10), at(21, 7), at(2, 25), at(21, 30)]
    : [at(2, 13), at(14, 3), at(43, 13), at(24, 26), at(37, 3)];
  const desks = Array.from({ length: 8 }, (_, index) => {
    const x = compact ? [4, 14][index % 2] : [17, 23, 29, 35][index % 4];
    const y = compact ? 11 + Math.floor(index / 2) * 5 : index < 4 ? 6 : 14;
    const w = compact ? 5 : 4;
    return { x, y, w, chair: at(x + 1, y + 2), visit: at(x + 2, y + 3), index };
  });
  const blocked = new Set();
  function mark(x, y, w, h) {
    for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < h; dy++) blocked.add(key(x + dx, y + dy));
  }
  mark(0, 0, size.cols, 2);
  mark(0, size.rows - 1, size.cols, 1);
  mark(0, 0, 1, size.rows);
  mark(size.cols - 1, 0, 1, size.rows);
  blocked.delete(key(...entry));
  mark(room.x, room.y + room.h - 1, room.w, 1);
  mark(room.x + room.w - 1, room.y, 1, room.h);
  blocked.delete(key(...glassDoor));
  mark(meeting.x, meeting.y, meeting.w, 1);
  mark(meeting.x, meeting.y + meeting.h - 1, meeting.w, 1);
  mark(meeting.x, meeting.y, 1, meeting.h);
  mark(meeting.x + meeting.w - 1, meeting.y, 1, meeting.h);
  blocked.delete(key(...meeting.door));
  mark(...meeting.table);
  for (const { cell } of meeting.seats) mark(...cell, 1, 1);
  for (const prop of [chiefDesk, fridge, cooler, pantry, table, shelf, printer, rack, decor, nook.partition,
    nook.wallReturn, nook.chair, nook.sofa]) if (prop) mark(...prop);
  for (const [x, y] of [nook.table, nook.plant, nook.lamp]) mark(x, y, 1, 1);
  // The lamp base sits on the glass return. Leave clearance for its shade.
  if (compact) mark(meeting.lamp[0], meeting.lamp[1] - 1, 1, 1);
  for (const [x, y] of plants) mark(x, y, 1, 1);
  for (const desk of desks) mark(desk.x, desk.y, desk.w, 2);

  const fridgeStop = at(fridge[0], fridge[1] + 2);
  const waterStop = at(cooler[0] + 1, cooler[1] + 1);
  const printerStop = at(printer[0], printer[1] + printer[3]);
  const espressoStop = at(pantry[0] + 2, pantry[1] + pantry[3]);
  return { ...size, compact, room, glassDoor, entry, chief, chiefDesk, fridge, cooler, pantry, table, nook, meeting, shelf,
    printer, printerStop, rack, rackStop, desks, plants, decor, fridgeStop, waterStop, espressoStop, blocked };
}

// The lid extends past the base tiles. Keep the artwork and the routes in sync.
export function printerFrame(layout) {
  const [col, row, width, height] = layout.printer;
  const w = layout.compact ? 26 : 30;
  const h = layout.compact ? 27 : 31;
  return { x: col * tile + (width * tile - w) / 2, y: (row + height) * tile - h - 10, w, h };
}

export function walkPath(layout, start, end, reservedSeat = false) {
  if (equals(start, end)) return [];
  const offsets = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  const startKey = key(...start);
  const endKey = key(...end);
  const reserved = [...layout.nook.seats, ...layout.meeting.seats];
  const chair = reservedSeat ? reserved.find(seat => equals(seat.cell, end)) : null;
  const fromSeat = reserved.find(seat => equals(seat.cell, start));
  // Like the raised printer lid, the glass tank needs clearance on both floor plans.
  const [tankX, tankY, tankW, tankH] = aquarium(layout);
  const printer = printerFrame(layout);
  const pickup = equals(end, layout.printerStop);
  const rackVisit = equals(end, layout.rackStop);
  // Allow for a carried sheet at either side, feet behind and hats in front.
  const left = (printer.x - 18) / tile - .5;
  const right = (printer.x + printer.w + 18) / tile - .5;
  const back = (printer.y - 22) / tile - .5;
  const front = (printer.y + printer.h + 17) / tile - .5;
  const cameFrom = new Map([[startKey, null]]);
  const frontier = [start];
  for (let index = 0; index < frontier.length; index++) {
    const [x, y] = frontier[index];
    const here = key(x, y);
    if (here === endKey) {
      const path = [];
      for (let cell = endKey; cell !== startKey; cell = cameFrom.get(cell)) path.push(cell.split(',').map(Number));
      return path.reverse();
    }
    for (const [dx, dy] of offsets) {
      const next = [x + dx, y + dy];
      if (next[0] >= tankX && next[0] < tankX + tankW && next[1] >= tankY && next[1] < tankY + tankH) continue;
      if (next[0] > left && next[0] < right && next[1] > back && next[1] < front) continue;
      if (!pickup && equals(next, layout.printerStop)) continue;
      if (!rackVisit && equals(next, layout.rackStop)) continue;
      const id = key(...next);
      if (fromSeat && here === startKey && !equals(next, fromSeat.approach)) continue;
      const seating = chair && id === endKey && equals([x, y], chair.approach);
      if (next[0] < 0 || next[1] < 0 || next[0] >= layout.cols || next[1] >= layout.rows ||
        (layout.blocked.has(id) && !seating) || cameFrom.has(id)) continue;
      cameFrom.set(id, here);
      frontier.push(next);
    }
  }
  return [];
}

export const checkInChair = layout => [layout.chief[0] + 3, layout.chief[1]];

function chiefPath(layout, start, end, avoid = null) {
  const { room, glassDoor } = layout;
  const inside = ([x, y]) => x >= room.x && x < room.x + room.w && y >= room.y && y < room.y + room.h;
  const crossesDoor = inside(start) !== inside(end);
  const route = (from, to, restrictInside) => {
    const blocked = new Set(layout.blocked);
    if (avoid) blocked.add(key(...avoid));
    for (let x = room.x - 1; x <= room.x + room.w; x++) {
      for (let y = room.y - 1; y <= room.y + room.h; y++) {
        if (inside([x, y]) !== restrictInside && !equals([x, y], glassDoor)) blocked.add(key(x, y));
      }
    }
    return walkPath({ ...layout, blocked }, from, to, true);
  };
  if (!crossesDoor) return route(start, end, inside(start));
  const approach = route(start, glassDoor, inside(start));
  const onward = route(glassDoor, end, inside(end));
  if ((!approach.length && !equals(start, glassDoor)) || (!onward.length && !equals(end, glassDoor))) return [];
  return [...approach, ...onward];
}

const floorPlans = [createLayout(false), createLayout(true)];
const deskTravel = (seat, endpoints, pace) => Math.max(...floorPlans.map(layout => {
  const [start, end] = endpoints(layout, layout.desks[seat]);
  return walkPath(layout, start, end).length;
})) * pace;

export const printTravel = (seat, level) => deskTravel(seat, (layout, desk) => [desk.chair, layout.printerStop],
  110 / (baseWorkPace * workSpeed(level)));
export const reviewTravel = (seat, fromSeat) => deskTravel(seat, (layout, desk) => [
  layout.desks[fromSeat]?.visit ?? layout.chief, desk.visit,
], 93 / (baseWorkPace * workSpeed(codexPace)));
export const onboardingTravel = seat => Math.max(...floorPlans.map(layout => {
  const meet = entryMeeting(layout.entry);
  const desk = layout.desks[seat];
  return walkPath(layout, layout.chief, meet).length + walkPath(layout, meet, desk.visit).length + 4;
})) * 1000 / escortSpeed + 500;

export function avatarSeed(id) {
  return [...id].reduce((hash, char) => (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0, 127);
}

const personalities = ['coffee', 'dry', 'precise', 'detective', 'snacker', 'showman'];

// The mobile feed aliases IDs but carries the original avatar seed across devices.
export function personality(person) {
  return personalities[((person.avatar ?? avatarSeed(person.id)) >>> 13) % personalities.length];
}

// All three views (projector, card and open desk) use the same assignment header.
export function slideHeading(motion) {
  const line = motion.meetingLine;
  if (!line) return motion.meeting?.kind === 'general' ? 'Team meeting' : 'Brainstorm';
  if (line.decision) return 'Decision';
  return (line.actorIds ?? [line.actorId]).map(id =>
    id === 'codex' ? 'Codex' : motion.actors.get(id)?.person.name).filter(Boolean).join(' + ');
}

export function atOwnDesk(actor, layout) {
  if (!actor || !layout || actor.receiving || actor.arrival || actor.leaving || actor.path.length) return false;
  const chief = actor.id === 'codex';
  // The lead starts in the chair before the first motion tick sets its action.
  if (actor.action !== 'desk' && !(chief && actor.action === '')) return false;
  const chair = chief ? layout.chief : layout.desks[actor.person.seat]?.chair;
  return Boolean(chair && actor.x === chair[0] && actor.y === chair[1]);
}

function spawnLayoutActor(id, point, person) {
  return { id, person, x: point[0], y: point[1], cell: point, path: [], direction: 'north',
    walked: 0, target: null, action: '', pause: 0, idleFor: 0, wander: (person.avatar ?? avatarSeed(id)) % 4, leaving: false };
}

function walkCells(actor, step, continuous) {
  while (step > 0 && actor.path.length) {
    const [x, y] = actor.path[0];
    const dx = x - actor.x;
    const dy = y - actor.y;
    const remaining = Math.hypot(dx, dy);
    actor.direction = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'east' : 'west') : (dy >= 0 ? 'south' : 'north');
    if (remaining > step) {
      actor.x += dx / remaining * step;
      actor.y += dy / remaining * step;
      actor.walked += step;
      return;
    }
    actor.x = x;
    actor.y = y;
    actor.cell = actor.path.shift();
    actor.walked += remaining;
    if (!continuous) return;
    step -= remaining;
  }
}

const catCycle = ['watch', 'pet', 'roam', 'pet', 'nap'];
const catDurations = { watch: 5, pet: 3, roam: 1.25, nap: 5.5 };
const catPlaces = {
  wide: { home: [42, 13], nap: [7, 18], roam: [[16, 12], [25, 19], [38, 12]] },
  compact: { home: [21, 8], nap: [2, 16], roam: [[9, 12], [11, 29], [20, 15]] },
};
const catFloor = layout => catPlaces[layout.compact ? 'compact' : 'wide'];
const catDeskSpot = ({ chair: [x, y] }) => [x + 1, y];

function spawnCat(layout) {
  const cell = catFloor(layout).home;
  return { x: cell[0], y: cell[1], cell, path: [], direction: 'west', pose: 'sit', walked: 0 };
}

function catPath(layout, cat, end, occupied) {
  const blocked = new Set([...layout.blocked, ...occupied]);
  const { room, meeting } = layout;
  for (const { x, y, w, h } of [room, meeting]) {
    for (let col = x; col < x + w; col++) for (let row = y; row < y + h; row++) blocked.add(key(col, row));
  }
  for (const spot of [layout.entry, layout.waterStop, layout.fridgeStop, layout.espressoStop,
    layout.printerStop, layout.rackStop, ...layout.desks.map(desk => desk.chair)]) blocked.add(key(...spot));
  if (blocked.has(key(...end))) return null;
  const path = walkPath({ ...layout, blocked }, cat.cell, end);
  if (!path.length && !equals(cat.cell, end)) return null;
  if (!near(cat.x, cat.y, cat.cell, .01)) path.unshift(cat.cell);
  return path;
}

const deskStates = new Set(['working', 'revising', 'queued', 'handoff', 'queued_review', 'approaching', 'reviewing']);
const voices = {
  coffee: {
    work: ['Brew, then do.', 'This needs espresso.', 'Grinding through it.'],
    idle: ['Is it coffee time?', 'I smell a fresh pot.', 'My mug looks lonely.'],
    coffee: ['Now we’re brewing!', 'Ah, bean magic.'],
    raise: ['More coffee money!', 'Ooh, fancy beans!'],
    cut: ['There goes my latte.', 'Back to drip coffee.'],
  },
  dry: {
    work: ['Living the dream.', 'How thrilling.', 'I can hardly wait.'],
    idle: ['What a spectacle.', 'Riveting silence.', 'Still here, then.'],
    coffee: ['A stirring event.', 'Ah. Consequences.'],
    raise: ['Well, look at that.', 'I might smile.'],
    cut: ['Bold choice.', 'How generous.'],
  },
  precise: {
    work: ['One pixel left.', 'Let me align that.', 'Almost symmetrical.'],
    idle: ['Is that centered?', 'I see a stray pixel.', 'The grid feels calm.'],
    coffee: ['Exactly one shot.', 'Perfect temperature.'],
    raise: ['A tidy increase.', 'That adds up nicely.'],
    cut: ['That sum looks off.', 'Check the decimal.'],
  },
  detective: {
    work: ['Follow the clue.', 'What am I missing?', 'Let me investigate.'],
    idle: ['Something is afoot.', 'Who left that there?', 'Curious indeed.'],
    coffee: ['The plot thickens.', 'The beans did it.'],
    raise: ['A welcome discovery!', 'Well, case closed!'],
    cut: ['Now that is suspect.', 'Follow the money.'],
  },
  snacker: {
    work: ['One bite, then work.', 'No crumbs on keys.', 'Pretzels call to me.'],
    idle: ['Got any snacks?', 'Is it lunch yet?', 'I hear a wrapper.'],
    coffee: ['Goes well with cake.', 'Needs a biscuit.'],
    raise: ['Extra snack budget!', 'Nachos on me!'],
    cut: ['Fewer treats, I bet.', 'My chips fund!'],
  },
  showman: {
    work: ['And now, the work!', 'Behold my next act.', 'Watch sparks fly!'],
    idle: ['Awaiting my cue.', 'The stage is quiet.', 'Where is my crowd?'],
    coffee: ['The show goes on!', 'I have been revived!'],
    raise: ['A standing ovation!', 'Encore, please!'],
    cut: ['A tragic twist!', 'Alas, my fortune!'],
  },
};

const idleRoutes = {
  coffee: ['water', 'desk', 'fridge', 'chat', 'water'],
  dry: ['desk', 'water', 'fridge', 'desk', 'chat'],
  precise: ['desk', 'desk', 'water', 'fridge', 'chat'],
  detective: ['water', 'chat', 'fridge', 'chat', 'desk'],
  snacker: ['fridge', 'water', 'fridge', 'chat', 'desk'],
  showman: ['water', 'fridge', 'chat', 'chat'],
};

// Every column is a turn that can be spoken by either guest in the same scene.
const loungeScripts = {
  coffee: [
    ['Coffee with snacks?', 'Good with a dark roast.', 'I’ll dunk mine.', 'I’ll get the mugs.'],
    ['Nice and quiet here.', 'Even the grinder rests.', 'Just the drip, drip.', 'Then back to the beans.'],
  ],
  dry: [
    ['Any office snacks?', 'A bold snack strategy.', 'Truly groundbreaking.', 'No crumbs of dissent.'],
    ['Remarkably quiet.', 'Try not to spoil it.', 'Our finest moment.', 'Tell absolutely no one.'],
  ],
  precise: [
    ['Time for a snack?', 'One portion each.', 'Two napkins, folded.', 'Leave it crumb-free.'],
    ['A quiet minute?', 'An exact sixty seconds.', 'Exactly sixty ticks.', 'That was about right.'],
  ],
  detective: [
    ['Who hid the snacks?', 'Let’s check the pantry.', 'There’s a crumb trail.', 'Case closed.'],
    ['Suspiciously quiet.', 'Could be our lucky day.', 'No witnesses so far.', 'I’ll close the file.'],
  ],
  snacker: [
    ['Who wants crackers?', 'I vote for pretzels.', 'There’s dip, too.', 'Save me the last one.'],
    ['Quiet enough to chew?', 'I’ll chew quietly.', 'Maybe skip the chips.', 'No crunchy encore.'],
  ],
  showman: [
    ['Presenting: snacks!', 'A star-studded spread.', 'Make way for the dip!', 'Take a bow, snacks.'],
    ['Cue the intermission.', 'Hold the applause.', 'A moment of silence.', 'And end scene.'],
  ],
};
const wiredScripts = {
  coffee: ['I think in espresso.', 'Maybe half a shot.', 'My brain has crema.', 'We do serve water.'],
  dry: ['My pulse has a pulse.', 'What a surprise.', 'A perfectly calm blur.', 'I’m exhausted for you.'],
  precise: ['My eyes just zoomed.', 'Count to ten. Slowly.', 'I counted the dust.', 'Let’s pace ourselves.'],
  detective: ['I can hear the clues.', 'I suspect caffeine.', 'My hunch has a hunch.', 'Case for decaf.'],
  snacker: ['My crumbs are racing.', 'Here, try a cracker.', 'My biscuit is winning.', 'A snack might help.'],
  showman: ['My thoughts tap dance.', 'Save it for the show.', 'Now for the encore!', 'And curtain.'],
};

function breakDialogue(guests, variant, caffeinated) {
  const [first, second] = guests.map(actor => {
    const type = personality(actor.person);
    const scripts = loungeScripts[type];
    return caffeinated ? wiredScripts[type] : scripts[variant % scripts.length];
  });
  if (caffeinated && variant === 0) return ['I alphabetized air.', 'Start with coffee.', first[2], second[3]];
  return [first[0], second[1], first[2], second[3]];
}

const coffeeSpeed = 2.4;
const breakTurn = 2.6;
const canTakeBreak = person => person?.status === 'idle' && !person.working && !person.handoff;

function ambientThought(actor, seconds) {
  const seed = actor.person.avatar ?? avatarSeed(actor.id);
  const moment = seconds + (seed % 310) / 10;
  if (moment < 7 || moment % 32 > 3.2 || actor.delivery || actor.leaving || actor.person.employment === 'at_risk') return '';
  const working = ['working', 'revising', 'reviewing'].includes(actor.person.status);
  if (!working && !canTakeBreak(actor.person)) return '';
  const lines = voices[personality(actor.person)][working ? 'work' : 'idle'];
  return lines[(Math.floor(moment / 32) + seed) % lines.length];
}

export class OfficeMotion {
  constructor(compact, arrivals = {}, shownReviews, shownDeployments = sceneHistory('deployments'), shownTransfers = sceneHistory('transfers')) {
    this.layout = createLayout(compact);
    this.cat = spawnCat(this.layout);
    this.pet = { clock: 0, after: .75, cycle: 0, desk: 0, roam: 0, trip: null, feed: null, lastWater: null, visible: true };
    this.actors = new Map();
    this.lead = spawnLayoutActor('codex', this.layout.chief, { name: 'Codex' });
    this.people = new Map();
    this.queue = [];
    this.visit = null;
    this.seen = new Set();
    this.seenTurns = new Set();
    this.arrivals = arrivals;
    this.arrivalQueue = [];
    this.escort = null;
    this.speech = new SpeechQueue(shownReviews);
    this.ready = false;
    this.clock = 0;
    this.thinkingLap = null;
    this.thinkingAfter = 0;
    this.watchAfter = 32;
    this.time = 0;
    this.reviewVisit = null;
    this.reviewOrigin = null;
    this.scheduledCheckIn = null;
    this.checkIn = null;
    this.checkInLine = null;
    this.checkInMotion = null;
    this.seenDepartures = new Set();
    this.glass = 0;
    this.frontDoor = 0;
    this.fridge = 0;
    this.water = 0;
    this.coffee = null;
    this.coffeeAfter = 1.8;
    this.coffeeNumber = 0;
    this.breakPair = null;
    this.breakAfter = 3.2;
    this.breakNumber = 0;
    this.loungeChannel = 0;
    this.breakSpeech = null;
    this.meeting = null;
    this.shownMeetings = sceneHistory('meetings');
    this.pendingMeeting = null;
    this.meetingSeats = new Map();
    this.meetingLine = null;
    this.meetingElapsed = 0;
    this.celebration = null;
    this.shownDeployments = shownDeployments;
    this.deploymentQueue = [];
    this.deployTask = null;
    this.shownTransfers = shownTransfers;
    this.transferQueue = [];
    this.transferTask = null;
  }

  get loungeTV() { return this.breakPair?.tv ?? null; }
  get petInteraction() {
    const { visible, feed, trip } = this.pet;
    if (this.reduced || !visible) return null;
    if (feed && this.catEmployee(feed.id, 'feed')) return { kind: 'feed', id: feed.id, age: feed.age };
    if (trip?.age == null) return null;
    if (trip.kind === 'watch' || (trip.kind === 'pet' && this.catEmployee(trip.id, 'pet'))) {
      return { kind: trip.kind, id: trip.id, age: trip.age };
    }
    return null;
  }
  get deployment() {
    const task = this.deployTask;
    return task ? { employeeId: task.employeeId, phase: task.phase, progress: task.progress } : null;
  }
  get transfer() {
    const task = this.transferTask;
    if (!task) return null;
    const { fromId, toId, kind, phase, progress, source, label } = task;
    return { fromId, toId, kind, phase, progress, source, label };
  }
  payFor(id) {
    if (this.visit?.id === id && this.visit.pay) return this.visit.pay;
    return this.queue.find(item => item.id === id && item.pay)?.pay;
  }

  get paySpeech() {
    const pay = this.visit?.pay;
    const actor = pay && this.actors.get(this.visit.id);
    if (!pay?.announced || this.lead.path.length || this.reviewVisit || this.verdictPending || actor?.action !== 'desk' ||
        actor.path.length || actor.person.handoff) return null;
    if (pay.elapsed >= replyAt) return { id: this.visit.id, line: pay.reply };
    const rate = '$'.repeat(pay.to);
    return { id: 'codex', line: pay.to > pay.from ? `Pay raise! Now ${rate}` : `Pay cut. Now ${rate}` };
  }

  get briefingSpeech() {
    if (this.reviewVisit || this.verdictPending) return null;
    if (this.escort?.stage === 'follow' && this.clock < this.escort.welcomeUntil) return { id: 'codex', line: 'Welcome! This way.' };
    if (this.lead.path.length || this.visit?.action !== 'Briefing') return null;
    const actor = this.actors.get(this.visit.id);
    if (!atOwnDesk(actor, this.layout)) return null;
    const task = actor.person.assignmentId && actor.person.task;
    const label = task && task.length <= 40 && !/\S{16}/.test(task) ? task : 'A new assignment!';
    return { id: 'codex', line: label };
  }

  get verdictPending() {
    const current = this.speech.active.get('codex');
    return this.speech.reviews.length > 0 || (current?.priority === 2 && current.until > this.time);
  }
  get coffeeSpeech() {
    const visit = this.coffee;
    return visit?.phase === 'boost' && this.clock < visit.sayUntil
      ? { id: visit.id, line: visit.line } : null;
  }

  resize(compact) {
    if (this.layout.compact === compact) return;
    this.cancelThinking();
    if (this.breakPair) this.endBreak();
    this.endCoffee();
    this.endPizza();
    this.layout = createLayout(compact);
    this.cat = spawnCat(this.layout);
    Object.assign(this.pet, { after: this.pet.clock + .75, cycle: 0, trip: null, feed: null, lastWater: null });
    this.meetingLine = null;
    this.reviewOrigin = null;
    this.checkInMotion = null;
    const lead = this.lead.person;
    this.lead = spawnLayoutActor('codex', this.layout.chief, lead);
    for (const [id, actor] of this.actors) {
      const desk = this.layout.desks[actor.person.seat];
      if (actor.departure && desk) this.resizeDeparture(actor);
      else if (actor.leaving || !desk) this.actors.delete(id);
      else if (actor.arrival && !actor.arrivalStarted) {
        this.actors.set(id, this.newArrival(actor.person, actor.arrival));
      } else {
        this.actors.set(id, { ...spawnLayoutActor(id, desk.chair, actor.person),
          lastBreak: actor.lastBreak, lastCoffee: actor.lastCoffee, action: 'desk' });
      }
    }
    this.escort = null;
    if (this.visit) this.queue.unshift(this.visit);
    this.visit = null;
    this.resizeDeployment();
    this.resizeTransfer();
  }

  sync(snapshot, people) {
    const first = !this.ready;
    this.ready = true;
    if (Number.isFinite(snapshot.serverNow)) this.time = Math.max(this.time, snapshot.serverNow);
    this.speech.sync(snapshot.speech ?? [], this.time || Date.now(), snapshot.activity);
    if (snapshot.reviewVisit && !this.reviewVisit && this.visit) {
      this.queue.unshift(this.visit);
      this.visit = null;
    }
    if (snapshot.reviewVisit && !this.reviewVisit && this.escort) {
      this.escort.stage = 'rejoin';
      this.escort.trail.length = 0;
    }
    if (this.reviewVisit && !snapshot.reviewVisit) {
      this.lead.path = [];
      this.lead.target = null;
      this.lead.timeroute = null;
    }
    if (snapshot.reviewVisit?.startsAt !== this.reviewVisit?.startsAt) {
      const elapsed = this.time - (snapshot.reviewVisit?.startsAt ?? 0);
      this.reviewOrigin = !first && snapshot.reviewVisit && elapsed >= 0 && (elapsed < 550 || meetingAction(this.lead) || checkInAction(this.lead))
        ? [...this.lead.cell] : null;
    }
    this.reviewVisit = snapshot.reviewVisit ?? null;
    const previous = this.people;
    this.people = new Map(people.filter(person => this.layout.desks[person.seat] && person.employment !== 'dismissed' &&
      !this.seenDepartures.has(person.id)).map(person => [person.id, person]));
    const dismissals = new Set(snapshot.activity.filter(event => event.type === 'dismiss').map(event => event.employeeId));
    this.syncMeetings(snapshot);
    if (this.visit?.pay && !this.people.has(this.visit.id)) this.visit = null;
    this.queue = this.queue.filter(item => !item.pay || this.people.has(item.id));
    if (this.breakPair?.ids.some(id => !canTakeBreak(this.people.get(id)))) this.endBreak();
    if (this.coffee && !canTakeBreak(this.people.get(this.coffee.id))) {
      const { id } = this.coffee;
      const actor = this.actors.get(id);
      const handoff = this.people.get(id)?.handoff;
      if (actor && handoff && handoff.leaveAt <= this.time && this.time < handoff.printAt) actor.printOrigin = actor.cell;
      this.endCoffee();
    }
    for (const [id, actor] of this.actors) {
      const person = this.people.get(id);
      if (person) {
        actor.person = person;
        if (actor.arrival) continue;
        if (!person.handoff && actor.delivery) {
          actor.delivery = null;
          actor.path = [];
          actor.target = null;
          this.move(actor, this.layout.desks[person.seat].chair, 'desk');
        }
        if (actor.leaving || (!person.handoff && deskStates.has(person.status) && actor.action !== 'desk' && !checkInAction(actor) &&
            !(meetingAction(actor) && this.meetingSeat(actor)) && this.transferTask?.fromId !== id)) {
          actor.leaving = false;
          this.move(actor, this.layout.desks[person.seat].chair, 'desk');
        }
      } else if (!actor.leaving) {
        const dismissed = !actor.person.native && (dismissals.has(id) || ['active', 'at_risk'].includes(actor.person.employment));
        this.beginDeparture(actor, dismissed);
      }
    }
    for (const [id, person] of this.people) {
      if (this.actors.has(id)) continue;
      const chair = this.layout.desks[person.seat].chair;
      const key = person.arrival?.key;
      if (key && !this.arrivals.has?.(key) && (!person.handoff || this.time < person.handoff.leaveAt)) {
        this.actors.set(id, this.newArrival(person, key));
        this.arrivalQueue.push(id);
        continue;
      }
      const actor = spawnLayoutActor(id, first ? chair : this.layout.entry, person);
      this.actors.set(id, actor);
      this.move(actor, chair, 'desk');
    }

    // A real planning phase or a multi-part assignment with open work.
    const open = snapshot.checklist?.tasks?.filter(task => task.state === 'active' || task.state === 'queued');
    const planning = Boolean((snapshot.activeId && snapshot.assignment?.state === 'planning') ||
      ((snapshot.activeId || snapshot.linked?.coordinator?.active) && open?.length >= 2));
    if (planning && !this.planning) this.thinkingAfter = this.clock + 5;
    this.planning = planning;
    this.lead.person.checklist = snapshot.checklist;
    this.lead.person.turnId = snapshot.turnId;
    this.lead.person.preview = snapshot.preview ?? (snapshot.detail || snapshot.checklist?.title ? {
      kind: 'text', mode: 'read', content: snapshot.detail || snapshot.checklist.title,
    } : null);
    this.lead.person.working = Boolean(snapshot.activeId || snapshot.linked?.coordinator?.active);
    // A quick native job may finish before Codex gets to the desk. A printout
    // supersedes that briefing, including one interrupted by another review.
    const staleBrief = visit => visit?.action === 'Briefing' && (this.kickoffGuest(visit.id) ||
      (this.people.get(visit.id)?.native && this.people.get(visit.id).result !== 'working'));
    this.queue = this.queue.filter(visit => !staleBrief(visit));
    if (staleBrief(this.visit)) this.visit = null;
    const paid = new Set();
    for (const event of [...snapshot.activity].reverse()) {
      if (this.seen.has(event.id)) continue;
      this.seen.add(event.id);
      const actor = this.actors.get(event.employeeId);
      if (actor?.leaving || (event.employeeId === snapshot.checkIn?.employeeId &&
          ['warning', 'final_warning', 'feedback'].includes(event.type))) continue;
      if (event.type === 'pay' && previous.has(event.employeeId) && this.people.has(event.employeeId) &&
          workTiers.includes(event.from) && workTiers.includes(event.tier)) {
        this.queuePay(event.employeeId, paceLevel(event.from), paceLevel(event.tier), event.id);
        paid.add(event.employeeId);
        continue;
      }
      if (event.sequenced || !visitTypes.has(event.type) || !actor || (event.type === 'hire' && actor.arrival)) continue;
      if (first && event.runId !== snapshot.activeId) continue;
      this.enqueue(event.employeeId, visitTypes.get(event.type));
    }
    // The private viewer only receives pace. Never infer a pay change from a linked model switch.
    for (const [id, person] of this.people) {
      const before = previous.get(id)?.pace;
      if (!paid.has(id) && !person.native && person.employment !== 'linked' && Number.isInteger(before) && Number.isInteger(person.pace) &&
          before !== person.pace) this.queuePay(id, validPace(before), validPace(person.pace), id + this.time);
    }
    for (const person of [snapshot.linked?.engineer, snapshot.linked?.qa]) {
      if (!person?.turn || !this.actors.has(person.id)) continue;
      const visitKey = `${person.id}:${person.turn}:${person.active}`;
      if (this.seenTurns.has(visitKey)) continue;
      this.seenTurns.add(visitKey);
      // The server sequences linked reviews after placement. Older feeds only
      // sent an active flag and still need their local completion visit.
      if (!person.active && person.status) {
        this.queue = this.queue.filter(visit => visit.id !== person.id || visit.action !== 'Briefing');
        if (this.visit?.id === person.id && this.visit.action === 'Briefing') this.visit = null;
        continue;
      }
      if (!this.actors.get(person.id).arrival && (person.active || !first)) this.enqueue(person.id, person.active ? 'Briefing' : 'Review');
    }
    this.queueDeployments(snapshot.deployments);
    this.cancelUnavailableDeployment();
    this.queueTransfers(snapshot.transfers);
    this.cancelUnavailableTransfer();
    this.setCheckIn(snapshot.checkIn);
  }

  queueTransfers(events) {
    if (!Array.isArray(events)) return;
    const now = this.time || Date.now();
    const pending = new Set(this.transferQueue.map(event => event.id));
    for (const event of events) {
      if (typeof event?.id !== 'string' || !event.id || typeof event.fromId !== 'string' || typeof event.toId !== 'string' ||
          event.fromId === event.toId || !transferKinds.has(event.kind) || !Number.isFinite(event.at) ||
          !['message', 'handoff'].includes(event.source) ||
          event.at < now - transferLifetime || event.at > now + 5000 ||
          this.shownTransfers.has(event.id) || pending.has(event.id)) continue;
      const { id, fromId, toId, kind, at, source } = event;
      const label = source === 'handoff' && typeof event.label === 'string' ? event.label.trim().slice(0, 100) : '';
      this.transferQueue.push({ id, fromId, toId, kind, at, source, label,
        fromTurnId: event.fromTurnId ?? this.people.get(fromId)?.turnId,
        toTurnId: event.toTurnId ?? this.people.get(toId)?.turnId });
      pending.add(id);
    }
    this.transferQueue.sort((a, b) => a.at - b.at);
  }

  hasTransfer(id) {
    return this.transferTask?.fromId === id || this.actors.get(id)?.returningFromTransfer ||
      this.transferQueue.some(event => event.fromId === id &&
      event.at <= this.time && event.at >= this.time - transferLifetime);
  }

  currentTransfer(event) {
    const sender = this.people.get(event.fromId), recipient = this.people.get(event.toId);
    return sender && recipient && (!event.fromTurnId || sender.turnId === event.fromTurnId) &&
      (!event.toTurnId || recipient.turnId === event.toTurnId);
  }

  canSendTransfer(actor) {
    return actor && (canTakeBreak(actor.person) || ['working', 'revising'].includes(actor.person.status)) &&
      !actor.leaving && !actor.arrival && !actor.delivery && !actor.person.handoff && !actor.person.printed &&
      !this.layout.blocked.has(key(...actor.cell)) && !this.meetingSeats.has(actor.id) &&
      this.reviewVisit?.seat !== actor.person.seat &&
      !this.hasDeskVisit(actor) && !this.hasDeployment(actor.id) &&
      this.coffee?.id !== actor.id && !this.breakPair?.ids.includes(actor.id);
  }

  canReceiveTransfer(actor) {
    if (!actor || actor.leaving || actor.arrival || actor.person.handoff || actor.person.printed ||
        !['idle', 'working', 'revising'].includes(actor.person.status) || this.hasDeployment(actor.id) || this.hasDeskVisit(actor) ||
        this.meetingSeats.has(actor.id) || this.reviewVisit?.seat === actor.person.seat ||
        actor.action !== 'desk' || actor.path.length || this.payFor(actor.id)) return false;
    const desk = this.layout.desks[actor.person.seat];
    return desk && near(actor.x, actor.y, desk.chair, .01);
  }

  cancelUnavailableTransfer() {
    const task = this.transferTask;
    if (!task) return;
    const sender = this.actors.get(task.fromId);
    const recipient = this.actors.get(task.toId);
    if (!this.currentTransfer(task) || !this.canSendTransfer(sender) ||
        (task.phase !== 'return' && (!this.canReceiveTransfer(recipient) || recipient.person.seat !== task.toSeat))) {
      this.finishTransfer(sender);
    }
  }

  finishTransfer(sender) {
    this.restoreTransferFacing();
    this.transferTask = null;
    if (sender && !sender.leaving && !sender.arrival && !sender.person.handoff && transferAction(sender)) {
      this.move(sender, this.layout.desks[sender.person.seat].chair, 'desk');
      sender.returningFromTransfer = sender.path.length > 0;
    }
  }

  transferStop(seat) {
    const { chair } = this.layout.desks[seat];
    return at(chair[0] + 2, chair[1]);
  }

  restoreTransferFacing() {
    if (this.transferTask?.phase !== 'pass') return;
    const recipient = this.actors.get(this.transferTask.toId);
    if (recipient) recipient.receiving = false;
    if (recipient?.direction === 'east' && recipient.action === 'desk') recipient.direction = this.transferTask.recipientDirection;
  }

  setTransferPhase(sender, phase) {
    const task = this.transferTask;
    this.restoreTransferFacing();
    task.phase = phase;
    task.progress = 0;
    task.elapsed = 0;
    const action = 'transfer-' + phase;
    if (phase === 'pass') {
      task.recipientDirection = this.actors.get(task.toId).direction;
      sender.action = action;
      sender.direction = 'west';
      return;
    }
    const target = phase === 'carry' ? this.transferStop(task.toSeat) : this.layout.desks[sender.person.seat].chair;
    const avoid = phase === 'collect' ? null : this.layout.desks[task.toSeat].chair;
    this.move(sender, target, action, false, avoid);
    task.distance = this.distanceLeft(sender);
    if (!task.distance && !equals(sender.cell, target)) this.finishTransfer(sender);
  }

  resizeTransfer() {
    const task = this.transferTask;
    if (!task) return;
    const sender = this.actors.get(task.fromId);
    if (!sender) { this.finishTransfer(null); return; }
    if (task.phase === 'pass' || task.phase === 'return') {
      const stop = this.transferStop(task.toSeat);
      this.timedWalk(sender, stop, stop, 1, false);
      sender.direction = 'west';
    }
    if (task.phase === 'pass' || task.phase === 'collect') sender.action = 'transfer-' + task.phase;
    else this.setTransferPhase(sender, task.phase);
  }

  updateTransfer(dt, reduced, visible) {
    this.cancelUnavailableTransfer();
    if (!visible) return;
    if (!this.transferTask) {
      if (!this.transferQueue.length || this.meeting || this.deployTask || this.floorBusy()) return;
      this.transferQueue = this.transferQueue.filter(event =>
        event.at >= this.time - transferLifetime && this.currentTransfer(event) && !this.shownTransfers.has(event.id));
      const index = this.transferQueue.findIndex(event => event.at <= this.time &&
        this.canSendTransfer(this.actors.get(event.fromId)) && this.canReceiveTransfer(this.actors.get(event.toId)));
      if (index < 0) return;
      const [event] = this.transferQueue.splice(index, 1);
      this.shownTransfers.add(event.id);
      this.transferTask = { ...event, toSeat: this.actors.get(event.toId).person.seat };
      this.setTransferPhase(this.actors.get(event.fromId), 'collect');
    }
    const task = this.transferTask;
    if (!task) return;
    const sender = this.actors.get(task.fromId);
    if (sender.path.length) {
      if (reduced) this.timedWalk(sender, sender.target, sender.target, 1, false);
      else this.walk(sender, dt, 8.5);
      if (task.phase !== 'collect') task.progress = Math.max(0, Math.min(1, 1 - this.distanceLeft(sender) / task.distance));
      if (sender.path.length) return;
    }
    if (task.phase === 'collect' || task.phase === 'pass') {
      task.elapsed += dt;
      task.progress = Math.min(1, task.elapsed / (task.phase === 'collect' ? .4 : 1.05));
      if (task.progress < 1) return;
    }
    if (task.phase === 'return') this.finishTransfer(sender);
    else this.setTransferPhase(sender, { collect: 'carry', carry: 'pass', pass: 'return' }[task.phase]);
  }

  queueDeployments(events) {
    this.deploymentQueue = this.deploymentQueue.filter(event =>
      reviewedDeployment(this.people.get(event.employeeId), event));
    if (!Array.isArray(events)) return;
    const now = this.time || Date.now();
    const pending = new Set(this.deploymentQueue.map(event => event.id));
    for (const event of events) {
      if (!reviewedDeployment(this.people.get(event?.employeeId), event) ||
          event.at < now - deploymentWindow || event.at > now + 5000 ||
          this.shownDeployments.has(event.id) || pending.has(event.id)) continue;
      this.deploymentQueue.push({ id: event.id, employeeId: event.employeeId, turnId: event.turnId, at: event.at });
      pending.add(event.id);
    }
    this.deploymentQueue.sort((a, b) => a.at - b.at);
  }

  canDeploy(actor) {
    return actor && canTakeBreak(actor.person) && !actor.arrival && !actor.leaving &&
      !actor.delivery && !this.meetingSeat(actor) &&
      !this.layout.blocked.has(key(...actor.cell)) &&
      !this.hasDeskVisit(actor) && this.coffee?.id !== actor.id && !this.breakPair?.ids.includes(actor.id);
  }

  hasDeployment(id) {
    return this.deployTask?.employeeId === id || this.deploymentQueue.some(event => event.employeeId === id &&
      event.at <= this.time && event.at >= this.time - deploymentWindow);
  }

  cancelUnavailableDeployment() {
    if (!this.deployTask) return;
    const actor = this.actors.get(this.deployTask.employeeId);
    if (!reviewedDeployment(actor?.person, this.deployTask) || !this.canDeploy(actor)) this.finishDeployment(actor);
  }

  finishDeployment(actor) {
    this.deployTask = null;
    if (actor && !actor.leaving && !actor.arrival && !actor.person.handoff && deployAction(actor)) {
      this.move(actor, this.layout.desks[actor.person.seat].chair, 'desk');
    }
  }

  setDeploymentPhase(actor, phase) {
    const task = this.deployTask;
    const action = 'deploy-' + phase;
    task.phase = phase;
    task.progress = 0;
    task.elapsed = 0;
    if (phase === 'pickup' || phase === 'return' || phase === 'carry') {
      const chair = this.layout.desks[actor.person.seat].chair;
      this.move(actor, phase === 'carry' ? this.layout.rackStop : chair, action);
      task.distance = this.distanceLeft(actor);
    } else {
      actor.action = action;
      actor.direction = 'north';
    }
    actor.thought = '';
  }

  distanceLeft(actor) {
    if (!actor.path.length) return 0;
    const [x, y] = actor.path[0];
    return Math.hypot(x - actor.x, y - actor.y) + actor.path.length - 1;
  }

  resizeDeployment() {
    const task = this.deployTask;
    if (!task) return;
    const actor = this.actors.get(task.employeeId);
    if (!actor) { this.finishDeployment(null); return; }
    const chair = this.layout.desks[actor.person.seat].chair;
    const rack = this.layout.rackStop;
    if (task.phase === 'carry' || task.phase === 'return') {
      const [from, to] = task.phase === 'carry' ? [chair, rack] : [rack, chair];
      this.timedWalk(actor, from, to, task.progress);
      const { points } = actor.timeroute;
      task.distance = points.length - 1;
      actor.path = points.slice(Math.floor(task.progress * task.distance) + 1);
      actor.target = to;
    } else if (task.phase !== 'pickup') {
      this.timedWalk(actor, rack, rack, 1, false);
      actor.direction = 'north';
    }
    actor.action = 'deploy-' + task.phase;
  }

  updateDeployment(dt, reduced, visible) {
    this.cancelUnavailableDeployment();
    const party = this.celebration;
    if (party) {
      // The rack can celebrate while another desk is being briefed. Keep
      // Codex's praise out of that conversation, and drop it if too late.
      const waiting = party.praiseAt === null;
      const expired = waiting ? this.time - party.at > 5000 : this.time - party.praiseAt >= 2400;
      if (!visible || reduced || expired || this.meeting || this.checkIn ||
          !reviewedDeployment(this.people.get(party.employeeId), party.report)) this.celebration = null;
      else if (waiting && !this.floorBusy()) party.praiseAt = this.time;
      else if (!waiting && this.floorBusy()) this.celebration = null;
    }
    if (!visible) return;
    if (!this.deployTask) {
      if (!this.deploymentQueue.length) return;
      // Start only once printing, reviews and conversations have cleared.
      // An unrelated review later on need not interrupt the walk.
      if (this.meeting || this.transferTask || this.floorBusy()) return;
      this.deploymentQueue = this.deploymentQueue.filter(event =>
        event.at >= this.time - deploymentWindow && !this.shownDeployments.has(event.id));
      const index = this.deploymentQueue.findIndex(event => event.at <= this.time && this.canDeploy(this.actors.get(event.employeeId)));
      if (index < 0) return;
      const [event] = this.deploymentQueue.splice(index, 1);
      this.shownDeployments.add(event.id);
      this.deployTask = event;
      this.setDeploymentPhase(this.actors.get(event.employeeId), 'pickup');
    }
    const task = this.deployTask;
    const actor = this.actors.get(task.employeeId);
    if (actor.path.length) {
      if (reduced) this.timedWalk(actor, actor.target, actor.target, 1, false);
      else this.walk(actor, dt, 8.5);
      if (task.phase !== 'pickup') task.progress = Math.max(0, Math.min(1, 1 - this.distanceLeft(actor) / task.distance));
      if (actor.path.length) return;
    }
    if (task.phase === 'pickup') actor.direction = 'north';
    const duration = deploymentSeconds[task.phase];
    if (duration) {
      task.elapsed += dt;
      task.progress = Math.min(1, task.elapsed / duration);
      if (task.progress < 1) return;
    }
    const next = deploymentNext[task.phase];
    // This transition happens once per verified USB trip. Never celebrate a
    // test, grade, snapshot, canceled pickup or return from a hidden tab.
    if (next === 'success' && !reduced &&
        reviewedDeployment(actor.person, task) && equals(actor.cell, this.layout.rackStop)) {
      const { id, employeeId, turnId, at } = task;
      this.celebration = { employeeId, at: this.time, praiseAt: this.floorBusy() ? null : this.time,
        report: { id, employeeId, turnId, at } };
    }
    if (next) this.setDeploymentPhase(actor, next);
    else this.finishDeployment(actor);
  }

  floorBusy() {
    return this.reviewVisit || this.verdictPending || this.checkIn || this.scheduledCheckIn?.endsAt > this.time ||
      this.escort || this.visit || this.queue.length || [...this.actors.values()].some(actor =>
        actor.arrival || actor.person.handoff || actor.person.printed ||
        ['queued', 'queued_review', 'reviewing', 'approaching'].includes(actor.person.status));
  }

  kickoffGuest(id) {
    return this.meetingSeats.has(id) || this.pendingMeeting?.attendees.includes(id);
  }

  syncMeetings(snapshot) {
    // Recorded decisions can finish after a quick task ends. An automatic
    // kickoff only makes sense while the parent is still assigning work.
    const decks = snapshot.meetings ?? [];
    const obsolete = (event, elapsed) => event && (event.turnId
      ? event.turnId !== snapshot.turnId || !decks.some(deck => deck.id === event.id)
      : snapshot.turnActive === false || (snapshot.turnId && snapshot.turnId !== event.id) ||
        (decks.length && !elapsed));
    if (obsolete(this.meeting, this.meetingElapsed)) this.setMeeting(null);
    if (obsolete(this.pendingMeeting, this.resumeSlide)) this.pendingMeeting = null;
    // A real discussion supersedes an unpresented kickoff. Keep a deck
    // already on screen (or paused for a review) in place until it ends.
    if (decks.length) {
      if (!this.meeting && !this.pendingMeeting) {
        this.queueMeeting(decks.find(deck => !this.shownMeetings.has(deck.id)));
      }
    } else if (!obsolete(snapshot.meeting, 0)) this.queueMeeting(snapshot.meeting);
  }

  queueMeeting(event) {
    if (typeof event?.id !== 'string' || !event.id || !Array.isArray(event.attendees) ||
        !Array.isArray(event.lines) || !Number.isFinite(event.at) || event.at > this.time + 5000 ||
        event.at < this.time - transferLifetime) return;
    const active = this.meeting?.id === event.id;
    if (!active && this.pendingMeeting?.id !== event.id && this.shownMeetings.has(event.id)) return;
    const attendees = [...new Set(event.attendees)].filter(id => id !== 'codex' && this.people.has(id)).slice(0, 8);
    const lines = event.lines.filter(line => typeof line?.text === 'string' && line.text.trim() &&
      (line.actorId === 'codex' || attendees.includes(line.actorId)));
    if (attendees.length < 2 || !lines.length) return;
    const meeting = { ...event, attendees, lines };
    if (active) this.setMeeting(meeting);
    else {
      if (this.pendingMeeting?.id !== event.id) this.resumeSlide = 0;
      this.pendingMeeting = meeting;
    }
  }

  updateMeeting(visible) {
    if (!this.meeting && !this.pendingMeeting) return;
    if (this.meeting && this.meeting.at < this.time - transferLifetime) this.setMeeting(null);
    const busy = this.floorBusy() || this.transferTask || this.deployTask;
    // Keep our place if a new hire, printout or review needs the floor.
    if (this.meeting && (busy || this.meeting.attendees.some(id => !this.people.has(id)))) {
      if (!this.pendingMeeting && busy) {
        this.pendingMeeting = this.meeting;
        this.resumeSlide = this.meetingElapsed;
      }
      this.setMeeting(null);
    }
    const event = this.pendingMeeting;
    if (!event) return;
    if (event.at < this.time - transferLifetime || event.attendees.some(id => !this.people.has(id))) {
      this.pendingMeeting = null;
      return;
    }
    if (!visible || busy || this.meeting || this.time < event.at) return;
    this.pendingMeeting = null;
    this.shownMeetings.add(event.id);
    this.setMeeting(event);
    this.meetingElapsed = this.resumeSlide;
  }

  setMeeting(meeting = null) {
    if (meeting?.id !== this.meeting?.id) {
      this.meetingSeats.clear();
      this.meetingElapsed = 0;
      this.meetingLine = null;
    }
    this.meeting = meeting;
    const attendees = Array.isArray(meeting?.attendees) ? meeting.attendees : [];
    const invited = new Set([...new Set(attendees.filter(id => typeof id === 'string' && id !== 'codex'))].slice(0, 8));
    for (const id of this.meetingSeats.keys()) if (!invited.has(id)) this.meetingSeats.delete(id);
    const taken = new Set(this.meetingSeats.values());
    for (const id of invited) {
      if (this.meetingSeats.has(id)) continue;
      const slot = this.layout.meeting.seats.findIndex((_, index) => index > 0 && !taken.has(index));
      if (slot < 0) break;
      this.meetingSeats.set(id, slot);
      taken.add(slot);
    }
    if (this.breakPair?.ids.some(id => invited.has(id))) this.endBreak();
    if (this.coffee && invited.has(this.coffee.id)) this.endCoffee();
  }

  meetingSeat(actor) {
    if (!this.meeting || actor.leaving || actor.arrival || actor.person.handoff) return null;
    if (actor === this.lead) {
      if (this.reviewVisit || this.verdictPending || this.escort || priorityVisit(this.visit) ||
          this.queue.some(priorityVisit) || this.arrivalQueue.some(id => this.actors.get(id)?.arrival)) return null;
      return this.layout.meeting.seats[0];
    }
    if (this.reviewVisit?.seat === actor.person.seat ||
        ['handoff', 'queued_review', 'approaching', 'reviewing'].includes(actor.person.status) ||
        [this.visit, ...this.queue].some(visit => visit?.id === actor.id && priorityVisit(visit))) return null;
    return this.layout.meeting.seats[this.meetingSeats.get(actor.id)] ?? null;
  }

  sitForMeeting(actor, seat, dt, reduced) {
    if (!equals(actor.cell, seat.cell) || actor.path.length) {
      if (reduced) this.timedWalk(actor, seat.cell, seat.cell, 1, false);
      else {
        this.move(actor, seat.cell, 'meeting-walk', true);
        this.walk(actor, dt, 8.5);
      }
    }
    if (!actor.path.length && equals(actor.cell, seat.cell)) {
      actor.action = 'meeting-seated';
      actor.direction = seat.facing;
    }
    actor.thought = '';
  }

  updateMeetingLine(dt, visible) {
    this.meetingLine = null;
    if (!visible || !this.meeting || this.lead.action !== 'meeting-seated') return;
    const invited = [...this.meetingSeats.keys()].map(id => this.actors.get(id)).filter(Boolean);
    if (invited.some(actor => this.meetingSeat(actor) && actor.action !== 'meeting-seated')) return;
    const index = Math.floor(this.meetingElapsed / slideSeconds);
    const line = this.meeting.lines[index];
    if (!line) return this.setMeeting(null);
    this.meetingLine = { ...line, index };
    this.meetingElapsed += dt;
  }

  setCheckIn(schedule) {
    this.scheduledCheckIn = typeof schedule?.id === 'string' && typeof schedule.employeeId === 'string' &&
      [schedule.startsAt, schedule.talkAt, schedule.endsAt].every(Number.isFinite) &&
      schedule.startsAt < schedule.talkAt && schedule.talkAt < schedule.endsAt && Array.isArray(schedule.lines) ? schedule : null;
    if (this.checkIn && (this.checkIn.id !== this.scheduledCheckIn?.id || !this.canCheckIn(this.scheduledCheckIn))) this.endCheckIn();
  }

  canCheckIn(schedule) {
    const actor = this.actors.get(schedule?.employeeId);
    return actor && this.time < schedule.endsAt && canTakeBreak(actor.person) && !actor.arrival && !actor.leaving &&
      !actor.delivery && !this.lead.person.working && !this.meeting && !this.reviewVisit && !this.verdictPending &&
      !this.visit && !this.queue.length && !this.escort && !this.arrivalQueue.some(id => this.actors.get(id)?.arrival) &&
      !this.deployTask && this.transferTask?.fromId !== actor.id && this.transferTask?.toId !== actor.id;
  }

  moveViaOffice(actor, end, action, avoid = null) {
    actor.action = action;
    actor.target = end;
    actor.pause = 0;
    actor.timeroute = null;
    actor.path = chiefPath(this.layout, actor.cell, end, avoid);
    if (!near(actor.x, actor.y, actor.cell, .01)) actor.path.unshift(actor.cell);
  }

  endCheckIn() {
    const guest = this.actors.get(this.checkIn?.employeeId);
    if (guest && !guest.leaving && checkInAction(guest)) {
      this.moveViaOffice(guest, this.layout.desks[guest.person.seat].chair, 'desk');
      guest.idleFor = 0;
      guest.returningFromCheckIn = guest.path.length > 0;
      if (guest.person.handoff) guest.returningForPrint = true;
    }
    if (checkInAction(this.lead)) this.moveViaOffice(this.lead, this.layout.chief, 'desk');
    this.checkIn = this.checkInMotion = this.checkInLine = null;
  }

  updateCheckIn(visible) {
    this.checkInLine = null;
    const schedule = this.scheduledCheckIn;
    if (!this.canCheckIn(schedule)) {
      if (this.checkIn) this.endCheckIn();
      return;
    }
    if (!visible || this.time < schedule.startsAt) return;
    const guest = this.actors.get(schedule.employeeId);
    const lead = this.lead;
    if (!this.checkInMotion) {
      this.cancelThinking();
      if (this.breakPair?.ids.includes(guest.id)) this.endBreak();
      if (this.coffee?.id === guest.id) this.endCoffee();
      if (this.pizza?.party.some(({ id }) => id === guest.id)) this.endPizza({ exit: true });
      const points = (actor, end) => {
        const path = chiefPath(this.layout, actor.cell, end);
        return { points: [actor.cell, ...path], origin: [actor.x, actor.y] };
      };
      this.checkInMotion = { guest: points(guest, checkInChair(this.layout)), lead: points(lead, this.layout.chief) };
    }
    this.checkIn = schedule;
    const talking = this.time >= schedule.talkAt;
    const progress = talking ? 1 : this.reduced ? 0 : (this.time - schedule.startsAt) / (schedule.talkAt - schedule.startsAt);
    for (const [actor, route, facing] of [[guest, this.checkInMotion.guest, 'west'], [lead, this.checkInMotion.lead, 'east']]) {
      this.positionOnPath(actor, route.points, progress, !this.reduced && !talking, route.origin);
      actor.target = null;
      actor.thought = '';
      actor.action = talking ? 'checkin-seated' : 'checkin-walk';
      if (talking) actor.direction = facing;
    }
    if (!talking) return;
    const utterance = schedule.lines[Math.floor((this.time - schedule.talkAt) / checkInTurn)];
    if (typeof utterance?.text === 'string' && ['codex', 'employee', guest.id].includes(utterance.speaker)) {
      this.checkInLine = { id: utterance.speaker === 'codex' ? 'codex' : guest.id, line: utterance.text };
    }
  }

  packingSpot(actor) {
    const chair = this.layout.desks[actor.person.seat].chair;
    if (![...this.people.values()].some(person => person.seat === actor.person.seat)) return chair;
    const [x, y] = chair;
    const reserved = [...this.actors.values()].filter(other => other !== actor && other.departure && other.action !== 'exit')
      .map(other => other.departure.spot);
    const spots = [[x + 2, y], [x + 1, y], [x + 2, y + 1], [x - 1, y]];
    return spots.find(spot => !this.layout.blocked.has(key(...spot)) && !reserved.some(other => other && equals(other, spot))) ?? spots[0];
  }

  beginDeparture(actor, dismissed) {
    actor.leaving = true;
    actor.thought = '';
    actor.arrival = null;
    actor.delivery = null;
    actor.returningFromCheckIn = false;
    if (this.visit?.id === actor.id) this.visit = null;
    this.queue = this.queue.filter(visit => visit.id !== actor.id);
    if (!dismissed) {
      this.moveViaOffice(actor, this.layout.entry, 'exit');
      return;
    }
    this.seenDepartures.add(actor.id);
    actor.departure = { spot: null, elapsed: 0 };
    actor.packProgress = 0;
    this.moveToPack(actor);
  }

  moveToPack(actor) {
    const spot = actor.departure.spot = this.packingSpot(actor);
    const chair = this.layout.desks[actor.person.seat].chair;
    this.moveViaOffice(actor, spot, 'pack-walk', equals(spot, chair) ? null : chair);
  }

  walkOut(actor) {
    const [x, y] = this.layout.entry;
    this.moveViaOffice(actor, this.layout.entry, 'exit');
    actor.carryingBox = true;
    actor.path.push([x, y + 1], [x, y + 2]);
  }

  resizeDeparture(actor) {
    const phase = actor.action;
    const spot = actor.departure.spot = this.packingSpot(actor);
    const start = phase === 'pack-walk' ? [this.layout.entry[0] - 1, this.layout.entry[1] - 1] : spot;
    Object.assign(actor, { x: start[0], y: start[1], cell: start, path: [], timeroute: null });
    if (phase === 'exit') this.walkOut(actor);
    else if (phase === 'pack-walk') this.moveToPack(actor);
  }

  tickDeparture(actor, dt, visible) {
    if (!visible) return;
    const { departure } = actor;
    if (!departure) {
      if (!this.reduced) this.walk(actor, dt);
      if (this.reduced || (!actor.path.length && equals(actor.cell, this.layout.entry))) this.actors.delete(actor.id);
      return;
    }
    if (actor.action === 'exit') {
      if (!this.reduced) this.walk(actor, dt, 5.2);
      if (this.reduced || !actor.path.length) this.actors.delete(actor.id);
      return;
    }
    const chair = this.layout.desks[actor.person.seat].chair;
    if (equals(departure.spot, chair) && [...this.people.values()].some(person => person.seat === actor.person.seat)) this.moveToPack(actor);
    if (this.reduced) this.timedWalk(actor, departure.spot, departure.spot, 1, false);
    else this.walk(actor, dt, 5.7);
    if (actor.path.length || !equals(actor.cell, departure.spot)) return;
    actor.action = 'packing';
    actor.direction = 'north';
    departure.elapsed += dt;
    actor.packProgress = Math.min(1, departure.elapsed / packingSeconds);
    if (actor.packProgress === 1) this.walkOut(actor);
  }

  newArrival(person, key) {
    const [x, y] = this.layout.entry;
    const actor = spawnLayoutActor(person.id, [x, y + 1], person);
    actor.arrival = key;
    actor.action = 'arrival-queued';
    return actor;
  }

  acknowledgeArrival(actor) {
    if (!actor.arrivalStarted) this.arrivals.add?.(actor.arrival);
    actor.arrivalStarted = true;
  }

  clearArrival(actor) {
    this.acknowledgeArrival(actor);
    actor.arrival = null;
    // Reduced motion skips escortArrival(), which normally consumes this entry.
    this.arrivalQueue = this.arrivalQueue.filter(id => id !== actor.id);
    if (this.escort?.id === actor.id) this.escort = null;
  }

  escortArrival(dt, visible) {
    if (!this.escort && visible) {
      let actor;
      do { actor = this.actors.get(this.arrivalQueue.shift()); }
      while (this.arrivalQueue.length && !actor?.arrival);
      if (!actor?.arrival) return false;
      const chair = this.layout.desks[actor.person.seat].chair;
      if (this.arrivals.has?.(actor.arrival)) {
        actor.arrival = null;
        this.move(actor, chair, 'desk');
        return false;
      }
      this.acknowledgeArrival(actor);
      this.escort = { id: actor.id, stage: 'meet', trail: [] };
      this.move(actor, this.layout.entry, 'arrival-enter');
      this.move(this.lead, entryMeeting(this.layout.entry), 'arrival-meet');
    }
    const escort = this.escort;
    if (!escort) return false;
    const actor = this.actors.get(escort.id);
    if (!actor?.arrival) { this.escort = null; return false; }
    if (!visible) return true;
    const desk = this.layout.desks[actor.person.seat];
    if (escort.stage === 'rejoin') {
      this.move(this.lead, actor.cell, 'arrival-meet');
      escort.stage = 'meet';
    }
    if (escort.stage === 'meet') {
      this.walk(this.lead, dt, escortSpeed);
      this.walk(actor, dt, escortSpeed);
      if (this.lead.path.length || actor.path.length) return true;
      escort.stage = 'follow';
      escort.welcomeUntil ??= this.clock + 1.85;
      this.move(this.lead, desk.visit, 'arrival-guide');
    }
    const leaderCell = this.lead.cell;
    this.walk(this.lead, dt, escortSpeed);
    if (!equals(leaderCell, this.lead.cell)) escort.trail.push(leaderCell);
    if (!actor.path.length) {
      if (escort.trail.length) this.move(actor, escort.trail.shift(), 'arrival-follow');
      else if (!this.lead.path.length) this.move(actor, desk.chair, 'desk');
    }
    this.walk(actor, dt, escortSpeed);
    if (!this.lead.path.length && !escort.trail.length && !actor.path.length && equals(actor.cell, desk.chair)) {
      this.clearArrival(actor);
      actor.direction = ['working', 'revising'].includes(actor.person.status) ? 'north' : 'south';
    }
    return true;
  }

  queuePay(id, from, to, key) {
    const actor = this.actors.get(id);
    if (!actor || from === to) return;
    const replies = voices[personality(actor.person)][to > from ? 'raise' : 'cut'];
    const pay = { from, to, elapsed: 0, reply: replies[avatarSeed(key) % replies.length] };
    this.queue = this.queue.filter(item => item.id !== id || item.action !== 'Briefing');
    this.queue.push({ id, action: 'Pay', pay });
    if (!actor.arrival && !actor.person.handoff) this.move(actor, this.layout.desks[actor.person.seat].chair, 'desk');
  }

  enqueue(id, action) {
    if (action === 'Briefing' && (this.payFor(id) || this.kickoffGuest(id))) return;
    if (this.visit?.id === id && this.visit.action === action) return;
    const samePerson = this.queue.find(item => item.id === id && !item.pay);
    if (samePerson) {
      if (['Review', 'Feedback'].includes(action)) samePerson.action = action;
    } else {
      this.queue.push({ id, action });
    }
  }

  move(actor, destination, action, reservedSeat = false, avoid = null) {
    if (actor.target && equals(actor.target, destination) && actor.action === action) return;
    actor.chatWith = null;
    actor.target = destination;
    actor.action = action;
    actor.pause = 0;
    const layout = avoid ? { ...this.layout, blocked: new Set(this.layout.blocked).add(key(...avoid)) } : this.layout;
    actor.path = walkPath(layout, actor.cell, destination, reservedSeat);
    if (!near(actor.x, actor.y, actor.cell, .01)) actor.path.unshift(actor.cell);
  }

  walk(actor, dt, overrideSpeed) {
    if (!actor.path.length) return;
    const codex = actor === this.lead;
    const active = codex ? actor.person.working || this.visit : deskStates.has(actor.person.status);
    const level = codex ? codexPace : actor.person.pace;
    const sprint = !active && overrideSpeed == null && this.hasCoffeeBoost(actor);
    const pace = active ? baseWorkPace * workSpeed(level) : sprint ? coffeeSpeed : 1;
    // Keep the sprint smooth across tile boundaries without changing other walk timings.
    walkCells(actor, dt * (overrideSpeed ?? (codex ? 7.1 : 5.7) * pace), sprint);
  }

  idleChatAvailable(colleague) {
    return this.availableForIdleScene(colleague) && !this.meetingSeat(colleague) &&
      atOwnDesk(colleague, this.layout);
  }

  hasChatVisitor(actor) {
    return [...this.actors.values()].some(other => other.action === 'chat' && other.chatWith === actor.id);
  }

  // Use the same personality route when setting off and when finishing a stop.
  // A desk entry is a real rest, not a waypoint on every trip.
  nextIdleStop(actor) {
    if (!this.availableForIdleScene(actor) || this.meetingSeat(actor)) return false;
    const route = idleRoutes[personality(actor.person)];
    const others = [...this.actors.values()].filter(item => item !== actor && !item.leaving);
    const boost = this.hasCoffeeBoost(actor);
    for (let i = 0; i < route.length; i++) {
      const action = boost && !i && actor.action === 'desk' ? 'chat' : route[actor.wander++ % route.length];
      if (action === 'desk') return false;
      if (action === actor.action) continue;
      let destination, colleague;
      if (action === 'chat') {
        colleague = others.find(item => this.idleChatAvailable(item) && !this.hasChatVisitor(item));
        if (!colleague) continue;
        destination = this.layout.desks[colleague.person.seat].visit;
      } else {
        if (others.some(item => item.action === action)) continue;
        destination = action === 'water' ? this.layout.waterStop : this.layout.fridgeStop;
      }
      const avoid = actor.action === 'desk' ? null : this.layout.desks[actor.person.seat].chair;
      this.move(actor, destination, action, false, avoid);
      if (!actor.path.length && !equals(actor.cell, destination)) {
        this.move(actor, this.layout.desks[actor.person.seat].chair, 'desk');
        return false;
      }
      if (colleague) actor.chatWith = colleague.id;
      return true;
    }
    return false;
  }

  finishIdleActivity(actor) {
    // At most two more stops per outing, even if a station stays busy.
    if ((actor.idleChain ?? 0) < 2 && this.nextIdleStop(actor)) {
      actor.idleChain = (actor.idleChain ?? 0) + 1;
    } else {
      this.move(actor, this.layout.desks[actor.person.seat].chair, 'desk');
    }
  }

  idle(actor, dt) {
    if (actor.action === 'chat' && actor.chatWith && !this.idleChatAvailable(this.actors.get(actor.chatWith))) {
      this.finishIdleActivity(actor);
      return;
    }
    if (actor.path.length) return;
    if (actor.action === 'desk') actor.idleChain = 0;
    if (this.payFor(actor.id)) {
      actor.idleFor = 0;
      actor.direction = 'south';
      return;
    }
    if (deskStates.has(actor.person.status)) {
      actor.direction = ['working', 'revising'].includes(actor.person.status) ? 'north' : 'south';
      actor.idleFor = 0;
      return;
    }
    if (actor.action === 'desk') {
      actor.direction = 'south';
      actor.idleFor += dt;
      const boost = this.hasCoffeeBoost(actor);
      const delay = boost ? 1.25 : 5 + (actor.person.avatar ?? avatarSeed(actor.id)) % 9;
      if (actor.idleFor < delay || this.hasChatVisitor(actor)) return;
      actor.idleFor = 0;
      this.nextIdleStop(actor);
    } else {
      actor.pause += dt;
      if (actor.pause > (actor.action === 'chat' ? (this.hasCoffeeBoost(actor) ? 1.1 : 3.2) : 2.4)) {
        if (['water', 'fridge', 'chat'].includes(actor.action)) this.finishIdleActivity(actor);
        else this.move(actor, this.layout.desks[actor.person.seat].chair, 'desk');
      } else if (actor.action === 'fridge' || actor.action === 'water') actor.direction = 'north';
    }
  }

  hasCoffeeBoost(actor) {
    return this.coffee?.phase === 'boost' && this.coffee.id === actor.id && this.clock < this.coffee.until;
  }

  endCoffee() {
    const visit = this.coffee;
    if (!visit) return;
    const actor = this.actors.get(visit.id);
    if (actor) {
      if (visit.phase !== 'walk') actor.lastCoffee = this.clock;
      actor.thought = '';
      if (visit.phase !== 'boost' && !actor.leaving && this.people.has(actor.id)) {
        this.move(actor, this.layout.desks[actor.person.seat].chair, 'desk');
      }
    }
    this.coffee = null;
    this.coffeeAfter = Math.max(this.coffeeAfter, this.clock + 9);
  }

  updateCoffee(visible) {
    if (!visible || this.reduced) {
      this.endCoffee();
      return;
    }
    const visit = this.coffee;
    if (!visit) {
      if (this.clock < this.coffeeAfter || this.breakPair?.caffeinated) return;
      const eligible = [...this.actors.values()].filter(item => item.action !== 'pizza' && canTakeBreak(item.person) &&
        !item.arrival && !item.delivery && !item.leaving && !this.hasDeskVisit(item) && !this.meetingSeats.has(item.id) &&
        !this.hasDeployment(item.id) && !this.hasTransfer(item.id));
      if (this.clock < 7 && eligible.length !== 2) {
        this.coffeeAfter = 7;
        return;
      }
      const outsideLounge = actor => !this.breakPair?.ids.includes(actor.id);
      // Small groups keep the opening coffee and lounge seat order. Fans break ties once there is room to choose.
      const favorFans = this.clock >= 7 && (!this.breakPair || eligible.filter(outsideLounge).length > 2);
      const preference = actor => Number(favorFans && personality(actor.person) === 'coffee');
      eligible.sort((a, b) => (a.lastCoffee ?? -1) - (b.lastCoffee ?? -1) || preference(b) - preference(a) || a.person.seat - b.person.seat);
      const actor = eligible.find(outsideLounge);
      if (!actor || (actor.lastCoffee ?? -1) > (eligible[0].lastCoffee ?? -1)) return;
      this.coffee = { id: actor.id, phase: 'walk' };
      actor.thought = '';
      this.move(actor, this.layout.espressoStop, 'coffee-walking');
      return;
    }
    const actor = this.actors.get(visit.id);
    if (!actor || !canTakeBreak(actor.person) || actor.leaving || actor.arrival || actor.delivery ||
        this.hasDeskVisit(actor)) {
      this.endCoffee();
      return;
    }
    if (visit.phase === 'walk') {
      if (actor.path.length) return;
      if (!equals(actor.cell, this.layout.espressoStop)) { this.endCoffee(); return; }
      actor.direction = 'north';
      actor.action = 'coffee-brewing';
      this.coffee = { id: actor.id, phase: 'brew', started: this.clock, until: this.clock + 1.55 };
    } else if (this.clock >= visit.until) {
      if (visit.phase === 'brew') {
        actor.direction = 'south';
        actor.action = 'coffee-sipping';
        this.coffee = { id: actor.id, phase: 'sip', started: this.clock, until: this.clock + 1.45 };
      } else if (visit.phase === 'sip') {
        const index = this.coffeeNumber++;
        const quips = voices[personality(actor.person)].coffee;
        // Rotate per person so an even-sized coffee queue still hears both lines.
        const line = quips[actor.nextQuip ?? 0];
        actor.nextQuip = ((actor.nextQuip ?? 0) + 1) % quips.length;
        this.coffee = { id: actor.id, phase: 'boost', until: this.clock + 20,
          sayUntil: this.clock + 2.45, line, index };
        const colleague = [...this.actors.values()].find(item => item !== actor &&
          this.idleChatAvailable(item) && !this.hasChatVisitor(item));
        if (colleague) {
          this.move(actor, this.layout.desks[colleague.person.seat].visit, 'chat');
          actor.chatWith = colleague.id;
        } else if (![...this.actors.values()].some(item => item.action === 'water')) {
          this.move(actor, this.layout.waterStop, 'water');
        } else this.finishIdleActivity(actor);
        this.breakAfter = Math.max(this.clock + 2.35, Math.min(this.breakAfter, this.clock + 3.8));
      } else this.endCoffee();
    }
  }

  catColleague(id) {
    const actor = this.actors.get(id);
    const hasCoffeeScene = this.coffee && this.coffee.id === id && (this.coffee.phase !== 'boost' || this.coffeeSpeech);
    return this.availableForIdleScene(actor) && !this.meetingSeats.has(id) && !hasCoffeeScene ? actor : null;
  }

  catEmployee(id, kind) {
    const actor = this.catColleague(id);
    if (!actor || actor.path.length) return null;
    const atStation = kind === 'pet' ? atOwnDesk(actor, this.layout) :
      actor.action === 'water' && equals(actor.cell, this.layout.waterStop);
    return atStation ? actor : null;
  }

  sendCat(kind, target, occupied, id = null) {
    const path = catPath(this.layout, this.cat, target, occupied);
    if (!path) return false;
    this.cat.path = path;
    this.pet.trip = { kind, target, id, age: null, wait: 0 };
    return true;
  }

  planCatTrip(occupied) {
    const { cat, pet, layout } = this;
    const places = catFloor(layout);
    const kind = catCycle[pet.cycle++ % catCycle.length];
    if (kind === 'watch') {
      const [x, y, , height] = aquarium(layout);
      if (this.sendCat('watch', [x + 1, y + height], occupied)) return;
    } else if (kind === 'nap') {
      if (this.sendCat('nap', places.nap, occupied)) return;
    } else if (kind === 'pet') {
      for (let offset = 0; offset < layout.desks.length; offset++) {
        const seat = (pet.desk + offset) % layout.desks.length;
        const colleague = [...this.actors.values()].find(actor => actor.person.seat === seat &&
          actor.action === 'desk' && this.catColleague(actor.id));
        if (!colleague) continue;
        if (this.sendCat('pet', catDeskSpot(layout.desks[seat]), occupied, colleague.id)) {
          pet.desk = (seat + 1) % layout.desks.length;
          return;
        }
      }
    }
    const point = places.roam[pet.roam++ % places.roam.length];
    if (!equals(cat.cell, point) && this.sendCat('roam', point, occupied)) return;
    pet.after = pet.clock + 1;
  }

  updateCat(dt, visible) {
    const { cat, pet } = this;
    pet.visible = visible;
    if (!visible) return;
    if (this.reduced) {
      if (cat.pose !== 'sleep') cat.pose = 'sit';
      return;
    }
    pet.clock += dt;
    const water = [...this.actors.values()].find(actor => actor.action === 'water' && this.catEmployee(actor.id, 'feed'));
    if (water?.id !== pet.lastWater) {
      pet.feed = null;
      if (water && !(pet.trip?.kind === 'pet' && pet.trip.age !== null)) {
        pet.lastWater = water.id;
        pet.feed = { id: water.id, age: 0 };
      } else pet.lastWater = null;
    }
    if (pet.feed) pet.feed.age += dt;

    const occupied = new Set([this.lead, ...this.actors.values()].filter(actor => !actor.path.length).map(actor => key(...actor.cell)));
    const trip = pet.trip;
    const guest = trip?.kind === 'pet' ? this.catColleague(trip.id) : null;
    const petGuestMoved = trip?.kind === 'pet' && (!guest ||
      !equals(trip.target, catDeskSpot(this.layout.desks[guest.person.seat])) ||
      (trip.age !== null && !this.catEmployee(trip.id, 'pet')));
    const blockedNext = cat.path.length > 0 && occupied.has(key(...cat.path[0]));
    if (petGuestMoved || (blockedNext && !this.sendCat(trip.kind, trip.target, occupied, trip.id))) {
      cat.path = [];
      pet.trip = null;
      pet.after = pet.clock + .5;
    }
    if (!cat.path.length && occupied.has(key(...cat.cell))) {
      pet.trip = null;
      const [x, y] = cat.cell;
      for (const point of [[x - 1, y], [x, y + 1], [x + 1, y], [x, y - 1]]) {
        if (this.sendCat('roam', point, occupied)) break;
      }
    }
    if (!pet.trip && pet.clock >= pet.after) this.planCatTrip(occupied);
    if (cat.path.length) {
      walkCells(cat, dt * 4.1, true);
      if (cat.path.length) {
        cat.pose = 'walk';
        return;
      }
    }

    const current = pet.trip;
    cat.pose = 'sit';
    if (!current) return;
    if (current.kind === 'pet' && !this.catEmployee(current.id, 'pet')) {
      current.wait += dt;
      if (current.wait < 2.8) return;
      pet.trip = null;
      pet.after = pet.clock + .5;
      return;
    }
    if (['watch', 'pet'].includes(current.kind) && pet.feed) return;
    current.age = (current.age ?? 0) + dt;
    if (current.age >= catDurations[current.kind]) {
      pet.trip = null;
      pet.after = pet.clock + 1.15;
      return;
    }
    if (current.kind === 'watch') {
      cat.pose = 'paw';
      cat.direction = 'north';
    } else if (current.kind === 'pet') {
      cat.pose = 'purr';
      cat.direction = 'west';
    } else if (current.kind === 'nap') cat.pose = 'sleep';
  }

  pizza = null;
  pizzaAfter = 75;

  availableForIdleScene(actor) {
    if (!actor || !canTakeBreak(actor.person) || actor.arrival || actor.leaving || actor.delivery) return false;
    const { id } = actor;
    return !this.hasDeskVisit(actor) && !this.hasDeployment(id) && !this.hasTransfer(id) && !this.kickoffGuest(id) &&
      this.transferTask?.toId !== id && !this.transferQueue.some(t => t.toId === id && t.at <= this.time);
  }

  startPizza() {
    // Only borrow colleagues on ordinary idle routines. Other scenes own their actors.
    const idle = [...this.actors.values()].filter(a => this.availableForIdleScene(a));
    const guests = idle.filter(a => ['desk', 'water', 'fridge', 'chat'].includes(a.action) &&
      a.id !== this.coffee?.id && !this.breakPair?.ids.includes(a.id))
      .sort((a, b) => (a.lastPizza ?? -1) - (b.lastPizza ?? -1) || a.person.seat - b.person.seat)
      .slice(0, 4).sort((a, b) => a.x - b.x);
    // Let the two-person floor finish its current break without delaying its next one.
    if (!guests.length || (guests.length < 2 && idle.length > 1)) return;
    const { entry, compact } = this.layout;
    const [x, y] = compact ? [10, 30] : [16, 21];
    const [door, bottom] = entry;
    const courier = spawnLayoutActor('courier', [door, bottom + 2], { avatar: 0 });
    courier.direction = 'north';
    courier.path = [[door, bottom + 1], entry, ...walkPath(this.layout, entry, [x, y])];
    // Approach from the nearer side to avoid walking through the box.
    const party = Array.from({ length: guests.length }, (_, index) => {
      const side = index % 2 ? 1 : -1;
      const actor = side < 0 ? guests.shift() : guests.pop();
      const spot = index < 2 ? [x + 2 * side, y] : [x + side, y + 2];
      actor.thought = '';
      this.move(actor, spot, 'pizza');
      return { id: actor.id, spot, side };
    });
    this.pizza = { courier, party, started: this.clock, opened: null, taken: 0, exiting: false };
  }

  endPizza({ exit = false, completed = false } = {}) {
    const scene = this.pizza;
    if (!scene) return;
    for (const { id } of scene.party) {
      const actor = this.actors.get(id);
      if (!actor || actor.action !== 'pizza' || actor.leaving || actor.arrival) continue;
      actor.idleFor = 0;
      if (scene.taken) actor.lastPizza = this.clock;
      if (actor.person.handoff) actor.returningForPrint = true;
      if (completed) this.finishIdleActivity(actor);
      else this.move(actor, this.layout.desks[actor.person.seat].chair, 'desk');
    }
    const { courier } = scene;
    const [x, y] = this.layout.entry;
    if (exit && courier.y <= y) {
      scene.party = [];
      scene.exiting = true;
      this.move(courier, this.layout.entry, 'exit');
      courier.path.push([x, y + 1], [x, y + 2]);
    } else {
      this.pizza = null;
      this.pizzaAfter = this.clock + 180 + Math.floor(this.clock) % 70;
    }
  }

  updatePizza(dt, visible) {
    if (!this.pizza && this.clock < this.pizzaAfter) return;
    if (!visible || this.reduced || this.escort || [...this.actors.values()].some(a => a.arrival || a.leaving)) {
      this.endPizza();
      return;
    }
    const scene = this.pizza;
    const busy = this.meeting || this.reviewVisit || this.visit || this.queue.length;
    if (!scene) {
      if (!busy) this.startPizza();
      return;
    }
    const { courier, party } = scene;
    const interrupted = party.some(({ id }) => {
      const actor = this.actors.get(id);
      return actor?.action !== 'pizza' || !this.availableForIdleScene(actor);
    });
    if (!scene.exiting && (busy || interrupted || this.clock - scene.started > 22)) {
      this.endPizza({ exit: true });
      return;
    }
    if (this.clock - scene.started < .2) return; // Give the door time to swing open.
    this.walk(courier, dt, 4.8);
    if (scene.exiting) {
      if (!courier.path.length) this.endPizza();
      return;
    }
    if (!courier.path.length) courier.direction = 'south';
    let ready = !courier.path.length;
    for (const { id, spot, side } of party) {
      const actor = this.actors.get(id);
      if (actor.path.length || !equals(actor.cell, spot)) ready = false;
      else actor.direction = side < 0 ? 'east' : 'west';
    }
    if (!ready) return;
    scene.opened ??= this.clock;
    const elapsed = this.clock - scene.opened;
    scene.taken = Math.min(party.length, Math.max(0, Math.floor((elapsed - .55) / .95)));
    if (elapsed > 3.8 + party.length * .95) this.endPizza({ exit: true, completed: true });
  }

  startBreak() {
    const guests = [...this.actors.values()].filter(actor =>
      actor.action !== 'pizza' && canTakeBreak(actor.person) && !actor.arrival && !actor.leaving && !actor.delivery && !this.hasDeskVisit(actor) &&
      !this.kickoffGuest(actor.id) && !this.hasDeployment(actor.id) && !this.hasTransfer(actor.id) &&
      this.transferTask?.toId !== actor.id && !this.transferQueue.some(t => t.toId === actor.id && t.at <= this.time) &&
      (this.coffee?.id !== actor.id || this.hasCoffeeBoost(actor)))
      .sort((a, b) => Number(this.hasCoffeeBoost(b)) - Number(this.hasCoffeeBoost(a)) ||
        (a.lastBreak ?? -1) - (b.lastBreak ?? -1) || a.person.seat - b.person.seat)
      .slice(0, 2);
    if (guests.length < 2) {
      this.breakAfter = this.clock + .6;
      return;
    }
    const { seats } = this.layout.nook;
    if (guests.some((actor, index) => !equals(actor.cell, seats[index].cell) &&
      !walkPath(this.layout, actor.cell, seats[index].cell, true).length)) {
      this.breakAfter = this.clock + 4;
      return;
    }
    const caffeinated = this.hasCoffeeBoost(guests[0]);
    const lines = breakDialogue(guests, caffeinated ? this.coffee.index : this.breakNumber++, caffeinated);
    this.breakPair = { ids: guests.map(actor => actor.id), launchedAt: this.clock, lines, caffeinated, settledAt: null };
    guests.forEach((actor, index) => {
      actor.thought = '';
      this.move(actor, seats[index].cell, 'break-walking', true);
    });
  }

  endBreak(completed = false) {
    const boostWaiting = this.coffee?.phase === 'boost' && !this.breakPair.ids.includes(this.coffee.id);
    for (const id of this.breakPair.ids) {
      const actor = this.actors.get(id);
      if (!actor || actor.leaving) continue;
      actor.lastBreak = this.clock;
      actor.idleFor = 0;
      if (!this.people.has(id)) continue;
      if (completed) this.finishIdleActivity(actor);
      else this.move(actor, this.layout.desks[actor.person.seat].chair, 'desk');
    }
    if (this.breakPair.caffeinated) this.coffeeAfter = Math.max(this.coffeeAfter, this.clock + 15);
    this.breakPair = null;
    this.breakSpeech = null;
    this.breakAfter = this.clock + (boostWaiting ? 1.6 : 12);
  }

  hasDeskVisit(actor) {
    return this.checkIn?.employeeId === actor.id || actor.returningFromCheckIn || this.reviewVisit?.seat === actor.person.seat ||
      this.visit?.id === actor.id || this.queue.some(visit => visit.id === actor.id);
  }

  updateBreak(visible) {
    if (!visible || this.reduced) {
      if (this.breakPair) this.endBreak();
      return;
    }
    const pair = this.breakPair;
    if (!pair) {
      if (this.clock >= this.breakAfter) this.startBreak();
      return;
    }
    const guests = pair.ids.map(id => this.actors.get(id));
    if (guests.some(actor => !actor || actor.leaving || !canTakeBreak(actor.person) || this.hasDeskVisit(actor)) ||
        (pair.settledAt === null && this.clock - pair.launchedAt > 18)) {
      this.endBreak();
      return;
    }
    const seated = guests.map((actor, index) => {
      const seat = this.layout.nook.seats[index];
      if (actor.path.length || !equals(actor.cell, seat.cell)) return false;
      actor.action = 'break-seated';
      actor.direction = seat.facing;
      return true;
    });
    if (seated.includes(true) && !pair.tv) {
      pair.tv = { channel: loungeChannels[this.loungeChannel++ % loungeChannels.length], onAt: this.clock };
    }
    if (!seated.every(Boolean)) return;
    pair.settledAt ??= this.clock;
    const elapsed = this.clock - pair.settledAt;
    const turn = Math.floor(elapsed / breakTurn);
    if (turn >= pair.lines.length) this.endBreak(true);
    else this.breakSpeech = elapsed % breakTurn < 2.3 ? { id: pair.ids[turn % 2], line: pair.lines[turn] } : null;
  }

  timedWalk(actor, start, end, progress, walking = true) {
    const routeKey = key(...start) + '/' + key(...end);
    if (actor.timeroute?.key !== routeKey) {
      actor.timeroute = { key: routeKey, points: [start, ...walkPath(this.layout, start, end)] };
    }
    this.positionOnPath(actor, actor.timeroute.points, progress, walking);
  }

  positionOnPath(actor, points, progress, walking, origin = points[0]) {
    const distance = Math.min(1, Math.max(0, progress)) * (points.length - 1);
    const index = Math.floor(distance);
    const cell = points[index];
    const next = points[index + 1] ?? cell;
    const fraction = distance - index;
    actor.cell = cell;
    const [x, y] = index === 0 && next !== cell ? origin : cell;
    actor.x = x + (next[0] - x) * fraction;
    actor.y = y + (next[1] - y) * fraction;
    actor.path = walking && next !== cell ? [next] : [];
    actor.walked = distance;
    if (next !== cell) {
      actor.direction = next[0] > cell[0] ? 'east' : next[0] < cell[0] ? 'west' : next[1] > cell[1] ? 'south' : 'north';
    }
  }

  delivery(actor, handoff, reduced) {
    const chair = this.layout.desks[actor.person.seat].chair;
    const stop = this.layout.printerStop;
    const { leaveAt, printAt, carryAt, deskAt, kind, ink } = handoff;
    const time = this.time;
    actor.target = null;
    if (time < leaveAt || time >= deskAt) {
      actor.delivery = time < leaveAt ? 'queued' : 'placed';
      actor.action = 'desk';
      this.timedWalk(actor, chair, chair, 1, false);
      actor.direction = 'south';
    } else if (time < printAt) {
      actor.action = actor.delivery = 'to-printer';
      this.timedWalk(actor, actor.printOrigin ?? chair, stop, reduced ? 0 : (time - leaveAt) / (printAt - leaveAt), !reduced);
    } else if (time < carryAt) {
      actor.action = actor.delivery = 'printing';
      actor.printOrigin = null;
      this.timedWalk(actor, stop, stop, 1, false);
      actor.direction = 'north';
      this.printing = { kind, ink, progress: (time - printAt) / (carryAt - printAt) };
    } else {
      actor.action = actor.delivery = 'carrying';
      this.timedWalk(actor, stop, chair, reduced ? 0 : (time - carryAt) / (deskAt - carryAt), !reduced);
    }
    // Ease the last step under the tray while keeping the route on whole tiles.
    const approach = 1 - Math.hypot(actor.x - stop[0], actor.y - stop[1]);
    if (approach > 0) {
      const tray = printerFrame(this.layout).x + 10;
      actor.x += approach * (tray / tile - .5 - stop[0]);
    }
    actor.thought = '';
  }

  tick(dt, now = this.time + dt * 1000, reduced = false, visible = true) {
    this.reduced = reduced;
    this.clock += dt;
    this.time = Math.max(now, this.time);
    this.printing = null;
    this.updateMeeting(visible);
    this.updateCheckIn(visible);
    this.updatePizza(dt, visible);
    this.updateDeployment(dt, reduced, visible);
    this.updateTransfer(dt, reduced, visible);
    for (const [id, actor] of this.actors) {
      if (actor.leaving) {
        this.tickDeparture(actor, dt, visible);
        continue;
      }
      if (this.checkIn?.employeeId === id) continue;
      if (actor.arrival) {
        if (reduced && visible) this.clearArrival(actor);
        else if (actor.person.handoff && this.time >= actor.person.handoff.leaveAt && (visible || actor.arrivalStarted)) {
          actor.printOrigin = actor.cell;
          this.clearArrival(actor);
        } else continue;
      }
      if (actor.person.handoff) {
        actor.returningFromTransfer = false;
        const { leaveAt, printAt } = actor.person.handoff;
        if (meetingAction(actor) || deployAction(actor) || transferAction(actor)) {
          actor.returningForPrint = true;
          this.move(actor, this.layout.desks[actor.person.seat].chair, 'desk');
        }
        if (actor.returningForPrint) {
          if (!reduced && this.time < leaveAt && actor.path.length) {
            this.walk(actor, dt);
            continue;
          }
          if (this.time >= leaveAt && this.time < printAt) actor.printOrigin = actor.cell;
          actor.returningForPrint = false;
        }
        this.delivery(actor, actor.person.handoff, reduced);
        continue;
      }
      actor.returningForPrint = false;
      if (this.deployTask?.employeeId === id || this.transferTask?.fromId === id) continue;
      const meetingSeat = this.meetingSeat(actor);
      if (meetingSeat) {
        if (visible) this.sitForMeeting(actor, meetingSeat, dt, reduced);
        continue;
      }
      if (meetingAction(actor)) this.move(actor, this.layout.desks[actor.person.seat].chair, 'desk');
      if (reduced) {
        const chair = this.layout.desks[actor.person.seat].chair;
        this.timedWalk(actor, chair, chair, 1, false);
        actor.action = 'desk';
        actor.returningFromCheckIn = false;
        actor.direction = ['working', 'revising'].includes(actor.person.status) ? 'north' : 'south';
      } else {
        this.walk(actor, dt);
        if (actor.returningFromTransfer && !actor.path.length) actor.returningFromTransfer = false;
        if (actor.returningFromCheckIn && !actor.path.length) actor.returningFromCheckIn = false;
        if (actor.action === 'pizza' || actor.action === 'break-seated' || actor.action === 'break-walking' ||
          (actor.id === this.coffee?.id && this.coffee.phase !== 'boost')) continue;
        else this.idle(actor, dt);
      }
      actor.thought = ambientThought(actor, this.clock);
    }
    if (this.transferTask?.phase === 'pass') {
      const recipient = this.actors.get(this.transferTask.toId);
      recipient.receiving = true;
      recipient.direction = 'east';
      recipient.thought = '';
    }
    this.updateCoffee(visible);
    this.updateBreak(visible);
    const review = this.reviewVisit;
    const headSeat = this.meetingSeat(this.lead);
    if (this.thinkingLap && (!this.thinkingAllowed(visible) ||
        (this.thinkingLap.action === 'thinking' && !this.planning))) this.cancelThinking();
    if (review && this.layout.desks[review.seat]) {
      this.visit = null;
      const start = this.reviewOrigin ?? this.layout.desks[review.fromSeat]?.visit ?? this.layout.chief;
      const end = this.layout.desks[review.seat].visit;
      const arrived = this.time >= review.arrivesAt;
      const progress = arrived ? 1 : reduced ? 0 : (this.time - review.startsAt) / (review.arrivesAt - review.startsAt);
      this.timedWalk(this.lead, start, end, progress, !reduced);
      this.lead.action = 'review';
      if (arrived) this.lead.direction = 'north';
    } else if (headSeat) {
      if (this.visit) this.queue.unshift(this.visit);
      this.visit = null;
      if (visible) this.sitForMeeting(this.lead, headSeat, dt, reduced);
    } else if (this.checkIn) {
      // The scheduled scene positioned both actors together before idle motion.
    } else if (reduced && !this.visit?.pay && !this.queue.some(item => item.pay)) {
      this.queue.length = 0;
      this.visit = null;
      this.timedWalk(this.lead, this.layout.chief, this.layout.chief, 1, false);
      this.lead.action = 'desk';
      this.lead.direction = this.lead.person.working ? 'north' : 'south';
    } else {
      if (meetingAction(this.lead)) this.move(this.lead, this.layout.chief, 'desk');
      if (!this.thinkingTick(dt, visible)) this.visitDesks(dt, visible);
    }
    this.updateMeetingLine(dt, visible);
    this.updateCat(dt, visible);

    const aroundDoor = near(this.lead.x, this.lead.y, this.layout.glassDoor, 1.45) ||
      [...this.actors.values()].some(actor => (checkInAction(actor) || actor.returningFromCheckIn || actor.leaving) &&
        near(actor.x, actor.y, this.layout.glassDoor, 1.45));
    const using = action => [...this.actors.values()].some(actor => !actor.path.length && actor.action === action && !actor.leaving);
    const blend = (value, open, duration) => Math.max(0, Math.min(1, value + (open ? dt : -dt) / duration));
    this.glass = blend(this.glass, aroundDoor, 0.22);
    const atEntry = [...this.actors.values()].some(actor => (actor.action === 'arrival-enter' && actor.y > this.layout.entry[1]) ||
      (actor.leaving && actor.action === 'exit' && near(actor.x, actor.y, this.layout.entry, 1.4)));
    const courierAtDoor = this.pizza?.courier.y >= this.layout.entry[1] - 1;
    this.frontDoor = blend(this.frontDoor, atEntry || courierAtDoor, 0.16);
    this.fridge = blend(this.fridge, using('fridge'), 0.24);
    this.water = blend(this.water, using('water'), 0.25);
  }

  thinkingAllowed(visible) {
    return visible && !this.reduced && !this.reviewVisit && !this.verdictPending &&
      !this.meeting && !this.checkIn && !this.visit && !this.queue.length && !this.escort &&
      !this.arrivalQueue.length && !this.deployTask &&
      ![...this.actors.values()].some(actor => actor.arrival || actor.person.handoff);
  }

  cancelThinking() {
    if (!this.thinkingLap) return;
    this.thinkingLap = null;
    this.lead.path = [];
    this.lead.target = null;
    this.thinkingAfter = this.clock + 12;
    this.watchAfter = this.clock + 25;
  }

  thinkingTick(dt, visible) {
    const { lead, layout, clock } = this;
    if (!this.thinkingLap) {
      const pace = this.planning && clock >= this.thinkingAfter;
      if ((!pace && (clock < this.watchAfter || !this.people.size)) ||
          !atOwnDesk(lead, layout) || !this.thinkingAllowed(visible)) return false;
      // Use the aisle behind the chair. Stay clear of the glass door sensor.
      const [x, y] = layout.chief;
      const glass = [layout.room.x + layout.room.w - 2, y + 1];
      const route = pace ? [[x, y + 1], [x - 3, y + 1], [x + 3, y + 1], [x - 2, y + 1]]
        : [[x, y + 1], glass];
      this.thinkingLap = { action: pace ? 'thinking' : 'watching', route, pauseUntil: 0 };
    }
    const lap = this.thinkingLap;
    if (clock < lap.pauseUntil) return true;
    if (!lap.route.length) {
      this.thinkingLap = null;
      if (lap.action === 'thinking') this.thinkingAfter = clock + 64;
      else this.watchAfter = clock + 85;
      this.move(lead, layout.chief, 'desk');
      return true;
    }
    this.move(lead, lap.route[0], lap.action);
    this.walk(lead, dt, lap.action === 'thinking' ? 4.4 : 5.2);
    if (!lead.path.length) {
      lap.route.shift();
      if (lap.action === 'watching' && !lap.route.length) {
        lead.direction = 'east';
        lap.pauseUntil = clock + 3.8;
      } else if (lap.action === 'thinking') lap.pauseUntil = clock + .38;
    }
    return true;
  }

  visitDesks(dt, visible) {
    if (!this.visit && !this.reduced && this.escortArrival(dt, visible)) return;
    if (this.reduced) {
      this.queue = this.queue.filter(item => item.pay);
      if (!this.visit?.pay) this.visit = null;
    }
    if (this.visit?.pay && this.reduced) {
      const desk = this.layout.desks[this.people.get(this.visit.id).seat];
      this.timedWalk(this.lead, desk.visit, desk.visit, 1, false);
    } else this.walk(this.lead, dt);
    if (this.visit && !this.lead.path.length) {
      this.lead.direction = 'north';
      const { id, pay } = this.visit;
      if (pay) {
        const actor = this.actors.get(id);
        if (actor.action !== 'desk' || actor.path.length || actor.person.handoff) return;
        if (!visible || this.verdictPending) return;
        pay.elapsed += dt;
        pay.announced = pay.elapsed >= announceAt;
        if (pay.elapsed >= leaveAt) this.visit = null;
      } else {
        if (this.visit.action === 'Briefing' && !atOwnDesk(this.actors.get(id), this.layout)) return;
        this.lead.pause += dt;
        if (this.lead.pause >= 1.65) this.visit = null;
      }
    }
    if (this.visit) return;
    do { this.visit = this.queue.shift() ?? null; }
    while (this.visit && !this.actors.has(this.visit.id));
    if (this.visit) {
      const seat = this.actors.get(this.visit.id).person.seat;
      this.move(this.lead, this.layout.desks[seat].visit, this.visit.action);
    } else {
      this.move(this.lead, this.layout.chief, 'desk');
      if (!this.lead.path.length) this.lead.direction = this.lead.person.working ? 'north' : 'south';
    }
  }
}
