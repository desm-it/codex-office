// Public example data, used only in the explicitly labelled demo.
const desks = [
  ['Juno', 'Frontend engineer', 'sol', 'Build the route map', 'Reading the route map'],
  ['Aya', 'Visual designer', 'sol', 'Draw the station signs',
    'Station sign studies\n\n• Cream lettering on plum\n• Label every line by name\n• Use a raised edge to set the active station apart\n• Keep arrows visible at 1×'],
  ['Kit', 'QA specialist', 'terra', 'Check keyboard controls',
    '✓ Tab moves to next stop\n✓ Reverse direction\n✓ Focus returns to search\n✓ Esc closes the map\n\nℹ tests 4\nℹ pass 4\nℹ fail 0'],
  ['Pip', 'Researcher', 'luna', 'Compare transfer times',
    'Transfer notes\n\nNorthbound, platform 3\n↳ 4 minutes to change\n\nSouthbound, platform 2\n↳ Same platform\n\nShow a walking estimate when the next stop is on a different level.'],
  ['Theo', 'Backend engineer', 'astra', 'Connect the timetable',
    'const next = await findTrain({\n  from: "Crystal Bay",\n  to: "Meadow Park",\n  after: clock.now()\n})\n\nreturn {\n  minutes: next.wait,\n  track: next.platform\n}'],
  ['Remy', 'UX writer', 'terra', 'Write trip updates',
    'Passenger messages\n\nNext train in 4 min\nPlatform 3 · River Line\n\nCatch the local at 09:14 for a quieter ride.\n\nLast train leaves at 23:56.'],
  ['Bo', 'Data analyst', 'sol', 'Verify departure data',
    '✓ 92 stations\n✓ 14 lines\n✓ 3,480 departures\n\nAll rows validated\nNo duplicate journeys'],
  ['Zoe', 'Accessibility tester', 'terra', 'Audit the mobile view',
    'Mobile review\n\n✓ Contrast at night\n✓ Route names visible\n✓ Large tap targets\n✓ Reduced motion\n\nNext up\nCheck the map at 200% zoom.'],
];

// The demo supplies the same assignments, completion records and verdicts as
// the local feed. The normal printer, desk and office queues draw every scene.
const scores = [8, 6, 5, 6, 7, 4, 6, 6];
const initialTokens = [3840, 2620, 1720, 1940, 4130, 1180, 2240, 1360];
// Start with an assignment deck and a design handoff. The work sequence
// begins once the team has time to walk back from the conference room.
export const kickoffDuration = 32_000;
export const cycle = kickoffDuration + 136_000;
const warning = {
  level: 'warning',
  reason: 'The last train alert is missing a platform.',
  nextStep: 'Add platform 3 beside the departure time.',
  corrected: false,
};

// Each edit extends the same source file. Only the added suffix types in,
// just as it would after a successful patch in the local office.
const routeSource = `import { Path } from "./geometry"
import { map } from "./canvas"

const colors = {
  river: "#347a76",
  express: "#d96657",
}

export function route(stops) {
  const points = stops.map(
    stop => stop.xy
  )
  return new Path(points)
}

function draw(stops, line) {
  const path = route(stops)
  map.stroke(path, {
    color: colors[line],
    width: 4
  })
}`;
const edits = [
  '\n\nexport function showTrip(stops) {\n  const first = stops.at(0)\n  const last = stops.at(-1)',
  '\n  if (!first || !last) return\n  draw(stops, "river")\n  map.fit(route(stops))',
  '\n  map.pin(first.xy, {\n    label: first.name,\n    color: colors.river\n  })',
  '\n  map.pin(last.xy, {\n    label: last.name,\n    color: colors.express\n  })\n}',
  '\n\nfunction pinStop(stop) {\n  const track = stop.platform\n  if (!track) return',
  '\n  map.label(stop.xy, {\n    text: "Platform " + track,\n    offset: [0, 12]\n  })\n}',
  '\n\nexport function platforms(trip) {\n  trip.stops.forEach(pinStop)\n}',
  '\n\nfunction focusStop(stop) {\n  map.panTo(stop.xy)\n  map.highlight(stop.id)\n}',
  '\n\nexport function chooseStop(id) {\n  const stop = map.find(id)\n  if (stop) focusStop(stop)\n}',
  '\n\nfunction nextStop(stops, id) {\n  const i = stops.findIndex(\n    stop => stop.id === id\n  )',
  '\n  return stops[i + 1] ?? stops[0]\n}',
  '\n\nexport function advance(trip) {\n  const stop = nextStop(\n    trip.stops, trip.current\n  )',
  '\n  if (!stop) return\n  focusStop(stop)\n  trip.current = stop.id\n}',
];
const editTimes = [4000, 7200, 10_400, 13_600, 25_600, 28_800, 32_000, 41_600, 44_800, 54_400, 57_600, 67_200, 70_400];

