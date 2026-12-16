import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { avatarSeed, personality } from './viewer/game-model.mjs';

const grades = {
  excellent: [2, 'Nailed it!', 'Good work!!'],
  adequate: [1, 'Does the job.', 'Seems to do the job.'],
  changes: [0, 'This needs changes.', 'Give it another pass.'],
  bad: [-1, 'This is absolute trash.', 'Well, that’s dogshit.'],
};
const replies = {
  coffee: ['One espresso, one more pass.', 'Even my coffee took notes.'],
  dry: ['Well, that’s going on the list.', 'A thrilling new checklist.'],
  precise: ['I’ll check each detail.', 'One more verification step.'],
  detective: ['I’ll trace it to the source.', 'That clue fits the pattern.'],
  snacker: ['A checkpoint before lunch.', 'Crumbs. I’ll double-check.'],
  showman: ['Time for a better second act.', 'Let’s nail the next take.'],
};
const supportReplies = {
  coffee: ['My espresso has more focus than I do.', 'One small step. One small coffee.'],
  dry: ['I may have overachieved at worrying.', 'Fine. I can manage one tiny victory.'],
  precise: ['I keep checking the same detail.', 'I’ll set a clear stopping point.'],
  detective: ['Too many leads. Where do I start?', 'One clue at a time. Got it.'],
  snacker: ['This feels like a lot to chew on.', 'Bite-sized tasks. I like that.'],
  showman: ['Bit of stage fright, honestly.', 'A rehearsal first. Then showtime!'],
};
const quietTime = 30_000;
const cheerDuration = 3 * 60_000;
const supportCooldown = 15 * 60_000;

const hash = value => createHash('sha256').update(value).digest('hex');
const reviewId = agent => hash(JSON.stringify([agent.id, agent.turnId]));
const issue = row => grades[row.grade][0] <= 0;
const note = value => typeof value === 'string' ? value.trim().slice(0, 1000) : '';
const unavailable = 'Local review history is unavailable.';
const validHash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
function validRow(row) {
  return row && validHash(row.employee) && validHash(row.id) && Number.isFinite(row.at) &&
    typeof row.grade === 'string' && Object.hasOwn(grades, row.grade) &&
    (!issue(row) || (note(row.reason) && note(row.nextStep))) &&
    (row.corrected === undefined || row.corrected === true) &&
    (row.checkInAt === undefined || Number.isFinite(row.checkInAt)) &&
    (row.cheeredAt === undefined || Number.isFinite(row.cheeredAt));
}

function stats(agent, rows) {
  const employee = hash(agent.id);
  const history = rows.filter(r => r.employee === employee);
  const last = history.at(-1);
  let warning = null, checkInCount = 0, usefulness = 0;
  for (const row of history) {
    usefulness += grades[row.grade][0];
    if (issue(row)) {
      warning = { level: warning || row.grade === 'bad' ? 'final_warning' : 'warning',
        reason: row.reason, nextStep: row.nextStep, corrected: row.corrected === true };
    }
    if (row.checkInAt !== undefined) {
      warning = null;
      checkInCount++;
    }
  }
  const lastVerdict = last && {
    id: last.id, employeeId: agent.id, type: 'verdict', at: last.at, verdict: last.grade,
    turnId: agent.turnId && last.id === reviewId(agent) ? agent.turnId : null,
    delta: grades[last.grade][0], text: grades[last.grade][1 + avatarSeed(last.id) % 2],
  };
  return { ...agent, usefulness, reviewCount: history.length, checkInCount,
    warning, employment: warning ? 'at_risk' : 'linked', lastVerdict: lastVerdict ?? null };
}

function compare(person, agents, now, lastCheer) {
  const peers = agents.filter(p => p.id !== person.id && p.id !== 'codex' && p.reviewCount);
  const peerAverage = peers.length ? peers.reduce((n, p) => n + p.usefulness / p.reviewCount, 0) / peers.length : null;
  const average = person.reviewCount ? person.usefulness / person.reviewCount : null;
  const diff = (average === null || peerAverage === null) ? 0 : average - peerAverage;
  const tolerance = Number.EPSILON * 8 * Math.max(1, Math.abs(average), Math.abs(peerAverage));
  const performanceMood = diff > .1 + tolerance ? 'happy' : diff < -.1 - tolerance ? 'sad' : 'neutral';
  const until = lastCheer && lastCheer.id === person.lastVerdict?.id ? lastCheer.cheeredAt + cheerDuration : null;
  const cheeredUntil = performanceMood === 'sad' && until > now ? until : null;
  return { ...person, mood: cheeredUntil ? 'happy' : performanceMood, performanceMood, cheeredUntil, peerAverage };
}

