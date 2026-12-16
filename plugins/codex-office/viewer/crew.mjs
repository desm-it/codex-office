import { headshot } from './game-art.mjs';
import { atOwnDesk, slideHeading, avatarSeed, codexPace, validPace, workSpeed } from './game-model.mjs';
import { typingFrame, typingPlan, typingText } from './typing.mjs';
import { isPreviewSource } from './feed.mjs';
const tokenFormat = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const kinds = { code: 'Editor', text: 'Notes', terminal: 'Terminal', task: 'Assignment', image: 'Image preview' };
const motionLabels = {
  thinking: 'Thinking it through', watching: 'Checking on the team', pizza: 'Pizza break',
  'transfer-collect': 'Picking up work', 'transfer-carry': 'Delivering work',
  'transfer-pass': 'Handing over work', 'transfer-return': 'Returning to desk',
  'checkin-walk': 'Going to a review', 'checkin-seated': 'Performance review',
  'meeting-walk': 'Going to the meeting', 'meeting-seated': 'In a meeting',
  'to-printer': 'Walking to the printer', printing: 'Printing', carrying: 'Carrying the printout',
  water: 'Water break', fridge: 'At the fridge', chat: 'Talking with a colleague',
  'break-walking': 'Walking to the break nook', 'break-seated': 'Chatting in the break nook',
  'coffee-walking': 'Getting coffee', 'coffee-brewing': 'Pouring coffee', 'coffee-sipping': 'Sipping coffee',
};
const statusLabels = {
  idle: 'Idle at desk', queued: 'Queued', working: 'Working', revising: 'Revising',
  handoff: 'Waiting for the printer', queued_review: 'Result ready', approaching: 'Delivering result', reviewing: 'Collecting result',
};
const tierNames = ['Luna', 'Terra', 'Sol', 'Astra'];
const deploymentLabels = {
  pickup: 'Picking up USB', carry: 'Taking USB to rack', insert: 'Plugging in USB',
  success: 'Deployed!', return: 'Returning to desk',
};

const marks = { done: '✓', review: '?', active: '›', queued: '·', attention: '!' };
const states = { done: 'Done', review: 'In review', active: 'In progress', queued: 'Queued', attention: 'Needs attention' };

export function codexProfile(snapshot) {
  const { activeId, checklist, reviewVisit, linked } = snapshot;
  const working = activeId || linked?.coordinator?.active;
  const status = reviewVisit?.reviewing ? 'reviewing' : working ? 'working' : 'idle';
  const board = checklist ?? { title: snapshot.assignment?.title || (working ? 'Office update' : 'No current task'),
    state: working ? 'active' : 'queued', tasks: [] };
  const detail = snapshot.detail?.trim().split('\n').at(-1)?.trim();
  const activity = detail && detail !== board.title ? detail : snapshot.preview?.title || '';
  const message = board.tasks.map(row => marks[row.state] + '  ' + row.title).join('\n');
  return { id: 'codex', name: 'Codex', role: 'Orchestrator', pace: codexPace, status,
    task: activity, preview: { kind: 'dispatch', title: 'Tasks', headline: board.title, message,
      board: { ...board, activity } } };
}

// Only the live meeting on the floor drives the deck. A repeated snapshot
// must not reopen an old meeting or replace the checklist after it finishes.
export function meetingSlide(motion) {
  if (!motion?.meeting) return null;
  const { meeting, meetingLine: line } = motion;
  return { kind: 'slides', title: meeting.title, slide: {
    index: line?.index ?? -1, total: meeting.lines.length,
    speaker: slideHeading(motion), grouped: Boolean(line?.actorIds),
    message: line?.text || meeting.attendees.map(id => motion.actors.get(id)?.person.name).filter(Boolean).join(', '),
    invited: meeting.attendees.length
  } };
}

function showSlide(surface, { index, total, speaker, message, invited, grouped }) {
  const slide = element('div', '', 'crew-slide');
  slide.dataset.theme = Math.max(index, 0) % 3;
  const banner = element('div', '', 'slide-speaker');
  banner.append(element('b', 'P'), element('strong', speaker),
    element('span', index < 0 ? invited + ' invited' : (index + 1) + ' / ' + total));
  const progress = element('div', '', 'slide-steps');
  for (let i = 0; i < total; i++) progress.append(element('i', '', i === index ? 'current' : ''));
  slide.append(banner, element('p', grouped ? message.replace(' / ', '\n') : message), progress);
  surface.replaceChildren(slide);
}

