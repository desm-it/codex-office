import { onboardingTravel, paceLevel, printTravel, reviewTravel, reviewedDeployment, transferLifetime } from './game-model.mjs';
import { isVerdict } from './speech.mjs';

const text = (value, limit = 400) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const tokens = number => Number.isSafeInteger(number) && number >= 0 ? number : null;
const working = person => person.status === 'working';
const validId = id => typeof id === 'string' && /^[a-zA-Z0-9._:-]{1,128}$/.test(id);
const fresh = (event, now) => validId(event?.id) && Number.isFinite(event.at) &&
  event.at >= now - transferLifetime && event.at <= now + 5000;
const seated = person => Number.isInteger(person?.seat) && ['working', 'complete'].includes(person.result);
const caption = (value, limit = 62) => {
  const line = text(value).replace(/\s+/g, ' ');
  return line.length > limit ? line.slice(0, limit - 1).trimEnd() + '…' : line;
};

function handoffs(events, people, now) {
  const accepted = new Map();
  for (const event of Array.isArray(events) ? events : []) {
    if (!fresh(event, now) || accepted.has(event.id)) continue;
    const { id, fromId, toId, kind, at, source, fromTurnId, toTurnId } = event;
    const sender = people.get(fromId), recipient = people.get(toId);
    if (fromId === toId || !seated(sender) || !seated(recipient)) continue;
    if ((fromTurnId != null && fromTurnId !== sender.turnId) ||
        (toTurnId != null && toTurnId !== recipient.turnId)) continue;
    if (source === 'handoff') {
      if (!fromTurnId || !toTurnId || !['code', 'design', 'report'].includes(kind)) continue;
    } else if (source !== 'message' || kind !== 'report' ||
        sender.startedAt > at || recipient.startedAt > at) continue;
    const label = source === 'handoff' && caption(event.label, 100);
    accepted.set(id, { id, fromId, toId, kind, at, source, ...(label && { label }),
      ...(fromTurnId && { fromTurnId }), ...(toTurnId && { toTurnId }) });
  }
  return [...accepted.values()];
}

// The backend supplies real participant IDs for this parent turn. A slide
// describes a recorded assignment, never an invented quote or tool transcript.
function kickoffSlides(batch, participants, demo) {
  const lines = [{ actorId: 'codex', text: batch.title }];
  const task = p => (demo || p.assignmentId) && p.task ? p.task : p.role;
  for (let i = 0; i < participants.length; i += batch.groupSize) {
    const group = participants.slice(i, i + batch.groupSize);
    const [first] = group;
    if (group.length === 1) {
      const description = task(first);
      const role = first.role === description ? '' : caption(first.role, 20) + ' · ';
      lines.push({ actorId: first.id, text: caption(role + description) });
    } else {
      const summary = group.map(p => caption(caption(p.name, 12) + ' · ' + task(p), 29)).join(' / ');
      lines.push({ actorId: first.id, actorIds: group.map(p => p.id), text: summary });
    }
  }
  return { id: batch.id, at: batch.at, title: batch.title, kind: 'brainstorm', live: false,
    attendees: participants.map(p => p.id), lines };
}

// Public summaries are a separate channel from private message receipts.
// Reject the whole deck if a contributor is no longer on this assignment.
function discussions(state, people, now) {
  const decks = new Map();
  for (const event of Array.isArray(state.meetings) ? state.meetings : []) {
    if (!fresh(event, now) || decks.has(event.id) || !validId(event.turnId) ||
        event.turnId !== state.turnId || event.id === event.turnId ||
        !['brainstorm', 'general'].includes(event.kind)) continue;
    const { id, turnId, at, kind, attendees } = event;
    if (!Array.isArray(attendees) || attendees.length < 2 || attendees.length > 8 ||
        new Set(attendees).size !== attendees.length ||
        !attendees.every(guest => seated(people.get(guest)) &&
          (!Array.isArray(state.assignments) || state.assignments.includes(guest)))) continue;
    const title = caption(event.title), decision = caption(event.decision);
    if (!title || !decision || !Array.isArray(event.lines) || event.lines.length < 2 || event.lines.length > 12) continue;
    const summaries = event.lines.map(line => ({ actorId:line?.actorId, text:caption(line?.text) }));
    if (summaries.some(line => !line.text || (line.actorId !== 'codex' && !attendees.includes(line.actorId))) ||
        !attendees.every(guest => summaries.some(line => line.actorId === guest))) continue;
    const lines = [{ actorId:'codex', text:title }, ...summaries, { actorId:'codex', text:decision, decision:true }];
    decks.set(id, { id, turnId, at, kind, title, attendees, lines });
  }
  return [...decks.values()].sort((a, b) => a.at - b.at);
}

