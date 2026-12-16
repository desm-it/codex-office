import { headshot } from './game-art.mjs';
import { atOwnDesk, avatarSeed, codexPace, validPace, workSpeed } from './game-model.mjs';
import { typingFrame, typingPlan, typingText } from './typing.mjs';
const tokenFormat = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const kinds = { code: 'Editor', text: 'Notes', terminal: 'Terminal', task: 'Assignment' };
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
  const working = activeId || linked?.coordinator?.active || snapshot.meeting;
  const status = reviewVisit?.reviewing ? 'reviewing' : working ? 'working' : 'idle';
  const board = checklist ?? { title: snapshot.assignment?.title || (working ? 'Office update' : 'No current task'),
    state: working ? 'active' : 'queued', tasks: [] };
  const message = board.tasks.map(row => marks[row.state] + '  ' + row.title).join('\n');
  return { id: 'codex', name: 'Codex', role: 'Orchestrator', pace: codexPace, status,
    task: '', meeting: snapshot.meeting, preview: { kind: 'dispatch', title: 'Tasks', headline: board.title, message, board } };
}

function taskList(surface, board) {
  const list = element('div', '', 'crew-checklist');
  const rows = board.tasks.slice();
  // Prioritize unfinished work on a small monitor. The open desk shows every row.
  if (rows.length > 5) {
    rows.sort((a, b) => Number(a.state === 'done') - Number(b.state === 'done'));
    const extra = rows.splice(4);
    rows.push({ state: extra[0].state, title: '+' + extra.length + ' more' });
  }
  list.style.setProperty('--rows', rows.length + 1);
  for (const [index, item] of [board, ...rows].entries()) {
    const row = element(index ? 'div' : 'strong');
    row.dataset.state = item.state;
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

function canTypePreview(display) {
  return ['code', 'terminal'].includes(display?.kind) && display.mode !== 'read';
}

function trackMotion(node, motion) {
  if (motion) node.motion = motion;
  if (node.finishTyping && !isAtOwnDesk(node.person, node.motion)) node.finishTyping();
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
  const reading = display.mode === 'read' || display.kind === 'task' || display.kind === 'text';
  const code = display.kind === 'code';
  const terminal = display.kind === 'terminal';
  const busy = ['working', 'revising', 'handoff'].includes(person.status) || (reading && person.status === 'queued');
  const followsTail = !reading;
  const source = display.kind === 'text' ? display.content.replace(/\[([^\]\n]+)\]\(<\/[^>\n]+>\)/g, '$1') : display.content;
  const typed = !reading && (code || terminal) ? typingText(source) : null;
  const content = typed ? typed.fixed + typed.tail.join('') : source.slice(0, 3500);
  pre.classList.toggle('crew-tail', followsTail);
  node.surface.replaceChildren(pre);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const speed = workSpeed(person.pace);
  let frame;
  let previous;
  let elapsed = 0;
  let done = false;
  const fill = () => {
    pre.replaceChildren(code ? sourceLine(content) : content);
    if (followsTail) pre.scrollTop = pre.scrollHeight;
  };
  const atDesk = () => isAtOwnDesk(node.person, node.motion);
  if (!busy || !(reading || code || terminal) || (!reading && (reduce.matches || !atDesk()))) {
    fill();
    return;
  }
  const finish = () => {
    if (done) return;
    done = true;
    cancelAnimationFrame(frame);
    reduce.removeEventListener('change', motionChange);
    node.finishActivity = null;
    if (!reading) {
      node.finishTyping = null;
      fill();
    }
  };
  node.finishActivity = finish;
  if (!reading) node.finishTyping = finish;
  // Replay only the current event. A subsequent event supersedes this one.
  let step;
  if (reading) {
    fill();
    pre.classList.add('crew-reading');
    step = readingMotion(pre, parseFloat(getComputedStyle(pre).lineHeight));
  } else {
    const { fixed, tail } = typed;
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
    if (!pre.isConnected || (!reading && !atDesk())) return finish();
    elapsed += Math.min(80, now - (previous ?? now)) * speed;
    previous = now;
    if (step(elapsed)) finish();
    else frame = requestAnimationFrame(advance);
  }
  function motionChange() {
    cancelAnimationFrame(frame);
    if (reduce.matches) {
      if (!reading) finish();
    } else if (!reading && !atDesk()) {
      finish();
    } else {
      previous = undefined;
      frame = requestAnimationFrame(advance);
    }
  }
  reduce.addEventListener('change', motionChange);
  motionChange();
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
    heading.append(name);
    const role = element('p');
    identity.append(heading, role);
    header.append(headshot(person), identity);
    const total = element('span', '', 'token-total');
    header.append(total);
    const rate = this.openDesk ? element('span', '', 'crew-rate') : null;
    if (rate) header.append(rate);
    const bezel = element('div', '', 'crew-monitor');
    const screenHeader = element('div', '', 'crew-screen-header');
    const screenType = element('span');
    const light = element('span', '', 'crew-power');
    light.setAttribute('aria-hidden', 'true');
    screenHeader.append(screenType, light);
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
    return { card, name, role, rate, total, surface, screenType, current, thought, paper, task, lastPreview: undefined };
  }

  update(node, person, motion) {
    node.total.hidden = person.tokens == null;
    if (!node.total.hidden) {
      node.total.textContent = tokenFormat.format(person.tokens);
      node.total.title = person.tokens.toLocaleString('en') + ' tokens';
      node.total.setAttribute('aria-label', node.total.title);
    }
    node.name.textContent = person.name;
    node.name.title = person.name;
    node.role.textContent = person.role;
    node.role.title = person.role;
    if (node.rate) priceBadge(person, node.rate, motion?.payFor(person.id));
    if (node.rate) node.rate.hidden = !person.tier;
    node.card.style.setProperty('--typing-rate', workSpeed(person.pace));
    node.task.textContent = person.task || '';
    node.task.hidden = !node.task.textContent;
    node.task.title = node.task.textContent;
    node.paper.hidden = !person.printed;
    node.person = person;
    trackMotion(node, motion);
    const display = person.preview;
    const heading = display?.title || kinds[display?.kind] || 'Workstation';
    if (node.screenType.textContent !== heading) node.screenType.textContent = heading;
    node.screenType.title = heading;
    const event = display?.sequence ?? (display?.mode ? display.at : undefined);
    const typing = canTypePreview(display) &&
      ['working', 'revising', 'handoff'].includes(person.status);
    const key = JSON.stringify([display?.kind, display?.title, display?.mode, event, typing, display?.content, display?.headline, display?.message, display?.detail, display?.board]);
    if (key === node.lastPreview) {
      if (!['queued', 'working', 'revising', 'handoff'].includes(person.status)) node.finishActivity?.();
      return;
    }
    node.finishActivity?.();
    node.lastPreview = key;
    node.surface.dataset.kind = display?.kind ?? 'standby';
    if (display?.board) taskList(node.surface, display.board);
    else if (display?.canvas instanceof HTMLCanvasElement) node.surface.replaceChildren(display.canvas);
    else if (display?.content) {
      screenText(node, display, person);
    } else {
      node.surface.replaceChildren(element('p', 'Screen ready', 'crew-standby'));
    }
  }

  sync(people, motion) {
    const ids = new Set(people.map(person => person.id));
    for (const [id, node] of this.cards) {
      if (ids.has(id)) continue;
      node.finishActivity?.();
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
    const label = trip?.phase === 'deploy' ? `Deploying · ${Math.floor(trip.progress * 100)}%`
      : trip ? deploymentLabels[trip.phase] ?? 'Deploying'
      : node.person.id === 'codex' && actor?.action === 'review' && actor.path.length ? 'Walking to review' : action(node.person, actor);
    const working = ['working', 'revising'].includes(node.person.status);
    const fullAction = working && node.person.task ? `${label} · ${node.person.task}` : label;
    if (node.current.textContent !== label) node.current.textContent = label;
    if (node.current.title !== fullAction) node.current.title = fullAction;
    const thought = speaking ? '' : actor?.thought ?? '';
    if (node.thought.textContent !== thought) node.thought.textContent = thought;
    node.thought.hidden = !thought;
    const seated = canTypePreview(node.person.preview) ? isAtOwnDesk(node.person, node.motion) :
      !actor || (!actor.path.length && actor.action === 'desk');
    const busy = String(working && seated);
    if (node.card.dataset.busy !== busy) node.card.dataset.busy = busy;
    node.card.dataset.state = trip ? 'working' : node.person.status;
  }

  motion(motion) {
    for (const [id, node] of this.cards) {
      trackMotion(node, motion);
      if (node.rate) priceBadge(node.person, node.rate, motion.payFor(id));
      this.describe(node, cardActor(node.person, motion),
        motion.paySpeech?.id === id || motion.speech.active.has(id) || motion.coffeeSpeech?.id === id || motion.breakSpeech?.id === id,
        motion.deployment);
    }
  }
}