function editor(t, round) {
  const index = editTimes.findLastIndex(time => time <= t);
  const writing = index >= 0 && t - editTimes[index] < 3200;
  const content = routeSource + edits.slice(0, index + 1).join('');
  const mode = writing ? 'write' : 'read';
  return { kind: 'code', title: 'route.js', mode, content, sequence: [round, index, mode].join('-'),
    ...(writing && { added: edits[index].length }) };
}

export function example(elapsed, now = Date.now()) {
  const scene = elapsed % cycle;
  const t = Math.max(0, scene - kickoffDuration);
  const start = now - scene + kickoffDuration;
  const round = Math.floor(elapsed / cycle);
  const turnId = 'river-' + (start - kickoffDuration);
  const agents = desks.map(([name, role, tier, task, detail], i) => ({
    id: 'rail-' + name, name, role, tier, task, detail,
    status: name === 'Bo' ? 'complete' : 'working',
    tokens: initialTokens[i],
    usefulness: scores[i], reviewCount: 4, checkInCount: 0,
  }));
  const [juno, aya, kit, pip, theo, remy, bo, zoe] = agents;
  const participants = agents.filter(p => p.status === 'working').map(p => p.id);
  for (const p of [juno, aya]) p.turnId = round + '-' + p.id;
  juno.preview = editor(t, round);
  juno.detail = juno.preview.mode === 'read' ? 'Reading the route map' : 'Editing the route map';
  const revision = t >= 42_400 ? t - 42_400 : scene;
  aya.stage = revision < 4800 ? 0 : revision < 9600 ? 1 : 2;
  pip.stage = 2;
  function assign(person, task) {
    person.turnId = person.assignmentId = round + '-' + task;
    person.status = 'working';
    person.task = task;
  }
  function grade(person, at, verdict, delta, text) {
    person.reviewCount++;
    person.usefulness += delta;
    person.lastVerdict = {
      id: round + '-' + at, type: 'verdict', employeeId: person.id,
      turnId: person.turnId, at: start + at, verdict, delta, text,
    };
  }

  let detail = scene < 25_600 ? 'Plan the station map and departures' :
    scene < kickoffDuration ? 'Pass the station artwork to Juno' : 'Planning live departures';
  if (t >= 4000) {
    detail = 'Checking the last train';
    assign(kit, 'Check the last train');
    kit.detail = '✓ Last train at 23:56\n✓ Platform 3\n✓ No later departures';
    if (t >= 6400) kit.detail += '\n\nℹ tests 3\nℹ pass 3\nℹ fail 0';
  }
  if (t >= 8000) kit.status = 'complete';
  if (t >= 12_000) detail = 'Reviewing test results';
  if (t >= 14_400) grade(kit, 14_400, 'excellent', 2, 'Nailed it!');

  if (t >= 6400) remy.detail = 'Last train alert\n\n23:56 · River Line\nLast train for Meadow Park.';
  if (t >= 14_400) {
    remy.status = 'complete';
    remy.turnId = round + '-alert';
  }
  if (t >= 18_400) detail = 'Reading the new alert';
  if (t >= 20_800) {
    grade(remy, 20_800, 'changes', 0, 'This needs changes.');
    remy.warning = warning;
  }

  if (t >= 25_600) {
    detail = 'Mapping the platforms';
    assign(juno, 'Pin platform numbers');
  }
  if (t >= 32_000) {
    detail = 'Checking phone layouts';
    assign(zoe, 'Check at 200% zoom');
    zoe.detail = 'At 200% zoom\n\n✓ Station names wrap\n✓ Times stay visible\n✓ Search still fits\n\nTesting large text next.';
  }
  const station = ['Crystal Bay', 'Cedar Lane', 'Juniper'][Math.floor(t / 8800) % 3];
  theo.detail = theo.detail.replace('Crystal Bay', station);

  // The same idle check-in contract as the viewer, with nine seconds to
  // walk to the office and 3.4 seconds per line. The warning lasts through it.
  const startsAt = start + 41_600;
  const talkAt = startsAt + 9000;
  const lines = [
    { speaker: 'codex', text: warning.reason },
    { speaker: remy.id, text: 'Right. A train needs a platform.' },
    { speaker: 'codex', text: warning.nextStep },
    { speaker: remy.id, text: 'Next stop, clearer copy!' },
  ];
  const endsAt = talkAt + lines.length * 3400;
  const checkIn = now >= startsAt && now < endsAt
    ? { id: 'check-' + round, employeeId: remy.id, startsAt, talkAt, endsAt, lines, dismiss: false } : null;
  if (checkIn) detail = 'Checking in with Remy';
  if (now >= endsAt) {
    remy.warning = null;
    remy.checkInCount++;
    assign(remy, 'Add the platform');
    detail = 'Revising the alert';
    remy.detail = 'Last train alert\n\n23:56 · Platform 3\nRiver Line to Meadow Park\n\nLast departure tonight.';
  }
  if (t >= 69_600) remy.status = 'complete';
  if (t >= 73_600) detail = 'Checking the revision';
  if (t >= 76_000) grade(remy, 76_000, 'adequate', 1, 'Does the job.');
  if (t >= 80_000) detail = 'Trip ready to preview';

  // The keyboard suite fails once, then succeeds on rerun. Kit still
  // needs a separate desk review before the later trip to the rack.
  const failure = scene >= 20_800 && scene < 25_600;
  const running = (scene >= 25_600 && scene < kickoffDuration) || (t >= 4000 && t < 6400);
  if (failure) kit.detail = '✓ Tab moves to next stop\n✓ Reverse direction\n✗ Focus returns to search\n✓ Esc closes the map\n\nℹ tests 4\nℹ pass 3\nℹ fail 1';
  if (running) kit.detail = t < 4000 ? 'Checking keyboard focus' : 'Checking the last departure';
  const total = t < 4000 ? 4 : 3;
  const qa = running ? { status: 'running' } : { status: failure ? 'failed' : 'passed',
    total, passed: total - Number(failure), failed: Number(failure), skipped: 0 };
  kit.preview = { kind: 'terminal', mode: 'read', title: t < 4000 ? 'routes.test.js' : 'last-train.test.js', content: kit.detail, qa };
  bo.preview = { kind: 'terminal', mode: 'read', title: 'departures.csv', content: bo.detail };
  zoe.preview = { kind: 'text', mode: 'read', title: 'mobile-audit.md', content: zoe.detail };
  remy.preview = { kind: 'text', mode: 'write', title: 'alerts.md', content: remy.detail,
    added: remy.detail.length - remy.detail.indexOf('\n\n') - 2 };
  const coding = t % 8800 < 4000;
  theo.preview = { kind: 'code', mode: coding ? 'write' : 'read', title: 'departures.js', content: theo.detail,
    ...(coding && { added: theo.detail.length - theo.detail.indexOf('return') }) };

  for (const [i, person] of agents.entries()) {
    // Freeze each thread's counter when it delivers, including the gap
    // between Remy's first draft and revision.
    const worked = person === kit ? Math.min(t, 8000) : person === remy
      ? Math.min(t, 14_400) + Math.max(0, Math.min(t, 69_600) - (endsAt - start))
      : person.status === 'working' ? t : 0;
    person.tokens += Math.floor(worked / 4000) * (112 + 7 * i);
    const peers = agents.filter(peer => peer !== person);
    person.peerAverage = peers.reduce((n, p) => n + p.usefulness / p.reviewCount, 0) / peers.length;
    const gap = person.usefulness / person.reviewCount - person.peerAverage;
    person.mood = gap > .1 ? 'happy' : gap < -.1 ? 'sad' : 'neutral';
    if (person === remy && person.mood === 'sad' && now >= endsAt && t < 76_000) {
      person.cheeredUntil = endsAt + 180_000;
      person.mood = 'happy';
    }
  }
  // The expanded coordinator desk follows the sample work under review.
  const preview = t < 4000 ? {
    kind: 'text', mode: 'write', title: 'Journey brief',
    content: 'River Line\n\nShow the next departure and platform.\nMake every stop reachable by keyboard.\nFlag the last train of the night.',
  } : t < 18_400 ? {
    kind: 'terminal', mode: 'read', title: 'Last departure checks', content: kit.detail, qa,
  } : t >= 25_600 && t < 41_600 ? {
    kind: 'code', mode: 'read', title: juno.preview.title, content: juno.preview.content,
  } : {
    kind: 'text', mode: 'read', title: 'Passenger alert', content: remy.detail,
  };
  const handoffs = [];
  if (scene >= 25_600 && t < 25_600) {
    handoffs.push({
      id: turnId + '-sign', at: start - 6400, source: 'handoff', kind: 'design',
      fromId: aya.id, fromTurnId: aya.turnId, toId: juno.id, toTurnId: juno.turnId, label: 'River Line station artwork',
    });
    // Contrast a confirmed deliverable with a message. The latter only has
    // endpoints, even in the fictional office.
    if (scene >= kickoffDuration) handoffs.push({
      id: turnId + '-note', at: start, source: 'message', kind: 'report', fromId: theo.id, toId: juno.id,
    });
  }
  const meetings = [];
  if (t >= 82_400) {
    meetings.push({
      id: turnId + '-transfer', turnId, at: start + 82_400, kind: 'brainstorm',
      title: 'How do we show a tight connection?', attendees: [pip.id, aya.id, zoe.id],
      lines: [
        { actorId: pip.id, text: 'It takes four minutes to change platforms.' },
        { actorId: aya.id, text: 'A gold arrow could mark the faster route.' },
        { actorId: zoe.id, text: 'Add the walk time so color is optional.' },
      ],
      decision: 'Pair the arrow with a four-minute walk label.',
    });
    detail = 'Comparing transfer options';
  }
  if (t >= 108_000) {
    meetings.push({
      id: turnId + '-review', turnId, at: start + 108_000, kind: 'general',
      title: 'Last train readiness', attendees: [remy.id, kit.id],
      lines: [
        { actorId: remy.id, text: 'The alert now names platform 3.' },
        { actorId: kit.id, text: 'All three departure checks passed.' },
      ],
      decision: 'Use the revised last train alert.',
    });
    detail = 'Reviewing the last train alert';
  }
  return {
    session: 'demo', project: 'River Line', task: 'Plan a train journey', active: !checkIn,
    turnId, assignments: participants, handoffs, meetings,
    kickoff: scene < kickoffDuration ? { id: turnId, at: start - kickoffDuration, participants } : null,
    tokens: 25_430 + agents.reduce((sum, p, i) => sum + p.tokens - initialTokens[i], 0),
    usage: { usedPercent: 36 + Math.floor(t / 16_000), windowDurationMins: 300,
      resetsAt: Math.floor((now - elapsed) / 1000) + 10800 },
    // Reserve Kit after approval, before the next lounge break. The rack
    // trip waits for both printouts and reviews. This is a fictional event.
    deployment: t >= 15_200 ? { id: 'demo-rack-' + start, employeeId: kit.id, turnId: kit.turnId, at: start + 15_200 } : null,
    detail, agents, checkIn, preview,
  };
}

