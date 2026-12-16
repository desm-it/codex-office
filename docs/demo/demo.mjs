// Public example data, used only in the explicitly labelled demo.
const desks = [
  ['Juno', 'Frontend engineer', 'sol', 'Build the route map',
    'export function route(stops) {\n  const points = stops.map(\n    station => station.xy\n  )\n  return new Path(points)\n}\n\n// Center on the next stop\nmap.panTo(route.next)'],
  ['Aya', 'Visual designer', 'sol', 'Draw the station signs',
    'Station sign studies\n\n• Cream lettering on plum\n• Label every line by name\n• Use a raised edge to set the active station apart\n• Keep arrows visible at 1×'],
  ['Kit', 'QA specialist', 'terra', 'Check keyboard controls',
    '$ npm test -- routes\n\n✓ Tab moves to next stop\n✓ Reverse direction\n✓ Focus returns to search\n✓ Esc closes the map\n\n4 checks passed'],
  ['Pip', 'Researcher', 'luna', 'Compare transfer times',
    'Transfer notes\n\nNorthbound, platform 3\n↳ 4 minutes to change\n\nSouthbound, platform 2\n↳ Same platform\n\nShow a walking estimate when the next stop is on a different level.'],
  ['Theo', 'Backend engineer', 'astra', 'Connect the timetable',
    'const next = await findTrain({\n  from: "Crystal Bay",\n  to: "Meadow Park",\n  after: clock.now()\n})\n\nreturn {\n  minutes: next.wait,\n  track: next.platform\n}'],
  ['Remy', 'UX writer', 'terra', 'Write trip updates',
    'Passenger messages\n\nNext train in 4 min\nPlatform 3 · River Line\n\nCatch the local at 09:14 for a quieter ride.\n\nLast train leaves at 23:56.'],
  ['Bo', 'Data analyst', 'sol', 'Verify departure data',
    '$ check departures.csv\n\n✓ 92 stations\n✓ 14 lines\n✓ 3,480 departures\n\nAll rows validated\nNo duplicate journeys'],
  ['Zoe', 'Accessibility tester', 'terra', 'Audit the mobile view',
    'Mobile review\n\n✓ Contrast at night\n✓ Route names visible\n✓ Large tap targets\n✓ Reduced motion\n\nNext up\nCheck the map at 200% zoom.'],
];

// The demo supplies the same assignments, completion records and verdicts as
// the local feed. The normal printer, desk and office queues draw every scene.
const scores = [8, 6, 5, 6, 7, 4, 6, 6];
const initialTokens = [3840, 2620, 1720, 1940, 4130, 1180, 2240, 1360];
const cycle = 84_000;
const warning = {
  level: 'warning',
  reason: 'The last train alert is missing a platform.',
  nextStep: 'Add platform 3 beside the departure time.',
  corrected: false,
};

export function example(elapsed, now = Date.now()) {
  const t = elapsed % cycle;
  const start = now - t;
  const round = Math.floor(elapsed / cycle);
  const agents = desks.map(([name, role, tier, task, detail], i) => ({
    id: 'rail-' + name, name, role, tier, task, detail,
    status: name === 'Bo' ? 'complete' : 'working',
    tokens: initialTokens[i],
    usefulness: scores[i], reviewCount: 4, checkInCount: 0,
  }));
  const [juno, , kit, , theo, remy, , zoe] = agents;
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

  let detail = 'Planning live departures';
  if (t >= 4000) {
    detail = 'Checking the last train';
    assign(kit, 'Check the last train');
    kit.detail = '$ npm test -- last-train\n\n✓ Last train at 23:56\n✓ Platform 3\n✓ No later departures';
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
    juno.detail += '\nmap.pin(stop.platform)';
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
  }
  return {
    session: 'demo', project: 'River Line', task: 'Plan a train journey', active: !checkIn,
    tokens: 25_430 + agents.reduce((sum, p, i) => sum + p.tokens - initialTokens[i], 0),
    usage: { usedPercent: 36 + Math.floor(t / 16_000), windowDurationMins: 300,
      resetsAt: Math.floor((now - elapsed) / 1000) + 10800 },
    detail, agents, checkIn,
  };
}

// A pair of hand-drawn previews for the fictional transit project. The live
// viewer only renders text, never arbitrary drawing commands from an agent.
export function examplePreview(person) {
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
    rect(0,0,160,90,'#94cada');
    rect(0,30,160,20,'#b1dcdc');
    for (const [x,y] of [[5,22],[102,15],[128,23]]) {
      rect(x,y,35,3,cream);
      rect(x+6,y-3,21,3,cream);
      rect(x+11,y-6,9,3,cream);
    }
    rect(0,50,160,29,teal);
    for (let i=0; i<10; i++) {
      const h=7+(i*7)%13;
      rect(i*18,53-h,16,h,teal);
      rect(i*18+3,50-h,10,5,teal);
    }
    for (const x of [18,78]) rect(x,29,4,50,ink);
    rect(11,10,78,25,ink);
    rect(13,12,74,21,gold);
    rect(14,13,72,19,ink);
    text('RIVER LINE',20,26,cream,9);
    text('→',75,26,cream,10);
    rect(0,76,160,14,ink);
    rect(0,77,160,3,gold);
    rect(0,81,160,3,'#b47055');
    for (let i=0;i<4;i++) {
      const x=36+i*44;
      rect(x+4,69,32,7,ink);
      rect(x+2,43,40,31,ink);
      rect(x,47,44,25,ink);
      rect(x+1,48,42,22,cream);
      rect(x+3,45,38,24,cream);
      rect(x+1,62,42,6,coral);
      rect(x+1,48,42,2,coral);
      for (let j=0;j<3;j++) {
        rect(x+4+j*13,52,10,9,ink);
        rect(x+5+j*13,53,8,2,'#9b93bf');
      }
    }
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
  return { kind: 'illustration', title: design ? 'Station study' : 'Transfer map', canvas };
}