function taskList(surface, board) {
  const list = element('div', '', 'crew-checklist');
  const rows = board.tasks.slice();
  const limit = board.activity ? 4 : 5;
  // Prioritize unfinished work on a small monitor. The open desk shows every row.
  if (rows.length > limit) {
    rows.sort((a, b) => Number(a.state === 'done') - Number(b.state === 'done'));
    const extra = rows.splice(limit - 1);
    rows.push({ state: extra[0].state, title: '+' + extra.length + ' more' });
  }
  if (board.activity) rows.unshift({ state: 'activity', title: board.activity });
  list.style.setProperty('--rows', rows.length + 1);
  for (const [index, item] of [board, ...rows].entries()) {
    const row = element(index ? 'div' : 'strong');
    row.dataset.state = item.state;
    if (item.state === 'activity') {
      row.title = item.title;
      row.append(element('span', board.state === 'active' ? 'Now' : 'Last'), element('span', item.title));
      list.append(row);
      continue;
    }
    const mark = element('span', marks[item.state]);
    mark.setAttribute('aria-label', states[item.state]);
    row.title = item.title + ' · ' + states[item.state];
    row.append(mark, element('span', item.title));
    list.append(row);
  }
  surface.replaceChildren(list);
}

function element(tag, value = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = value;
  node.className = className;
  return node;
}

function followPreview(surface) {
  const tail = surface.querySelector('.crew-tail');
  if (tail) tail.scrollTop = tail.scrollHeight;
}

function cardActor(person, motion) {
  return person.id === 'codex' ? motion?.lead : motion?.actors?.get(person.id);
}

function isAtOwnDesk(person, motion) {
  return atOwnDesk(cardActor(person, motion), motion?.layout);
}

function trackMotion(node, motion) {
  if (motion) node.motion = motion;
  if (!node.finishActivity && !node.awaitDesk) return;
  if (isAtOwnDesk(node.person, node.motion)) node.awaitDesk?.();
  else node.finishActivity?.();
}

