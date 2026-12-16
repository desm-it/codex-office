export const verdicts = Object.freeze({
  excellent: { phrase: 'Good work!!', alternate: 'Nailed it!', label: 'First try', delta: 2 },
  adequate: { phrase: 'Does the job.', alternate: 'Seems to do the job.', label: 'Good enough', delta: 1 },
  changes: { phrase: 'This needs changes.', alternate: 'Give it another pass.', label: 'Needs changes', delta: 0 },
  bad: { phrase: 'This is absolute trash.', alternate: 'Well, that’s dogshit.', label: 'Poor work', delta: -1 },
});

export function isVerdict(cue) {
  return typeof cue === 'string' && Object.hasOwn(verdicts, cue);
}

export const speechLines = Object.freeze({
  ...Object.fromEntries(Object.entries(verdicts).map(([cue, entry]) => [cue, entry.phrase])),
  step: 'Finished a development step.',
  files: 'Updated project files.',
  visual: 'Checked the visuals.',
  qaStep: 'Finished a QA check.',
  qaPreview: 'Inspected a QA preview.',
  qaUpdate: 'Posted a QA update.',
  project: 'Posted a project update.',
  instruction: 'Sent a project instruction.',
  check: 'Checked project progress.',
  plan: 'Reading the assignment.',
  hire: 'Welcome to the office.',
  assign: 'I have a new assignment.',
  work: 'Started work.',
  progress: 'Made progress.',
  ready: 'Work is ready.',
  printing: 'Off to the printer.',
  placed: 'Printout on my desk.',
  review: 'Collecting the result.',
  feedback: 'Recorded feedback.',
  complete: 'Assignment complete.',
});

const important = new Set(['placed', 'review', 'complete', 'step', 'printing', 'feedback']);
const deskUpdates = new Set(['step', 'progress']);
export const speechAge = 17_000;

export function roleMark(role) {
  const name = typeof role === 'string' ? role.toLowerCase() : '';
  if (/\b(qa|test|tester|quality)\b/.test(name)) return 'QA';
  if (/design/.test(name)) return 'DESIGN';
  if (/research/.test(name)) return 'RESEARCH';
  if (/\b(dev|code|coder)\b|develop|engineer|program/.test(name)) return 'DEV';
  if (/\b(write|writer|editor)\b|writing|content/.test(name)) return 'WRITER';
  if (/analy/.test(name)) return 'ANALYST';
  if (/plan|strategy/.test(name)) return 'PLANNER';
  return 'STAFF';
}

export class SpeechQueue {
  seen = new Map();
  recent = new Map();
  pending = new Map();
  active = new Map();
  reviews = [];

  constructor(shownReviews = new Set()) {
    this.shownReviews = shownReviews;
  }

  sync(cues, now, activity = []) {
    for (const [id, at] of this.seen) if (now - at > speechAge) this.seen.delete(id);
    for (const [key, at] of this.recent) if (now - at > speechAge) this.recent.delete(key);
    // Desktop activity and sanitized floor speech can carry the same review ID.
    const reviews = activity.filter(event => event?.type === 'verdict' && isVerdict(event.verdict))
      .map(({ id, at, verdict, text }) => ({ id, at, actorId: 'codex', cue: verdict, text }));
    for (const event of [...cues, ...reviews].reverse()) {
      if (!event || !event.id || typeof event.cue !== 'string' || !Object.hasOwn(speechLines, event.cue) || !Number.isFinite(event.at) ||
          now - event.at > speechAge || event.at > now + 5000 || this.seen.has(event.id)) continue;
      if (isVerdict(event.cue) && event.actorId !== 'codex') continue;
      this.seen.set(event.id, event.at);
      if (isVerdict(event.cue)) {
        const { id, at, cue } = event;
        const alternate = event.text === verdicts[cue].alternate;
        if (!this.shownReviews.has(id)) this.reviews.push({ id, at, cue, actorId: 'codex', priority: 2, alternate });
        continue;
      }
      const key = event.actorId + '/' + event.cue;
      if (event.at - (this.recent.get(key) ?? -Infinity) < 4500) continue;
      this.recent.set(key, event.at);
      const priority = important.has(event.cue) ? 1 : 0;
      const previous = this.pending.get(event.actorId);
      if (!previous || priority >= previous.priority) {
        this.pending.set(event.actorId, { ...event, priority });
      }
    }
    this.reviews.sort((a, b) => a.at - b.at);
  }

  show(now, actors, visible = true, codexAtDesk = true) {
    if (!codexAtDesk) {
      // Ignore desk updates during a visit, including a bubble already on screen.
      if (deskUpdates.has(this.active.get('codex')?.cue)) this.active.delete('codex');
      if (deskUpdates.has(this.pending.get('codex')?.cue)) this.pending.delete('codex');
    }
    for (const [id, event] of this.active) {
      if (!actors.has(id) || event.until <= now) this.active.delete(id);
    }
    if (visible && this.reviews.length && actors.has('codex') && !isVerdict(this.active.get('codex')?.cue)) {
      // Draw the verdict first, reserving its space before other speakers.
      const event = this.reviews.shift();
      this.shownReviews.add(event.id);
      const other = [...this.active.values()].filter(item => item.actorId !== 'codex')
        .sort((a, b) => b.priority - a.priority)[0];
      this.active.clear();
      this.active.set('codex', { ...event, until: now + 3600 });
      if (other) this.active.set(other.actorId, other);
      if (this.pending.get('codex')?.at <= event.at) this.pending.delete('codex');
    }
    const next = [...this.pending.values()].sort((a, b) => b.priority - a.priority || a.at - b.at);
    for (const event of next) {
      const id = event.actorId;
      if (!actors.has(id) || now - event.at > speechAge) this.pending.delete(id);
      else if (this.active.size < 2 && !this.active.has(id)) {
        this.pending.delete(id);
        this.active.set(id, { ...event, until: now + 3100 });
      }
    }
    return this.active;
  }
}