// Never turn an arbitrary path, URL, or markup from a conversation into media.
const previewKinds = { code: 'Editor', terminal: 'Terminal', text: 'Notes', image: 'Image preview' };
function testSummary(value) {
  const { status, total, passed, failed, skipped } = value;
  if (status === 'running') return { status };
  if (!['passed', 'failed', 'incomplete'].includes(status)) return null;
  const valid = [total, passed, failed, skipped].every(n => Number.isSafeInteger(n) && n >= 0)
    && total === passed + failed + skipped;
  if (status === 'passed' && (!valid || !passed || failed)) return null;
  return { status, ...(valid && { total, passed, failed, skipped }) };
}
export const isPreviewSource = src => typeof src === 'string' && /^\.\/preview\/[a-zA-Z0-9_-]{1,160}$/.test(src);
function preview(value) {
  if (typeof value?.kind !== 'string' || !Object.hasOwn(previewKinds, value.kind)) return null;
  const { kind, sequence, src } = value;
  const title = text(value.title, 120) || previewKinds[kind];
  const key = Number.isSafeInteger(sequence) ? sequence : text(sequence, 160);
  if (kind === 'image') {
    if (!isPreviewSource(src)) return null;
    return { kind, title, sequence: key, src };
  }
  if (typeof value.content !== 'string' || !value.content.trim()) return null;
  const mode = value.mode === 'read' || (kind === 'text' && value.mode !== 'write') ? 'read' : 'write';
  const content = mode === 'read' ? value.content.slice(0, 8000) : value.content.slice(-8000);
  const added = Number.isSafeInteger(value.added) && value.added > 0 && value.added <= content.length;
  const qa = kind === 'terminal' && value.qa && testSummary(value.qa);
  return { kind, title, sequence: key, mode, content, ...(added && { added: value.added }), ...(qa && { qa }) };
}

function normalize(agent) {
  const role = text(agent.role, 60) || 'Subagent';
  const task = text(agent.task, 2000);
  const detail = text(agent.detail, 8000);
  const tier = ['luna', 'terra', 'sol', 'astra'].includes(agent.tier) ? agent.tier : null;
  const status = ['working', 'complete', 'failed'].includes(agent.status) ? agent.status : 'idle';
  const kind = !detail ? 'task' : /^\$ |^> |^✓/m.test(detail) ? 'terminal'
    : /[{};]|\b(function|export|import|const|def|class)\b/.test(detail) ? 'code' : 'text';
  return {
    id: agent.id, name: text(agent.name, 50) || 'Agent', role, task, detail, tier, tokens: tokens(agent.tokens),
    pace: tier ? paceLevel(tier) : 2, employment: agent.warning ? 'at_risk' : 'linked', native: true,
    turnId: agent.turnId, assignmentId: agent.assignmentId, startedAt: agent.startedAt,
    lastVerdict: agent.lastVerdict, warning: agent.warning, usefulness: agent.usefulness, reviewCount: agent.reviewCount,
    peerAverage: agent.peerAverage, mood: agent.mood, checkInCount: agent.checkInCount,
    performanceMood: agent.performanceMood, cheeredUntil: Number.isFinite(agent.cheeredUntil) ? agent.cheeredUntil : null,
    status: status === 'working' ? 'working' : 'idle', result: status,
    preview: preview(agent.preview) ?? {
      kind, content: detail || task || 'Waiting for an assignment.',
      title: status === 'failed' ? 'Needs attention' : status === 'complete' ? 'Result' :
        ({ terminal: 'Terminal', code: 'Editor', text: 'Activity', task: 'Assignment' })[kind],
    },
  };
}

// The printer and desk visit have their own clock. A checkmark requires a
// matching grade, even after the animation has ended or the tab reopens.
function taskState(person) {
  if (person.result === 'working') return 'active';
  if (person.result === 'failed') return 'attention';
  if (person.result !== 'complete') return 'queued';
  const grade = person.lastVerdict;
  if (!person.turnId || grade?.turnId !== person.turnId || grade.employeeId !== person.id ||
      !isVerdict(grade.verdict)) return 'review';
  return ['excellent', 'adequate'].includes(grade.verdict) ? 'done' : 'attention';
}

// Deliveries are visual acknowledgements of a real completion. They never assign
// a grade, approve the result, run another agent, or deploy code.
export class FloorFeed {
  constructor() {
    this.people = new Map();
    this.deliveries = new Map();
    this.printerFree = 0;
    this.arrivalFree = 0;
    this.reviewing = null;
  }