function sourceLine(source) {
  const frag = document.createDocumentFragment();
  const pattern = /\/\/[^\n]*|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\b(?:const|let|var|function|class|export|import|from|return|if|else|for|async|await|new|true|false|null|def|in)\b|\b\d+(?:\.\d+)?\b/g;
  let start = 0;
  for (const token of source.matchAll(pattern)) {
    const value = token[0];
    const tone = value.startsWith('//') ? 'comment' : /^["']/.test(value) ? 'string'
      : /^\d/.test(value) ? 'number' : 'keyword';
    frag.append(source.slice(start, token.index), element('span', value, 'src-' + tone));
    start = token.index + value.length;
  }
  frag.append(source.slice(start));
  return frag;
}

// Keep the pauses between gestures, but coast to each new reading position.
export function readingMotion(pre, line, random = Math.random) {
  let next = 0, glide = null, reread = false, untilReread = 2;
  return elapsed => {
    if (elapsed < next) return false;
    const end = pre.scrollHeight - pre.clientHeight;
    if (end <= 0 || !Number.isFinite(line) || line <= 0) return true;
    const short = end <= line * 3 + 1;
    if (!next) {
      next = short ? 2000 : 950 + random() * 650;
      return false;
    }

    if (!glide) {
      const from = pre.scrollTop;
      const back = reread && from >= line;
      const distance = line * (back ? .75 + random() * .65 : 1.35 + random() * 1.85);
      const to = back ? Math.max(0, from - distance)
        : short || end - from <= distance + line * .35 ? end : from + distance;
      const duration = back ? 215 + random() * 65 : 270 + 52 * (to - from) / line;
      glide = { from, to, start: elapsed, duration, back };
    }
    const { from, to, start, duration, back } = glide;
    const progress = Math.min(1, (elapsed - start) / duration);
    const eased = progress * progress * (3 - 2 * progress);
    pre.scrollTop = Math.min(end, from + (to - from) * eased);
    if (progress < 1) return false;
    glide = null;
    if (back) {
      reread = false;
      untilReread = 4 + Math.floor(random() * 4);
      next = elapsed + 1050 + random() * 600;
    } else {
      untilReread--;
      reread = (untilReread === 0 || (short && untilReread === 1)) && to >= line * 1.8;
      if (!reread && to >= end) return true;
      const pause = 380 + (to - from) / line * 130 + random() * 400;
      next = elapsed + (reread ? 180 + random() * 130 : pause);
    }
    return false;
  };
}

function screenText(node, display, person) {
  const pre = element('pre');
  const reading = display.mode === 'read' || display.kind === 'task' || (display.kind === 'text' && display.mode !== 'write');
  const code = display.kind === 'code';
  const terminal = display.kind === 'terminal';
  const busy = ['working', 'revising'].includes(person.status);
  const source = display.kind === 'text' ? display.content.replace(/\[([^\]\n]+)\]\(<\/[^>\n]+>\)/g, '$1') : display.content;
  const typed = reading ? null : typingText(source, display.added);
  const content = reading || node.expanded ? source : typed.fixed + typed.tail.join('');
  pre.classList.toggle('crew-tail', !reading);
  if (node.expanded) pre.tabIndex = 0;
  node.surface.replaceChildren(pre);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const speed = workSpeed(person.pace);
  let frame;
  let previous;
  let elapsed = 0;
  let done = false;
  const fill = () => {
    pre.replaceChildren(code ? sourceLine(content) : content);
    if (!reading) pre.scrollTop = pre.scrollHeight;
  };
  const atDesk = () => isAtOwnDesk(node.person, node.motion);
  if (!busy || reduce.matches || !atDesk()) {
    fill();
    // A worker can start reporting before the welcome walk has finished.
    // Play only the latest pending event, once, on arriving at the chair.
    if (busy && !reduce.matches && (person.id === 'codex' || Number.isInteger(person.seat))) node.awaitDesk = () => {
      node.awaitDesk = null;
      screenText(node, display, node.person);
    };
    return;
  }
  const finish = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(frame);
    reduce.removeEventListener('change', motionChange);
    node.finishActivity = null;
    if (!reading) fill();
  };
  node.finishActivity = finish;
  if (node.expanded) {
    // Let the user inspect or select the preview without fighting auto-scroll.
    for (const event of ['pointerdown', 'wheel', 'keydown']) {
      pre.addEventListener(event, finish, { once: true, passive: true });
    }
  }
  // Replay only the current event. A subsequent event supersedes this one.
  let step;
  if (reading) {
    fill();
    pre.classList.add('crew-reading');
    step = readingMotion(pre, parseFloat(getComputedStyle(pre).lineHeight));
  } else {
    const { tail } = typed;
    const fixed = node.expanded ? content.slice(0, content.length - tail.join('').length) : typed.fixed;
    const seed = person.avatar ?? avatarSeed(person.id);
    const beats = typingPlan(tail, seed, avatarSeed(content), terminal);
    const active = element('span', '', 'crew-typing');
    pre.append(code ? sourceLine(fixed) : fixed, active);
    pre.scrollTop = pre.scrollHeight;
    let shown = 0;
    step = () => {
      const stroke = typingFrame(beats, elapsed);
      const { count } = stroke;
      if (count !== shown) {
        active.textContent = tail.slice(0, count).join('');
        shown = count;
        pre.scrollTop = pre.scrollHeight;
      }
      return stroke.done;
    };
  }
  function advance(now) {
    if (!pre.isConnected || !atDesk()) return finish();
    elapsed += Math.min(80, now - (previous ?? now)) * speed;
    previous = now;
    if (step(elapsed)) finish();
    else frame = requestAnimationFrame(advance);
  }
  function motionChange() {
    cancelAnimationFrame(frame);
    if (reduce.matches || !atDesk()) finish();
    else {
      previous = undefined;
      frame = requestAnimationFrame(advance);
    }
  }
  reduce.addEventListener('change', motionChange);
  motionChange();
}

function testScreen(node, display) {
  const { status, total, passed, failed, skipped } = display.qa;
  const runner = element('div', '', 'crew-qa');
  runner.dataset.status = status;
  const label = { running: 'Running tests', passed: 'Tests passed', failed: 'Run failed', incomplete: 'Unconfirmed' };
  const header = element('div', '', 'qa-head');
  header.append(element('strong', label[status]));
  const bar = element('div', '', 'qa-bar');
  bar.setAttribute('aria-hidden', 'true');
  if (total != null) header.append(element('span', total + (total === 1 ? ' test' : ' tests')));
  runner.append(header, bar);
  if (total) {
    const counts = element('div', '', 'qa-counts');
    for (const [name, count] of [['passed', passed], ['failed', failed], ['skipped', skipped]]) {
      if (!count) continue;
      const segment = element('i', '', 'qa-' + name);
      segment.style.flexGrow = String(count);
      bar.append(segment);
      counts.append(element('span', count + ' ' + name, 'qa-' + name));
    }
    runner.append(counts);
  }
  if (status !== 'running') {
    const output = element('pre', display.content);
    if (node.expanded) output.tabIndex = 0;
    runner.append(output);
  }
  node.surface.replaceChildren(runner);
}