// Hand-drawn previews for the fictional transit project.
export function examplePreview(person, stage = 2) {
  if (!['rail-Aya', 'rail-Pip'].includes(person.id)) return;
  const design = person.id === 'rail-Aya';
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 90;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', design ? 'River Line station and train' : 'River Line route comparison');
  const ctx = canvas.getContext('2d');
  const ink = '#392e48', gold = '#ffcb73', cream = '#fff2ce', teal = '#45958b', coral = '#da6958';
  function rect(x,y,w,h,color) { ctx.fillStyle = color; ctx.fillRect(x,y,w,h); }
  function text(value,x,y,color,size = 6) {
    ctx.fillStyle = color;
    ctx.font = 'bold ' + size + 'px monospace';
    ctx.fillText(value,x,y);
  }
  if (design) {
    // At card size, a bitmap alphabet keeps the sign legible between stages.
    const letters = {
      R: [30,17,17,30,20,18,17], I: [31,4,4,4,4,4,31],
      V: [17,17,17,17,17,10,4], E: [31,16,16,30,16,16,31],
      L: [16,16,16,16,16,16,31], N: [17,25,25,21,19,19,17],
    };
    function sign(x,y) {
      rect(x+2,y+2,91,23,'#78505a');
      rect(x,y,91,23,ink);
      rect(x+2,y+2,87,19,gold);
      rect(x+3,y+3,85,17,ink);
      let left = x+7;
      for (const letter of 'RIVER LINE') {
        letters[letter]?.forEach((bits,row) => {
          for (let col=0; col<5; col++) if (bits & (16>>col)) rect(left+col,y+8+row,1,1,cream);
        });
        left += letter === ' ' ? 4 : 7;
      }
      rect(x+76,y+11,8,2,gold);
      for (let i=0; i<4; i++) {
        rect(x+79+i,y+8+i,2,1,gold);
        rect(x+79+i,y+15-i,2,1,gold);
      }
    }

    function train() {
      const red = '#b74241', glass = '#595478', glint = '#a4b7ce';
      // Undercarriage, air vents and the stepped cab facing the arrow.
      for (const x of [6,64,100]) {
        rect(x,67,16,7,ink);
        rect(x+3,69,9,3,'#69607a');
      }
      rect(15,35,25,5,ink);
      rect(16,36,23,2,'#ac98a1');
      rect(65,35,17,5,ink);
      rect(66,36,15,2,'#ac98a1');
      rect(0,38,116,32,ink);
      rect(0,40,120,28,ink);
      rect(0,44,123,24,ink);
      rect(0,40,115,26,cream);
      rect(0,42,118,24,cream);
      rect(0,45,121,21,cream);
      rect(0,42,96,2,coral);
      rect(0,59,121,7,coral);
      rect(0,65,121,2,red);
      // A repeated stripe reflected in the windows and the sliding doors.
      for (const x of [-4,13,51,68,85]) {
        rect(x,46,14,11,ink);
        rect(x+1,47,12,4,glass);
        rect(x+1,47,12,1,glint);
        rect(x+9,48,2,2,glint);
        rect(x+7,50,2,2,glint);
      }
      rect(30,43,18,24,ink);
      for (const x of [31,40]) {
        rect(x,44,7,21,'#efd2a6');
        rect(x,59,7,6,coral);
        rect(x+1,46,5,11,ink);
        rect(x+2,47,3,4,glass);
      }
      rect(102,43,14,14,ink);
      rect(106,46,15,11,ink);
      rect(104,45,11,3,glass);
      rect(104,48,15,4,glass);
      rect(105,46,9,1,glint);
      rect(119,53,2,2,gold);
      rect(111,60,8,3,red);
      rect(115,60,5,2,cream);
      for (let i=0; i<3; i++) {
        rect(75+i,60+i,3,1,cream);
        rect(75+i,64-i,3,1,cream);
      }
    }

    if (stage === 0) {
      rect(0,0,160,90,'#fff0cc');
      for (let x=0; x<160; x+=8) rect(x,0,1,90,'#eddbbd');
      for (let y=0; y<90; y+=8) rect(0,y,160,1,'#eddbbd');
      for (const x of [34,124]) rect(x,12,1,48,'#ac7570');
      for (const y of [23,45]) rect(21,y,118,1,'#ac7570');
      sign(34,23);
      [ink,coral,gold,teal,'#8dcfd7'].forEach((color,i) => {
        rect(34+i*19,61,15,10,ink);
        rect(35+i*19,62,13,8,color);
      });
    } else {
      // Block in the station and river before placing the train.
      rect(0,0,160,90,'#80c5d6');
      rect(0,19,160,16,'#a4dada');
      rect(0,35,160,13,'#ffe0a6');
      for (let i=0; i<21; i++) {
        const half = Math.round(Math.sqrt(110-(i-10)**2));
        rect(131-half,8+i,half*2,1,'#ffda82');
      }
      for (const [x,y] of [[-5,17],[83,24],[117,12],[144,26]]) {
        rect(x,y,33,2,cream);
        rect(x+5,y-3,20,3,cream);
        rect(x+10,y-6,9,3,cream);
      }
      for (const [x,y] of [[106,11],[114,8]]) {
        rect(x,y,2,1,ink);
        rect(x+2,y+1,2,1,ink);
        rect(x+4,y,2,1,ink);
      }
      for (let i=0; i<19; i++) {
        const x=i*9, y=31+(i*7)%12;
        rect(x,y,8,48-y,'#76a6aa');
        rect(x+1,y+1,2,47-y,'#94bfbb');
        if (i%3===0) rect(x+3,y-3,2,3,'#76a6aa');
      }
      rect(0,48,160,23,teal);
      for (let i=0; i<38; i++) rect(i*43%160,49+i*17%20,3+i%6,1,i%3 ? '#76beb3' : cream);
      for (let i=0; i<7; i++) rect(121+i*5%9,49+i*3,11-i,1,gold);
      for (let x=0; x<160; x+=24) rect(x,42,3,11,'#465776');
      rect(0,43,160,3,'#465776');
      rect(0,42,160,1,'#345768');
      rect(0,70,160,20,ink);
      rect(0,75,160,3,'#faaf68');
      rect(0,78,160,1,cream);
      rect(0,79,160,7,'#ad6963');
      for (let x=2; x<160; x+=18) rect(x,79,1,7,ink);
      for (const x of [13,84]) {
        rect(x,29,5,45,ink);
        rect(x+1,33,1,38,'#7c7188');
        rect(x-2,71,9,4,ink);
      }
      sign(6,7);
      if (stage === 2) train();
    }
    const names = ['Sign concept', 'Station study', 'River Line'];
    canvas.setAttribute('aria-label', ['River Line sign and color study', 'Riverside platform at sunrise',
      'A red and cream train at the River Line platform'][stage]);
    return { kind: 'illustration', title: names[stage], sequence: stage, canvas };
  } else {
    rect(0,0,160,90,cream);
    for (let i=0; i<9; i++) rect(0,i*12,160,1,'#eedfbd');
    for (let i=0; i<14; i++) rect(i*12,0,1,90,'#eedfbd');
    text('RIVER LINE',8,13,ink,8);
    text('14 min',121,13,ink);
    function path(points,color) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (const [x,y] of points) ctx.lineTo(x,y);
      ctx.stroke();
      for (const [x,y] of points) {
        rect(x-3,y-3,6,6,ink);
        rect(x-2,y-2,4,4,cream);
      }
    }
    path([[14,64],[38,64],[55,47],[86,47],[108,25],[141,25]],teal);
    path([[14,30],[38,30],[55,47],[86,47],[103,64],[122,64]],coral);
    text('Park',8,78,ink);
    text('Bay',135,39,ink);
    text('Central',58,38,ink);
    text('Lake',104,78,ink);
  }
  return { kind: 'illustration', title: 'Transfer map', canvas };
}
