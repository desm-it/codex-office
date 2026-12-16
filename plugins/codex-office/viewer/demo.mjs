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

export function example(elapsed) {
  return {
    session: 'demo', project: 'River Line', task: 'Plan a train journey', active: true,
    detail: 'Build a trip planner with a keyboard-friendly map and live departures.',
    agents: desks.map(([name, role, tier, task, detail], i) => {
      const t = elapsed / 1000;
      const complete = i === 6 || (i === 2 && t % 48 >= 6) || (i === 3 && t % 48 >= 20) || (i === 7 && t % 48 >= 32);
      const n = Math.floor(t / 6) % 3;
      if (i === 0) detail = detail.replace('route.next', ['route.next','route.origin','route.end'][n]);
      if (i === 4) detail = detail.replace('Crystal Bay', ['Crystal Bay','Cedar Lane','Juniper'][n]);
      return { id: 'rail-' + name, name, role, task, tier, detail, status: complete ? 'complete' : 'working' };
    }),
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