export function clearPreview(node) {
  node.finishActivity?.();
  node.awaitDesk = null;
  node.lastPreview = null;
  node.surface.replaceChildren();
}

// Cards and expanded desks consume the same preview. A poll alone must never
// replay typing, reset a user's scroll position, or refetch an unchanged image.
export function renderPreview(node, person, motion, display) {
  node.person = person;
  node.motion = motion;
  const animate = !display?.qa && Boolean(display?.content) && ['working', 'revising'].includes(person.status);
  const sequence = display?.kind === 'image' ? null : display?.sequence;
  const key = JSON.stringify([person.id, display?.kind, display?.title, display?.mode,
    sequence, display?.src, display?.content, display?.board, display?.slide, display?.qa, animate]);
  if (key === node.lastPreview) {
    trackMotion(node, motion);
    return;
  }
  clearPreview(node);
  node.lastPreview = key;
  node.surface.dataset.kind = display?.kind ?? 'standby';
  if (display?.slide) showSlide(node.surface, display.slide);
  else if (display?.board) taskList(node.surface, display.board);
  else if (display?.kind === 'terminal' && display.qa) testScreen(node, display);
  else if (display?.canvas instanceof HTMLCanvasElement) {
    // The sample illustrations are local canvases. Keep the original in its card.
    const canvas = node.expanded ? display.canvas.cloneNode() : display.canvas;
    if (node.expanded) canvas.getContext('2d').drawImage(display.canvas, 0, 0);
    node.surface.replaceChildren(canvas);
  } else if (display?.kind === 'image' && isPreviewSource(display.src)) {
    const image = element('img', '', 'work-image');
    image.alt = display.title;
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => {
      if (node.surface.contains(image)) image.replaceWith(element('p', 'Image unavailable', 'crew-standby'));
    }, { once: true });
    image.src = display.src;
    node.surface.replaceChildren(image);
  } else if (display?.content) screenText(node, display, person);
  else node.surface.replaceChildren(element('p', 'Screen ready', 'crew-standby'));
}

function action(person, actor) {
  if (person.result === 'failed') return 'Needs attention';
  if (actor?.action === 'meeting-seated') return person.id === 'codex' ? 'Leading the meeting' : 'In a meeting';
  if (motionLabels[actor?.action]) return motionLabels[actor.action];
  if (person.id === 'codex') {
    if (actor?.action === 'Pay') return actor.path.length ? 'Walking to a desk' : 'Discussing pay';
    if (actor?.action === 'arrival-meet') return 'Meeting a new employee';
    if (actor?.action === 'arrival-guide') return 'Showing a new desk';
    if (actor?.path.length && actor.action !== 'desk') return 'Walking to a desk';
    if (person.status === 'reviewing') return 'Collecting result';
    if (person.status === 'idle') return 'At the corner office';
  }
  if (actor?.arrival) return actor.action === 'arrival-follow' ? 'Following Codex' : 'At the front entrance';
  if (actor?.delivery === 'placed' && person.status === 'handoff') return 'Printout on desk';
  if (actor?.path.length && actor.action === 'desk') return 'Walking to desk';
  if (person.result === 'complete' && person.status === 'idle') return 'Complete · at desk';
  if (person.seat == null && person.status === 'idle') return 'Away from the floor';
  return statusLabels[person.status] ?? person.status;
}

function priceBadge(person, node, pay) {
  const level = pay ? (pay.announced ? pay.to : pay.from) : person.tier ? validPace(person.pace) : 0;
  const previous = Number(node.dataset.level);
  if (previous === level) return;
  node.dataset.level = level;
  node.textContent = level ? '$'.repeat(level) : '—';
  const label = level ? `${tierNames[level - 1]} class, rate tier ${level} of 4` : 'Model tier unavailable';
  node.setAttribute('aria-label', label);
  node.title = label;
  if (pay?.announced && previous === pay.from) {
    node.dataset.change = level > previous ? 'raise' : 'cut';
    node.dataset.delta = (level > previous ? '+' : '−') + '$'.repeat(Math.abs(level - previous));
    setTimeout(() => {
      delete node.dataset.change;
      delete node.dataset.delta;
    }, 2150);
  }
}