  kickoff(state, people, now, activity) {
    const event = state.kickoff;
    if (!state.active || !fresh(event, now) || event.id !== state.turnId || !Array.isArray(event.participants)) {
      this.batch = null;
      return null;
    }
    const guests = [...new Set(event.participants)].map(id => people.get(id)).filter(seated);
    if (guests.length < 2) {
      this.batch = null;
      return null;
    }
    if (this.batch?.id !== event.id) {
      this.batch = { id: event.id, at: event.at, ready: now + 2500, title: caption(state.task || state.project) };
    }
    const batch = this.batch;
    // Let late labels replace role-only slides, but keep the opening task
    // steady when Codex posts unrelated progress during the discussion.
    batch.title = caption(event.title) || batch.title;
    if (now < batch.ready) {
      for (let i = activity.length - 1; i >= 0; i--) {
        const brief = activity[i];
        if (brief.type === 'reassign' && guests.some(p => p.id === brief.employeeId)) activity.splice(i, 1);
      }
      return null;
    }
    batch.groupSize ??= guests.length > 4 ? 2 : 1;
    return kickoffSlides(batch, guests, state.session === 'demo');
  }

  deliver(person, now) {
    const { id, seat } = person;
    const travel = Math.ceil(printTravel(seat, person.pace));
    const leaveAt = Math.max(now, this.printerFree, person.arrival?.until ?? 0);
    const printAt = leaveAt + travel;
    const carryAt = printAt + 1100;
    const deskAt = carryAt + travel;
    this.printerFree = carryAt + 320;
    const handoff = { id: id + '-' + now, kind: person.preview.kind, leaveAt, printAt, carryAt, deskAt };
    this.deliveries.set(id, { handoff, seat, turnId: person.turnId });
  }

  // A grade can arrive before printing, during the desk visit or long after
  // collection. A later grade calls Codex back without printing a second copy.
  grade(person, now) {
    const grade = person.lastVerdict;
    if (!grade?.id || !isVerdict(grade.verdict) || grade.turnId !== person.turnId ||
        grade.employeeId !== person.id) return;
    const job = this.deliveries.get(person.id) ?? { seat: person.seat, turnId: person.turnId };
    job.verdict = grade;
    if (job.visit) job.endsAt = Math.max(job.visit.arrivesAt, now) + 4300;
    this.deliveries.set(person.id, job);
  }

  // Start the walk on a visible poll. A fixed wall-clock schedule can skip
  // the entire walk between two polls, especially on the nearest desks.
  review(person, now, activity, say) {
    const { id, seat } = person;
    const job = this.deliveries.get(id);
    if (!job) return;
    const { handoff, verdict } = job;
    if (handoff && now < handoff.deskAt) {
      person.status = 'handoff';
      person.handoff = handoff;
      if (now >= handoff.leaveAt) say(id, 'printing', handoff.leaveAt);
      return;
    }
    if (handoff) person.printed = { id: handoff.id, kind: handoff.kind, at: handoff.deskAt };
    person.status = 'queued_review';
    if (this.reviewing && this.reviewing !== job) return;
    if (!job.visit) {
      this.reviewing = job;
      const arrivesAt = now + Math.ceil(reviewTravel(seat)) + 450;
      job.visit = { employeeId: id, seat, startsAt: now, arrivesAt };
      job.endsAt = arrivesAt + (verdict ? 4300 : 2100);
    }
    const reviewing = now >= job.visit.arrivesAt;
    person.status = reviewing ? 'reviewing' : 'approaching';
    if (reviewing && verdict && !job.spoken) {
      activity.push({ ...verdict, type: 'verdict', at: now });
      job.spoken = true;
      job.endsAt = now + 3800;
    } else if (reviewing && !verdict) say('codex', 'review', job.visit.arrivesAt);
    return { ...job.visit, reviewing };
  }