function schedule(kind, employeeId, now, lines, comparison) {
  const talkAt = now + 9000;
  return { id: randomUUID(), kind, employeeId, startsAt: now, talkAt, endsAt: talkAt + lines.length * 3400,
    lines, dismiss: false, comparison };
}

function supportMeeting(person, now) {
  const { id, peerAverage } = person;
  const [concern, plan] = supportReplies[personality(person)];
  return schedule('support', id, now, [
    { speaker: 'codex', text: 'How are you feeling about the next task?' },
    { speaker: id, text: concern },
    { speaker: 'codex', text: 'Pick one small step. I’ll check it with you.' },
    { speaker: id, text: plan },
    { speaker: 'codex', text: 'You’ve got this. I’m in your corner.' },
  ], { peerAverage });
}

function warningMeeting(person, agents, rows, now) {
  const { id, warning, reviewCount, usefulness, peerAverage } = person;
  const peerCount = agents.reduce((n, p) => n + (p.id === id || p.id === 'codex' ? 0 : p.reviewCount), 0);
  const employee = hash(id);
  const recent = rows.filter(r => r.employee === employee).slice(-5).filter(r => issue(r) && !r.corrected);
  const badJobs = recent.filter(r => r.grade === 'bad').length;
  const average = usefulness / reviewCount;
  const behind = reviewCount >= 5 && peerCount >= 5 && peerAverage - average >= 1;
  const urgent = badJobs >= 2 || (behind && (badJobs || recent.length >= 2));
  const resolution = warning.corrected ? 'fixed' : 'open';
  const lines = [
    { speaker: 'codex', text: warning.reason },
    { speaker: id, text: replies[personality(person)][(avatarSeed(id) + person.checkInCount) % 2] },
    { speaker: 'codex', text: peerAverage === null ? 'No peer average yet.' :
      'You average ' + average.toFixed(2) + '. Peers average ' + peerAverage.toFixed(2) + '.' },
    { speaker: 'codex', text: warning.corrected ? 'Fix verified. Good recovery!' :
      urgent ? 'We need a closer check next time.' : 'Let’s check the next step.' },
    { speaker: 'codex', text: warning.nextStep },
  ];
  return schedule('warning', id, now, lines, { peerAverage, badJobs, resolution });
}

// The launcher serializes writes through one local process per chat. Persist only
// hashed references, explicit grades, warning notes and completed check-ins.
export class OfficeReviews {
  constructor({ directory, key, now = Date.now }) {
    if (!key || typeof key !== 'string') throw Error('A chat key is required.');
    this.directory = directory;
    this.path = join(directory, hash(key) + '.json');
    this.now = now;
    this.scene = null;
    this.rows = [];
    try {
      if (!lstatSync(directory).isDirectory() || !lstatSync(this.path).isFile()) throw Error();
      const saved = JSON.parse(readFileSync(this.path, 'utf8'));
      if (saved.version !== 1 || !Array.isArray(saved.rows) || !saved.rows.every(validRow)) throw Error();
      this.rows = saved.rows;
    } catch (error) {
      if (error.code !== 'ENOENT') this.unavailable = true;
    }
  }

  save(rows) {
    const temp = this.path + '.' + randomUUID();
    try {
      mkdirSync(this.directory, { recursive: true, mode: 0o700 });
      if (!lstatSync(this.directory).isDirectory()) throw Error();
      writeFileSync(temp, JSON.stringify({ version: 1, rows }), { flag: 'wx', mode: 0o600 });
      renameSync(temp, this.path);
    } catch {
      try { unlinkSync(temp); } catch {}
      throw Error(unavailable);
    }
    this.rows = rows;
    this.scene = null;
    this.quietSince = null;
  }