const moodIconArt = {
  happy: {
    face: '#ffe189',
    cheek: '#b38046',
    mouth: 'M5.9 10.1Q9 14.6 12.1 10.1',
    label: 'Above the team average',
  },
  neutral: {
    face: '#f3debd',
    cheek: '#c09f91',
    mouth: 'M6.55 11.2h4.9',
    label: 'Near the team average or awaiting reviews',
  },
  sad: {
    face: '#ffcab5',
    cheek: '#ac5156',
    mouth: 'M5.9 12.35Q9 7.85 12.1 12.35',
    label: 'Below the team average',
  },
};

function moodIcon(mood) {
  const { face, cheek, mouth } = Object.hasOwn(moodIconArt, mood)
    ? moodIconArt[mood]
    : moodIconArt.neutral;

  function svgElement(tag, attributes = {}) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes)) {
      node.setAttribute(name, value);
    }
    return node;
  }

  const icon = svgElement('svg', {
    viewBox: '0 0 18 18',
    width: '18', height: '18', 'aria-hidden': 'true',
  });
  icon.append(
    svgElement('circle', {
      cx: '9', cy: '9', r: '7', fill: face,
      stroke: '#493648', 'stroke-width': '1.35',
    }),
    svgElement('path', {
      d: 'M7.1 4.65Q9 3.8 10.9 4.65',
      fill: 'none', stroke: '#fff1c8', 'stroke-linecap': 'round',
    }),
    svgElement('circle', { cx: '4.85', cy: '9.35', r: '.62', fill: cheek }),
    svgElement('circle', { cx: '13.15', cy: '9.35', r: '.62', fill: cheek }),
    svgElement('path', {
      d: 'M6.4 6.85v.65 M11.6 6.85v.65 ' + mouth,
      fill: 'none', stroke: '#493648', 'stroke-width': '1.35',
      'stroke-linecap': 'round',
    }),
  );
  return icon;
}

function drawMood(button, person) {
  const mood = Object.hasOwn(moodIconArt, person.mood) ? person.mood : 'neutral';
  if (button.dataset.mood !== mood) {
    button.dataset.mood = mood;
    button.replaceChildren(moodIcon(mood));
  }
  const label = person.cheeredUntil ? 'Feeling better after a check-in' : moodIconArt[mood].label;
  button.title = 'View performance · ' + label;
  button.setAttribute('aria-label', 'View performance for ' + person.name + ' · ' + label);
}

const average = p => p.reviewCount > 0 && Number.isFinite(p.usefulness) ? p.usefulness / p.reviewCount : null;
const shown = value => value == null ? '—' : value.toFixed(2);

function performanceDetails(person, roster) {
  const ownAverage = average(person);
  const peerMean = person.peerAverage;
  const body = element('div', '', 'performance-details');
  const stats = element('dl', '', 'performance-stats');
  const addStat = (label, value) => {
    const item = element('div');
    item.append(element('dt', label), element('dd', value));
    stats.append(item);
  };
  addStat('Score', person.usefulness ?? 0);
  addStat('Reviews', person.reviewCount ?? 0);
  addStat('Pts / review', shown(ownAverage));

  const comparison = element('p', '', 'performance-gap');
  if (ownAverage == null) comparison.textContent = 'Waiting for the first graded review.';
  else if (peerMean == null) comparison.textContent = 'No coworkers have been reviewed yet.';
  else {
    const gap = ownAverage - peerMean;
    const label = Math.abs(gap) < .005 ? 'Level with' : shown(Math.abs(gap)) + (gap > 0 ? ' above' : ' below');
    comparison.append(element('strong', label), ' the coworker average of ' + shown(peerMean) + '.');
  }
  body.append(stats, comparison);
  if (person.cheeredUntil) {
    body.append(element('p', 'Feeling better after a chat with Codex. The score stays the same.', 'performance-verdict'));
  }
  if (person.lastVerdict?.text) {
    body.append(element('p', 'Last grade · ' + person.lastVerdict.text, 'performance-verdict'));
  }
  if (person.checkInCount) {
    body.append(element('p', 'Performance check-ins · ' + person.checkInCount, 'performance-verdict'));
  }

  const headings = element('h3', '', 'performance-heading');
  headings.append(element('span', 'Team'), element('span', 'Reviews'), element('span', 'Pts / review'));
  const list = element('ul', '', 'performance-peers');
  const sorted = [...roster].sort((a, b) => (average(b) ?? -Infinity) - (average(a) ?? -Infinity));
  for (const peer of sorted) {
    const row = element('li');
    if (peer.id === person.id) row.className = 'performance-selected';
    const name = element('span');
    name.append(headshot(peer), element('b', peer.name));
    row.append(name, element('span', peer.reviewCount ?? 0), element('strong', shown(average(peer))));
    list.append(row);
  }
  body.append(headings, list);
  return body;
}