  read(state, now = Date.now()) {
    if (!Array.isArray(state?.agents) || !state.session) throw new Error('Invalid office state');
    if (this.session && this.session !== state.session) throw new Error('This office belongs to another chat');
    const first = !this.session;
    this.session = state.session;
    this.openedAt ??= now;
    const records = new Map();
    for (const agent of state.agents) {
      if (typeof agent?.id === 'string' && agent.id && agent.id !== 'codex') records.set(agent.id, normalize(agent));
    }
    const next = new Map();
    const available = new Set([0, 1, 2, 3, 4, 5, 6, 7]);
    const ordered = [...records.values()].sort((a, b) => Number(working(b)) - Number(working(a)));
    for (const person of ordered.slice(0, 8)) {
      const seat = this.people.get(person.id)?.seat;
      if (available.delete(seat)) person.seat = seat;
    }
    const speech = [], activity = [];
    let reviewVisit;
    const say = (actorId, cue, at) => speech.push({ id: actorId + cue + at, actorId, cue, at });
    for (const [id, job] of this.deliveries) {
      const current = records.get(id);
      if (current?.result !== 'complete' || current.turnId !== job.turnId || current.seat !== job.seat || now >= job.endsAt) {
        this.deliveries.delete(id);
        if (this.reviewing === job) this.reviewing = null;
      }
    }
    for (const person of ordered) {
      const { id } = person;
      const before = this.people.get(id);
      if (person.seat === undefined && available.size) {
        person.seat = available.values().next().value;
        available.delete(person.seat);
      }
      if (Number.isInteger(person.seat)) {
        const newSeat = !Number.isInteger(before?.seat);
        const turnChanged = person.turnId && person.turnId !== before?.turnId;
        // The first label often follows its native start by several polls.
        // Changing that label later is a new brief. Activity text is not.
        const assigned = person.assignmentId && person.assignmentId !== before?.assignmentId &&
          (before?.assignmentId || !before?.turnId);
        const stale = !before && person.startedAt < this.openedAt && person.result !== 'working';
        if (newSeat && !first && !stale) {
          this.arrivalFree = Math.max(now, this.arrivalFree) + Math.ceil(onboardingTravel(person.seat));
          person.arrival = { key: id + now, until: this.arrivalFree };
        } else if (before?.arrival?.until > now) person.arrival = before.arrival;
        if (working(person) && !person.arrival && (first ? person.turnId || person.assignmentId :
            before?.result !== 'working' || turnChanged || assigned)) {
          activity.push({ id: 'brief-' + id + '-' + now, employeeId: id, type: 'reassign',
            runId: state.session, at: now });
        }
        if (!first && !stale && person.result === 'complete') {
          if (before?.result !== 'complete' || turnChanged) this.deliver(person, now);
          if (before?.lastVerdict?.id !== person.lastVerdict?.id) this.grade(person, now);
        }
        if (!first && working(person) && before?.detail !== person.detail) say(id, before ? 'progress' : 'work', now);
        reviewVisit = this.review(person, now, activity, say) ?? reviewVisit;
      }
      next.set(id, person);
    }
    this.people = next;
    const meetings = discussions(state, next, now);
    const meeting = this.kickoff(state, next, now, activity);
    // The server retains recent exchanges. Release them alongside the agenda
    // so an immediate peer message cannot take the floor before kickoff.
    const transfers = this.batch && now < this.batch.ready ? [] : handoffs(state.handoffs, next, now);
    // The launcher reports a completed release explicitly. A grade, task
    // completion or terminal message alone is never a deployment signal.
    const report = state.deployment;
    const deployments = [];
    if (reviewedDeployment(next.get(report?.employeeId), report)) {
      const { id, employeeId, turnId, at } = report;
      deployments.push({ id, employeeId, turnId, at });
    }
    const employees = ordered.sort((a, b) => (a.seat ?? 99) - (b.seat ?? 99));
    const active = Boolean(state.active || (!state.checkIn && employees.some(working)));
    const assigned = Array.isArray(state.assignments) ? new Set(state.assignments) : null;
    const tasks = employees.filter(p => !assigned || assigned.has(p.id)).map(p => ({
      title: p.task ? p.name + ' · ' + p.task : p.name, state: taskState(p),
    }));
    const boardState = state.active || tasks.some(t => t.state === 'active') ? 'active'
      : tasks.some(t => t.state === 'attention') ? 'attention'
      : tasks.some(t => t.state === 'review') ? 'review'
      : tasks.length && tasks.every(t => t.state === 'done') ? 'done' : 'queued';
    return {
      serverNow: now, turnId: state.turnId, turnActive: Boolean(state.active),
      activeId: active ? state.session : null, employees, activity, reviewVisit, speech,
      usage: state.usage ?? null, checkIn: state.checkIn ? { ...state.checkIn, dismiss: false } : null,
      deployments, meeting, meetings, transfers, reviewError: state.reviewError,
      preview: preview(state.preview),
      project: text(state.project, 120) || 'Local project', tokens: tokens(state.tokens), detail: text(state.detail, 8000),
      checklist: { title: text(state.task, 2000) || (active ? 'Current assignment' : 'Ready for a task'),
        state: boardState, tasks },
    };
  }
}
