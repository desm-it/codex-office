import { paceLevel, printTravel, reviewTravel } from './game-model.mjs';

const text = (value, limit = 400) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const tokens = number => Number.isSafeInteger(number) && number >= 0 ? number : null;
const working = person => person.status === 'working';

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
    pace: tier ? paceLevel(tier) : 2, employment: 'linked',
    status: status === 'working' ? 'working' : 'idle', result: status,
    preview: {
      kind, content: detail || task || 'Waiting for an assignment.',
      title: status === 'failed' ? 'Needs attention' : status === 'complete' ? 'Result' :
        ({ terminal: 'Terminal', code: 'Editor', text: 'Activity', task: 'Assignment' })[kind],
    },
  };
}

// Deliveries are visual acknowledgements of a real completion. They never assign
// a grade, approve the result, run another agent, or deploy code.
export class FloorFeed {
  constructor() {
    this.people = new Map();
    this.deliveries = new Map();
    this.printerFree = 0;
    this.leadFree = 0;
  }

  deliver(person, now) {
    const { id, seat } = person;
    const travel = Math.ceil(printTravel(seat, person.pace));
    const leaveAt = Math.max(now, this.printerFree);
    const printAt = leaveAt + travel;
    const carryAt = printAt + 950;
    const deskAt = carryAt + travel;
    this.printerFree = carryAt + 320;
    const startsAt = Math.max(deskAt, this.leadFree);
    const fromSeat = startsAt - this.leadFree < 2400 ? this.lastSeat : null;
    const arrivesAt = startsAt + Math.ceil(reviewTravel(seat, fromSeat)) + 300;
    const endsAt = arrivesAt + 2000;
    this.leadFree = endsAt;
    this.lastSeat = seat;
    const handoff = { id: id + '-' + now, kind: person.preview.kind, leaveAt, printAt, carryAt, deskAt };
    this.deliveries.set(id, { handoff, visit: { employeeId: id, seat, startsAt, arrivesAt, fromSeat }, endsAt });
  }

  read(state, now = Date.now()) {
    if (!Array.isArray(state?.agents) || !state.session) throw new Error('Invalid office state');
    if (this.session && this.session !== state.session) throw new Error('This office belongs to another chat');
    const first = !this.session;
    this.session = state.session;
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
    const speech = [];
    let reviewVisit;
    const say = (actorId, cue, at) => speech.push({ id: actorId + cue + at, actorId, cue, at });
    for (const id of this.deliveries.keys()) {
      if (records.get(id)?.result !== 'complete') this.deliveries.delete(id);
    }
    for (const person of ordered) {
      const { id } = person;
      const before = this.people.get(id);
      if (person.seat === undefined && available.size) {
        person.seat = available.values().next().value;
        available.delete(person.seat);
      }
      if (!first && Number.isInteger(person.seat)) {
        if (!Number.isInteger(before?.seat)) person.arrival = { key: id + now };
        if (person.result === 'complete' && before && before.result !== 'complete') this.deliver(person, now);
        if (working(person) && before?.detail !== person.detail) say(id, before ? 'progress' : 'work', now);
      }
      const delivery = this.deliveries.get(id);
      if (delivery && now < delivery.endsAt && delivery.visit.seat === person.seat) {
        const { handoff, visit } = delivery;
        if (now < handoff.deskAt) {
          person.status = 'handoff';
          person.handoff = handoff;
          if (now >= handoff.leaveAt) say(id, 'printing', handoff.leaveAt);
        } else {
          person.printed = { id: handoff.id, kind: handoff.kind, at: handoff.deskAt };
          person.status = 'queued_review';
          if (now >= visit.startsAt) {
            const reviewing = now >= visit.arrivesAt;
            reviewVisit = { ...visit, reviewing };
            person.status = reviewing ? 'reviewing' : 'approaching';
            if (reviewing) say('codex', 'review', visit.arrivesAt);
          }
        }
      } else this.deliveries.delete(id);
      next.set(id, person);
    }
    this.people = next;
    const employees = ordered.sort((a, b) => (a.seat ?? 99) - (b.seat ?? 99));
    const active = Boolean(state.active);
    const tasks = employees.map(p => ({
      title: p.task || p.name,
      state: this.deliveries.has(p.id) ? 'review' : ({ complete: 'done', failed: 'attention', working: 'active' })[p.result] || 'queued',
    }));
    return {
      serverNow: now, activeId: active ? state.session : null, employees, activity: [], reviewVisit, speech,
      project: text(state.project, 120) || 'Local project', tokens: tokens(state.tokens), detail: text(state.detail, 8000),
      checklist: { title: text(state.task, 2000) || (active ? 'Current assignment' : 'Ready for a task'),
        state: active ? 'active' : tasks.some(t => t.state === 'attention') ? 'attention' : tasks.length ? 'done' : 'queued', tasks },
    };
  }
}