function warningText(value, fallback) {
  return typeof value === 'string' && value.trim() ? value : fallback;
}

export class CrewCards {
  constructor(grid, { openDesk, floor } = {}) {
    this.grid = grid;
    this.openDesk = openDesk;
    this.cards = new Map();
    this.screenSize = new ResizeObserver(entries => {
      for (const { target } of entries) followPreview(target);
    });
    this.grid.parentElement.hidden = true;
    if (floor) {
      this.floor = floor;
      this.wrap = matchMedia('(min-width: 1150px)');
      this.wrap.addEventListener('change', () => this.layout());
    }
  }

  create(person) {
    const card = element('article', '', 'crew-card');
    if (person.id === 'codex') card.classList.add('crew-codex');
    const header = element('div', '', 'crew-heading');
    const identity = element('div', '', 'crew-identity');
    const heading = element('h3');
    const name = element('span', '', 'crew-name');
    const warning = element('button', '!', 'crew-warning');
    warning.type = 'button';
    warning.hidden = true;
    warning.title = 'Read performance warning';
    warning.setAttribute('aria-label', warning.title + ' for ' + person.name);
    warning.setAttribute('aria-haspopup', 'dialog');
    warning.addEventListener('click', () => this.openNote(person.id, 'warning'));
    heading.append(name, warning);
    const role = element('p');
    identity.append(heading, role);
    header.append(headshot(person), identity);
    const total = element('span', '', 'token-total');
    const score = person.id !== 'codex' ? element('button', '', 'crew-score') : null;
    if (score) {
      score.type = 'button';
      score.setAttribute('aria-haspopup', 'dialog');
      score.addEventListener('click', () => this.openNote(person.id, 'score'));
      header.append(score);
    }
    const rate = this.openDesk ? element('span', '', 'crew-rate') : null;
    if (rate) header.append(rate);
    const bezel = element('div', '', 'crew-monitor');
    const screenHeader = element('div', '', 'crew-screen-header');
    const screenType = element('span');
    const light = element('span', '', 'crew-power');
    light.setAttribute('aria-hidden', 'true');
    screenHeader.append(screenType, total, light);
    const surface = element('div', '', 'crew-screen');
    this.screenSize.observe(surface);
    bezel.append(screenHeader, surface);
    const foot = element('div', '', 'crew-foot');
    const current = element('span', '', 'crew-action');
    const thought = element('span', '', 'crew-thought');
    const paper = element('span', '▧', 'crew-paper');
    paper.title = 'Printout on desk';
    paper.setAttribute('aria-label', 'Printout on desk');
    foot.append(current, thought, paper);
    if (this.openDesk) {
      const open = element('button', '↗', 'crew-open');
      open.type = 'button';
      open.dataset.id = person.id;
      open.title = person.id === 'codex' ? 'Open Codex’s desk' : 'Open desk';
      open.setAttribute('aria-label', person.id === 'codex' ? open.title : `Open ${person.name}’s desk and work`);
      open.addEventListener('click', () => this.openDesk(person.id, open));
      bezel.append(open);
    }
    const task = element('p', '', 'crew-task');
    const caption = element('div', '', 'crew-caption');
    caption.append(foot, task);
    card.append(header, bezel, caption);
    return { card, name, warning, score, role, rate, total, surface, screenType, current, thought, paper, task, lastPreview: undefined };
  }

  update(node, person, motion) {
    node.total.hidden = person.tokens == null;
    if (!node.total.hidden) {
      node.total.textContent = tokenFormat.format(person.tokens) + ' tokens';
      node.total.title = person.tokens.toLocaleString('en') + ' tokens';
      node.total.setAttribute('aria-label', node.total.title);
    }
    node.warning.hidden = !person.warning;
    node.warning.setAttribute('aria-label', node.warning.title + ' for ' + person.name);
    if (node.score) drawMood(node.score, person);
    node.name.textContent = person.name;
    node.name.title = person.name;
    node.role.textContent = person.role;
    node.role.title = person.role;
    if (node.rate) priceBadge(person, node.rate, motion?.payFor(person.id));
    if (node.rate) node.rate.hidden = !person.tier;
    node.card.style.setProperty('--typing-rate', workSpeed(person.pace));
    node.task.textContent = person.id === 'codex' ? '' : person.task || '';
    node.task.hidden = !node.task.textContent;
    node.task.title = node.task.textContent;
    node.paper.hidden = !person.printed;
    this.screen(node, person, motion);
  }