  grade(state, selector, grade, reason = '', nextStep = '', { corrected = false } = {}) {
    if (this.unavailable) throw Error(unavailable);
    if (typeof grade !== 'string' || !Object.hasOwn(grades, grade)) throw Error('Unknown review grade.');
    const agents = state.agents.filter(a => a.id && a.id !== 'codex');
    const exact = agents.find(a => a.id === selector);
    const matches = exact ? [exact] : agents.filter(a => a.name.toLowerCase() === note(selector).toLowerCase());
    if (matches.length !== 1) throw Error('Choose a unique employee name or ID.');
    const agent = matches[0];
    if (agent.status !== 'complete' || typeof agent.turnId !== 'string' || !agent.turnId) {
      throw Error('Only a completed work turn can be reviewed.');
    }
    const employee = hash(agent.id), id = reviewId(agent);
    const prior = this.rows.find(r => r.id === id);
    if (prior && prior.grade !== grade) throw Error('This work turn already has a different grade.');
    const delta = grades[grade][0];
    if (!prior) {
      let rows = this.rows;
      const row = { employee, id, grade, at: this.now() };
      if (delta <= 0) {
        row.reason = note(reason);
        row.nextStep = note(nextStep);
        if (!row.reason || !row.nextStep) throw Error('Include a reason and a next step.');
      }
      if (corrected) {
        const warning = stats(agent, rows).warning;
        if (corrected !== true || delta <= 0 || !warning || warning.corrected) {
          throw Error('A verified fix requires a positive grade and an open warning.');
        }
        const target = rows.findLast(r => r.employee === employee && issue(r));
        rows = rows.map(r => r === target ? { ...r, corrected: true } : r);
      }
      this.save([...rows, row]);
    }
    const { usefulness, reviewCount } = stats(agent, this.rows);
    return { name: agent.name, grade, delta, usefulness, reviewCount, duplicate: !!prior };
  }

  snapshot(state, { advance = true } = {}) {
    const now = this.now();
    const cheers = new Map(this.rows.filter(row => row.cheeredAt !== undefined).map(row => [row.employee, row]));
    const lastCheer = person => cheers.get(hash(person.id));
    const all = state.agents.map(agent => stats(agent, this.rows));
    const agents = all.map(person => compare(person, all, now, lastCheer(person)));
    const result = () => ({ ...state, agents, checkIn: this.scene, ...(this.unavailable && { reviewError: unavailable }) });
    if (!advance || this.unavailable) return result();
    // An unattended conversation cannot clear a warning. Restart the scene
    // after a suspended tab, network outage or a missing viewer.
    if (now - this.lastAdvance > 8000) {
      this.scene = null;
      this.quietSince = null;
    }
    this.lastAdvance = now;
    const free = !state.active && !state.meeting && !state.reviewVisit;
    const idle = p => p.status !== 'working' && !p.printed && !p.handoff;
    const warning = p => p.warning && free && idle(p) && now >= this.rows.at(-1).at + 20_000;

    // Let real work and warnings go first. Include turn identities so even a
    // short assignment between two polls interrupts an informal conversation.
    const turns = JSON.stringify([state.turnId, ...agents.map(p => [p.id, p.turnId]).sort()]);
    const quiet = free && agents.every(p => idle(p) && !p.warning);
    if (!quiet || this.turns !== turns) {
      this.quietSince = null;
      if (this.scene?.kind === 'support') this.scene = null;
    }
    this.turns = turns;
    if (quiet) this.quietSince ??= now;
    const lastVisit = p => lastCheer(p)?.cheeredAt ?? -supportCooldown;
    const support = p => p.id !== 'codex' && p.mood === 'sad' && ['idle', 'complete'].includes(p.status) &&
      now - lastVisit(p) >= supportCooldown;
    if (!this.scene) {
      const flagged = agents.find(warning);
      if (flagged) this.scene = warningMeeting(flagged, agents, this.rows, now);
      else if (quiet && now - this.quietSince >= quietTime) {
        const guest = agents.filter(support).sort((a, b) => lastVisit(a) - lastVisit(b))[0];
        if (guest) this.scene = supportMeeting(guest, now);
      }
      return result();
    }

    const formal = this.scene.kind === 'warning';
    const person = agents.find(p => p.id === this.scene.employeeId);
    if (!person || !(formal ? warning(person) : support(person))) this.scene = null;
    else if (now >= this.scene.endsAt) {
      const employee = hash(person.id);
      const row = this.rows.findLast(r => r.employee === employee);
      // Mood is temporary. Keep the existing grade and formal check-in count
      // intact, even when the viewer restarts during a cooldown.
      const updated = { ...row, ...(formal && { checkInAt: now }),
        ...(person.performanceMood === 'sad' && { cheeredAt: now }) };
      try {
        this.save(this.rows.map(r => r === row ? updated : r));
      } catch {
        this.scene = null;
        this.quietSince = null;
        return { ...state, agents, checkIn: null, reviewError: unavailable };
      }
      return this.snapshot(state);
    }
    return result();
  }
}
