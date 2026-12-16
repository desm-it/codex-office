import { OfficeGame } from './game.mjs';
import { headshot } from './game-art.mjs';
import { CrewCards, codexProfile, renderPreview, clearPreview, meetingSlide } from './crew.mjs';
import { FloorFeed } from './feed.mjs';

const $ = id => document.getElementById(id);
const demo = new URLSearchParams(location.search).has('demo') || location.pathname.includes('/demo/');
const feed = new FloorFeed();
const dialog = $('desk-detail');
const expanded = { surface: $('detail-preview'), expanded: true };
const crew = new CrewCards($('crew-grid'), { openDesk, floor: document.querySelector('.game') });
const game = new OfficeGame({
  map: $('scene'), canvas: $('office-map'), hotspots: $('hotspots'),
  onMotion(motion) {
    crew.motion(motion);
    if (dialog.open && selected === 'codex' &&
        (motion.meetingLine?.index ?? null) !== expanded.slideIndex) updateDesk();
  },
  openDesk,
});
const numbers = new Intl.NumberFormat('en');
const dates = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
let current, selected, trigger, offline;

function connection(mode, label) {
  const status = $('connection');
  if (status.dataset.state === mode) return;
  status.dataset.state = mode;
  status.lastElementChild.textContent = label;
}

function showUsage(usage) {
  const bar = $('usage');
  const percent = usage?.usedPercent;
  bar.hidden = !Number.isFinite(percent) || percent < 0 || percent > 100;
  if (bar.hidden) return;
  const minutes = usage.windowDurationMins;
  const duration = Number.isInteger(minutes) && minutes > 0
    ? minutes % 1440 === 0 ? minutes / 1440 + 'd ' : minutes % 60 === 0 ? minutes / 60 + 'h ' : minutes + 'm '
    : '';
  const reset = new Date(usage.resetsAt * 1000);
  const time = usage.resetsAt > 0 && Number.isFinite(reset.getTime()) ? ' · Resets ' + dates.format(reset) : '';
  $('usage-label').textContent = duration ? duration + 'usage' : 'Usage';
  $('usage-percent').textContent = Math.round(percent) + '%';
  bar.title = Math.round(percent) + '% used' + time;
  const meter = bar.querySelector('meter');
  meter.value = percent;
  meter.setAttribute('aria-valuetext', bar.title);
}

function apply(source, illustration) {
  current = feed.read(source);
  const { employees, project, tokens } = current;
  if (illustration) {
    for (const person of employees) person.preview = illustration.get(person.id) || person.preview;
  }
  const seated = employees.filter(person => Number.isInteger(person.seat));
  $('headcount').textContent = seated.length + '/8';
  $('project').textContent = project;
  $('project').title = project;
  const count = employees.filter(person => person.status === 'working').length;
  const team = employees.length ? employees.length + (employees.length === 1 ? ' agent' : ' agents') : current.activeId ? 'Codex' : 'Ready';
  const summary = [
    count ? count + ' working' : team,
    tokens == null ? '' : numbers.format(tokens) + ' tokens',
  ].filter(Boolean).join(' · ');
  if ($('summary').textContent !== summary) $('summary').textContent = summary;
  showUsage(current.usage);
  game.sync(current, seated);
  crew.sync([codexProfile(current), ...employees], game.motion, current.reviewError);
  if (dialog.open) updateDesk();
}

function element(tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}

function updateDesk() {
  const lead = selected === 'codex';
  const person = lead ? codexProfile(current) : feed.people.get(selected);
  if (!person) return dialog.close();
  const heading = element('h2', person.name);
  heading.id = 'detail-name';
  const info = element('div', '');
  const amount = lead ? current.tokens : person.tokens;
  info.append(heading, element('p', person.role + (amount == null ? '' : ' · ' + numbers.format(amount) + ' tokens')));
  $('detail-identity').replaceChildren(headshot(person), info);
  const display = lead ? meetingSlide(game.motion) ?? current.preview : person.preview;
  expanded.slideIndex = game.motion.meetingLine?.index ?? null;
  const title = display?.slide
    ? (game.motion.meeting.kind === 'general' ? 'Team meeting' : 'Team brainstorm')
    : lead ? current.checklist.title : person.task;
  const label = display?.slide?.index === 0 ? '' : display?.title || '';
  $('detail-assignment').replaceChildren(element('h3', title), element('p', label));
  expanded.surface.hidden = !display;
  if (display) renderPreview(expanded, person, game.motion, display);
  else clearPreview(expanded);
  const content = lead ? current.detail : '';
  $('detail-work').hidden = !content;
  if ($('detail-work').textContent !== content) $('detail-work').textContent = content;
  const tasks = lead ? person.preview.message : '';
  $('detail-tasks').hidden = !tasks;
  if ($('detail-tasks').textContent !== tasks) $('detail-tasks').textContent = tasks;
}

function openDesk(id, source) {
  if (!current) return;
  selected = id;
  trigger = source;
  dialog.showModal();
  updateDesk();
  dialog.querySelector('.detail-scroll').scrollTop = 0;
}
dialog.addEventListener('close', () => {
  clearPreview(expanded);
  trigger?.focus({ preventScroll: true });
});
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
});

async function poll() {
  try {
    const motion = game.motion;
    const busy = document.hidden || feed.deliveries.size || motion.escort || motion.arrivalQueue.length ||
      motion.visit || motion.queue.length || motion.reviewVisit || motion.verdictPending || motion.deployment ||
      motion.meeting || motion.pendingMeeting || motion.transferTask;
    const response = await fetch('./state.json?floor=' + (busy ? 'busy' : 'ready'), {
      cache: 'no-store', signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error('Office unavailable');
    apply(await response.json());
    offline = false;
    connection('connected', 'Connected');
  } catch {
    if (current && !offline) {
      // Preserve the last public result, but never show stale activity as live.
      for (const person of current.employees) {
        person.status = 'idle';
        person.handoff = person.printed = null;
      }
      current.activeId = current.reviewVisit = null;
      current.checklist.state = 'queued';
      game.sync(current, current.employees);
      crew.sync([codexProfile(current), ...current.employees], game.motion, current.reviewError);
      if (dialog.open) updateDesk();
    }
    offline = true;
    showUsage(null);
    connection('offline', 'Reconnecting');
    $('summary').textContent = current ? 'Last known office' : 'Waiting for this chat';
  } finally {
    const active = !offline && !document.hidden && (current?.activeId || feed.deliveries.size);
    setTimeout(poll, active ? 600 : 1000);
  }
}

if (demo) {
  const { example, examplePreview } = await import('./demo.mjs');
  connection('demo', 'Demo');
  const start = Date.now();
  // Keep the original canvases across polls and loops. Only the stage
  // changes, so an open desk and the card always show the same revision.
  const frames = new Map();
  const illustrations = new Map();
  const show = () => {
    const now = Date.now();
    const source = example(now - start, now);
    for (const person of source.agents) {
      if (!Number.isInteger(person.stage)) continue;
      const key = person.id + ':' + person.stage;
      if (!frames.has(key)) frames.set(key, examplePreview(person, person.stage));
      illustrations.set(person.id, frames.get(key));
    }
    apply(source, illustrations);
  };
  show();
  setInterval(show, 800);
} else poll();