  screen(node, person, motion) {
    const display = person.id === 'codex' ? meetingSlide(motion) ?? person.preview : person.preview;
    const heading = display?.title || kinds[display?.kind] || 'Workstation';
    if (node.screenType.textContent !== heading) node.screenType.textContent = heading;
    node.screenType.title = heading;
    renderPreview(node, person, motion, display);
  }

  // Warnings and scorecards share one dialog, with the same keyboard and focus behavior.
  openNote(id, kind) {
    const trigger = this.cards.get(id)?.[kind];
    if (this.refreshNote || !trigger?.isConnected || trigger.hidden) return;
    const scores = kind === 'score';
    const dialog = element('dialog', '', 'crew-note');
    const header = element('div', '', 'crew-note-head');
    const mark = element('span', scores ? '' : '!', scores ? 'crew-note-face' : 'crew-note-mark');
    mark.setAttribute('aria-hidden', 'true');
    const title = element('h2');
    const subtitle = element('p');
    const heading = element('div');
    heading.append(title, subtitle);
    const close = element('button', '×', 'crew-note-close');
    close.type = 'button';
    close.autofocus = true;
    close.setAttribute('aria-label', scores ? 'Close performance details' : 'Close warning note');
    header.append(mark, heading, close);
    const content = element('div');
    dialog.append(header, content);

    let lastKey;
    const refresh = () => {
      const node = this.cards.get(id);
      if (node?.[kind] !== trigger || !trigger.isConnected || trigger.hidden) {
        dialog.close();
        return;
      }
      const person = node.person;
      const warning = person.warning ?? {};
      const roster = [...this.cards.values()].map(item => item.person).filter(p => p.id !== 'codex');
      const key = JSON.stringify(scores
        ? [this.reviewError, roster.map(p => [p.id, p.name, p.mood, p.cheeredUntil, p.usefulness, p.reviewCount, p.peerAverage, p.lastVerdict, p.checkInCount])]
        : [person.name, warning]);
      if (key === lastKey) return;
      lastKey = key;
      if (scores) {
        mark.replaceChildren(moodIcon(person.mood));
        title.textContent = person.name;
        subtitle.textContent = 'Performance · Graded reviews only';
        dialog.setAttribute('aria-label', 'Performance for ' + person.name);
        content.replaceChildren(this.reviewError
          ? element('p', this.reviewError, 'performance-details')
          : performanceDetails(person, roster));
      } else {
        title.textContent = warning.level === 'final_warning' ? 'Final warning' : 'Performance warning';
        dialog.setAttribute('aria-label', title.textContent + ' for ' + person.name);
        subtitle.textContent = person.name + (warning.corrected ? ' · Corrected' : '');
        const details = element('dl', '', 'crew-warning-note-details');
        details.append(element('dt', 'Why'), element('dd', warningText(warning.reason, 'No reason recorded.')),
          element('dt', warning.corrected ? 'Requested fix · verified' : 'What to fix'),
          element('dd', warningText(warning.nextStep, 'No next step recorded.')));
        content.replaceChildren(details);
      }
    };

    const onBackdrop = event => {
      if (event.target !== dialog) return false;
      const { left, top, right, bottom } = dialog.getBoundingClientRect();
      return event.clientX < left || event.clientX >= right ||
        event.clientY < top || event.clientY >= bottom;
    };
    let beganOutside = false;
    dialog.addEventListener('pointerdown', event => { beganOutside = onBackdrop(event); });
    dialog.addEventListener('pointercancel', () => { beganOutside = false; });
    dialog.addEventListener('click', event => {
      if (beganOutside && onBackdrop(event)) dialog.close();
      beganOutside = false;
    });
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      this.refreshNote = null;
      dialog.remove();
      if (this.cards.get(id)?.[kind] === trigger && trigger.isConnected && !trigger.hidden) {
        trigger.focus({ preventScroll: true });
        return;
      }
      const card = this.cards.get(id)?.card ?? this.grid.firstElementChild;
      if (card?.isConnected && !this.grid.parentElement.hidden) {
        card.tabIndex = -1;
        card.focus({ preventScroll: true });
      }
    }, { once: true });

    document.body.append(dialog);
    refresh();
    dialog.showModal();
    this.refreshNote = refresh;
  }

  sync(people, motion, reviewError) {
    this.reviewError = reviewError;
    const ids = new Set(people.map(person => person.id));
    for (const [id, node] of this.cards) {
      if (ids.has(id)) continue;
      clearPreview(node);
      this.screenSize.unobserve(node.surface);
      node.card.remove();
      this.cards.delete(id);
    }
    for (const [index, person] of people.entries()) {
      if (!this.cards.has(person.id)) this.cards.set(person.id, this.create(person));
      const node = this.cards.get(person.id);
      if (this.grid.children[index] !== node.card) this.grid.insertBefore(node.card, this.grid.children[index] ?? null);
      this.update(node, person, motion);
      this.describe(node, cardActor(person, node.motion), node.speaking, motion?.deployment);
    }
    this.grid.parentElement.hidden = !people.length;
    this.refreshNote?.();
    this.layout();
  }

  layout() {
    if (!this.floor || !this.grid.firstElementChild) return;
    const cards = [...this.grid.children];
    const paired = cards.length === 1 ? 1 : cards.length - cards.length % 2;
    const alongside = this.wrap.matches ? Math.min(4, paired) : 0;
    cards.forEach((card, index) => {
      if (index < alongside) {
        card.dataset.side = index % 2 === 0 ? 'left' : 'right';
        card.style.setProperty('--card-column', index % 2 === 0 ? 1 : 5);
        card.style.setProperty('--card-row', index < alongside - 2 ? 1 : 2);
        card.classList.remove('crew-center-shift');
      } else {
        delete card.dataset.side;
        const bottom = index - alongside;
        const row = Math.floor(bottom / 5);
        const count = Math.min(5, cards.length - alongside - row * 5);
        card.style.setProperty('--card-column', bottom % 5 + 1 + Math.floor((5 - count) / 2));
        card.style.setProperty('--card-row', row + 3);
        card.classList.toggle('crew-center-shift', count % 2 === 0);
      }
    });
  }

  describe(node, actor, speaking = node.speaking, deployment) {
    node.actor = actor;
    node.speaking = speaking;
    const trip = deployment?.employeeId === node.person.id ? deployment : null;
    const transfer = node.motion?.transfer;
    const sending = transfer?.fromId === node.person.id && transfer.phase !== 'return';
    const receiving = transfer?.toId === node.person.id && transfer.phase === 'pass';
    const message = transfer?.source === 'message';
    const label = sending ? (message ? 'Message to ' : 'Folder to ') + node.motion.actors.get(transfer.toId).person.name
      : receiving ? (message ? 'Message from ' : 'Folder from ') + node.motion.actors.get(transfer.fromId).person.name
      : trip?.phase === 'deploy' ? `Deploying · ${Math.floor(trip.progress * 100)}%`
      : trip ? deploymentLabels[trip.phase] ?? 'Deploying'
      : node.person.id === 'codex' && actor?.action === 'review' && actor.path.length ? 'Walking to review' : action(node.person, actor);
    const working = ['working', 'revising'].includes(node.person.status);
    const fullAction = working && node.person.task ? `${label} · ${node.person.task}` : label;
    if (node.current.textContent !== label) node.current.textContent = label;
    if (node.current.title !== fullAction) node.current.title = fullAction;
    const thought = speaking || sending || receiving ? '' : actor?.thought ?? '';
    if (node.thought.textContent !== thought) node.thought.textContent = thought;
    node.thought.hidden = !thought;
    const seated = isAtOwnDesk(node.person, node.motion);
    const busy = String(working && seated);
    if (node.card.dataset.busy !== busy) node.card.dataset.busy = busy;
    node.card.dataset.state = trip || sending || receiving || actor?.action === 'meeting-seated' ? 'working' : node.person.status;
  }

  motion(motion) {
    for (const [id, node] of this.cards) {
      if (id === 'codex' && (motion.meeting || node.surface.dataset.kind === 'slides')) this.screen(node, node.person, motion);
      else trackMotion(node, motion);
      if (node.rate) priceBadge(node.person, node.rate, motion.payFor(id));
      this.describe(node, cardActor(node.person, motion),
        motion.paySpeech?.id === id || motion.speech.active.has(id) || motion.coffeeSpeech?.id === id || motion.breakSpeech?.id === id,
        motion.deployment);
    }
  }
}
