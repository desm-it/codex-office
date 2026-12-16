import { createHash } from 'node:crypto';
import { constants as flags } from 'node:fs';
import { open, readdir, realpath } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { WorkScreen } from './screens.mjs';
import { OfficeVisuals } from './visuals.mjs';

export const validId = id => typeof id === 'string' && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id);
const opaque = id => createHash('sha256').update(id).digest('hex').slice(0, 20);
const title = value => String(value).replace(/[-_]/g, ' ').replace(/\b\w/g, x => x.toUpperCase());
const activities = {
  CommandExecution: 'Running a command', FileChange: 'Editing files', WebSearch: 'Checking sources',
  McpToolCall: 'Using a tool', DynamicToolCall: 'Using a tool', ImageView: 'Inspecting an image',
  ContextCompaction: 'Organizing context', Plan: 'Updating the plan',
};

// Only the primary Codex window belongs in the footer. Never expose the
// account, plan, credits, or other services' limits in the browser response.
function usageWindow(limits) {
  const primary = limits?.primary;
  if (!primary || (limits.limit_id != null && limits.limit_id !== 'codex')) return null;
  const { used_percent: usedPercent, window_minutes: windowDurationMins, resets_at: resetsAt } = primary;
  if (!Number.isFinite(usedPercent) || usedPercent < 0 || usedPercent > 100 ||
      !Number.isSafeInteger(windowDurationMins) || windowDurationMins <= 0 ||
      !Number.isSafeInteger(resetsAt) || resetsAt <= 0 || resetsAt >= 100_000_000_000) return null;
  return { usedPercent, windowDurationMins, resetsAt };
}

function summary(text) {
  return typeof text === 'string' && !text.startsWith('gAAAA') ? text.replace(/\s+/g, ' ')
    .replace(/(?:https?:\/\/|(?:\/Users|\/home|\/private|\/var)\/)[^\s]+/gi, '[link]')
    .replace(/(?:^|\s|[(\x60])(?:\/|~\/|[A-Z]:\\)[^\s]+/gi, ' [path]')
    .replace(/[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}/ig, '[id]')
    .replace(/\b(?:sk-|gh[pousr]_|github_pat_|Bearer\s+)[\w.-]+/ig, '[redacted]')
    .replace(/\b(?:password|token|key|secret)\s*[:=]\s*\S+/gi, '[redacted]').trim().slice(0, 260) : '';
}

function roleOf(name, role) {
  if (role && role !== 'default') return title(summary(role)).slice(0, 32);
  const hint = name.toLowerCase();
  if (/research|investigat/.test(hint)) return 'Researcher';
  if (/design|artist/.test(hint)) return 'Designer';
  if (/\bqa\b|tester|verification/.test(hint)) return 'QA';
  if (/review|audit/.test(hint)) return 'Reviewer';
  if (/writ|document/.test(hint)) return 'Writer';
  if (/develop|engineer|cod(e|ing)|implement/.test(hint)) return 'Engineer';
  return 'Subagent';
}

// Search filenames only. A transcript is opened only after this exact ID has
// been supplied by the invoking thread or by its native child-start record.
async function locate(dir, id, depth = 0) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const e of entries.reverse()) {
    if (e.isFile() && e.name.startsWith('rollout-') && e.name.endsWith('-' + id + '.jsonl')) return join(dir, e.name);
    if (depth < 3 && e.isDirectory() && /^\d{2,4}$/.test(e.name)) {
      const match = await locate(join(dir, e.name), id, depth + 1);
      if (match) return match;
    }
  }
}

class Thread {
  constructor(id, parent, cwd) {
    this.id = id;
    this.parent = parent;
    this.cwd = cwd;
    this.reset();
  }

  reset() {
    this.screen = new WorkScreen();
    this.offset = this.ordinal = 0;
    this.meta = null;
    this.awaitOwn = false;
    this.children = new Map();
    this.starts = [];
    this.messages = [];
    this.turn = null;
    this.usage = null;
    this.note = '';
    this.state = { id: opaque(this.id), status: 'idle', task: '', detail: '', updatedAt: 0 };
  }

  async identify(record) {
    const m = record?.payload;
    const spawn = m?.source?.subagent?.thread_spawn;
    const parent = m?.parent_thread_id || spawn?.parent_thread_id;
    if (record?.type !== 'session_meta' || m?.id !== this.id || (this.parent && parent !== this.parent) ||
        (spawn?.parent_thread_id && spawn.parent_thread_id !== this.parent) ||
        !m.cwd || await realpath(m.cwd) !== this.cwd) throw Error('Office thread or workspace mismatch.');
    this.meta = { name: String(m.agent_path || spawn?.agent_path || m.agent_nickname || spawn?.agent_nickname || ''), role: m.agent_role || spawn?.agent_role,
      start: m.subagent_history_start_ordinal ?? 0 };
  }

  apply({ type, payload: p, timestamp }) {
    if (!p || (p.thread_id != null && p.thread_id !== this.id)) return;
    if (type === 'session_meta') {
      // Older forks without an ordinal must reach their own settings marker first.
      if (this.parent && !this.meta.start) this.awaitOwn = true;
      return;
    }
    if (this.awaitOwn) {
      if (p.thread_id !== this.id || p.type !== 'thread_settings_applied') return;
      this.awaitOwn = false;
    }
    // A delayed completion from a previous assignment must not print or
    // clear the current one. Older records may omit one or both turn IDs.
    if (type === 'event_msg' && this.turn?.id && p.turn_id && p.turn_id !== this.turn.id &&
        ['task_complete', 'task_failed', 'turn_aborted', 'error'].includes(p.type)) return;
    // Apply the same thread, workspace and inherited-history checks to every
    // screen. A malformed tool record must not interrupt the office feed.
    try { this.screen.observe(type, p, this.ordinal); } catch { /* Unsupported tool data. */ }
    const s = this.state;
    const at = Date.parse(timestamp) || Date.now();
    const update = (detail, status = s.status) => Object.assign(s, { detail, status, updatedAt: at });
    const note = text => {
      const line = summary(text);
      if (line) { this.note = line; update(line); }
    };
    if (type === 'token_usage_record') {
      const count = p.thread_token_usage?.total_tokens;
      if (Number.isSafeInteger(count) && count >= 0) s.tokens = count;
      s.tier = /astra|sol|terra|luna/.exec(p.model || '')?.[0];
      return;
    }
    if (type === 'response_item') {
      if (p.type === 'message' && p.role === 'assistant' && p.phase === 'commentary') {
        if (Array.isArray(p.content)) note(p.content.find(x => x?.type === 'output_text')?.text);
      }
      return;
    }
    if (type !== 'event_msg') return;
    if (p.type === 'token_count') {
      if (!this.parent) this.usage = usageWindow(p.rate_limits) ?? this.usage;
      return;
    }
    if (p.type === 'task_started') {
      this.note = '';
      // Some app versions omit turn_id. The ordinal survives a viewer restart.
      s.turnId = opaque(this.id + '/' + (p.turn_id || this.ordinal));
      s.startedAt = at;
      this.turn = { id: p.turn_id, at: Date.parse(timestamp) };
      if (this.parent) {
        // A follow-up and a simple message both appear as "interacted" on
        // the parent. Only the child's own start proves a new assignment.
        const attribution = p.turn_attribution;
        this.turn.roots = [attribution?.root_turn_id, p.root_turn_id].filter(id => id != null);
        this.turn.parents = [attribution?.parent_turn_id, ...this.turn.roots].filter(id => id != null);
        this.starts.push(this.turn);
        if (this.starts.length > 32) this.starts.shift();
      }
      return update('Starting work', 'working');
    }
    if (p.type === 'task_complete') {
      s.turnId ??= opaque(this.id + '/' + (p.turn_id || this.ordinal));
      return update('Work delivered', 'complete');
    }
    if (['turn_aborted', 'task_failed', 'error'].includes(p.type)) return update('Work interrupted', 'failed');
    if (p.type === 'agent_message' && p.phase === 'commentary' && !p.recipient && !p.author) return note(p.message);
    const item = p.type === 'sub_agent_activity' ? p : p.item;
    if (!item || (item.type !== 'sub_agent_activity' && !['item_started','item_completed'].includes(p.type))) return;
    const register = (id, label) => {
      if (!validId(id) || id === this.id) return;
      const name = typeof label === 'string' ? label.split('/').pop() : '';
      this.children.set(id, { name, at, registered: this.turn });
      update('Delegating work');
    };
    const sent = id => {
      if (!this.parent || !this.turn || !validId(id) || id === this.id || id === this.parent ||
          (Object.hasOwn(p, 'thread_id') && p.thread_id !== this.id) ||
          (p.turn_id && this.turn.id && p.turn_id !== this.turn.id) || !Number.isFinite(Date.parse(timestamp))) return;
      // Only sender-side delivery metadata. Never inspect a recipient's
      // message body, free-form target, prompt, function arguments or output.
      const key = opaque([this.id, this.turn.id, id, item.id || p.call_id || this.ordinal].join('/'));
      if (this.messages.some(m => m.id === key)) return;
      this.messages.push({ id: key, to: id, at, turn: this.turn });
      if (this.messages.length > 32) this.messages.shift();
    };
    if (item.type === 'SubAgentActivity' || item.type === 'sub_agent_activity') {
      if (p.type === 'item_started' || (item.status && item.status !== 'completed')) return;
      if (item.kind === 'started') register(item.agent_thread_id, item.agent_path || item.agent_nickname);
      if (item.kind === 'interacted') {
        sent(item.agent_thread_id);
        update('Briefing the team');
      }
      if (item.kind === 'completed') update('Checking a delivery');
    } else if (item.type === 'CollabAgentToolCall') {
      // Only successful spawns may cause another rollout to be opened.
      if (p.type !== 'item_completed' || item.status !== 'completed' ||
          item.sender_thread_id !== this.id || !Array.isArray(item.receiver_thread_ids)) return;
      for (const id of item.receiver_thread_ids) {
        if (item.tool === 'send_input' || item.tool === 'send_message') sent(id);
        if (item.tool !== 'spawn_agent') continue;
        const receiver = Array.isArray(item.receiver_agents) && item.receiver_agents.find(agent => agent?.thread_id === id);
        register(id, receiver?.agent_nickname);
      }
    } else if (item.type === 'AgentMessage' && item.phase === 'commentary') {
      note(item.content?.[0]?.text);
    } else if (Object.hasOwn(activities, item.type)) update(activities[item.type]);
    else if (item.type === 'Extension' && ['web_search', 'web.search'].includes(item.kind)) update('Checking sources');
  }

  async read(sessions) {
    this.file ??= await locate(sessions, this.id);
    if (!this.file) throw Error('No local rollout found for this conversation.');
    const fd = await open(this.file, flags.O_RDONLY | flags.O_NOFOLLOW);
    try {
      const info = await fd.stat();
      if (!info.isFile()) throw Error('Invalid rollout.');
      if (this.ino !== info.ino || info.size < this.offset) this.reset();
      this.ino = info.ino;
      if (info.size === this.offset && this.meta) return;
      const buf = Buffer.allocUnsafe(256 * 1024);
      let position = this.offset, parts = [], length = 0;
      while (position < info.size) {
        const { bytesRead } = await fd.read(buf, 0, Math.min(buf.length, info.size - position), position);
        if (!bytesRead) break;
        let start = 0;
        while (start < bytesRead) {
          const end = buf.subarray(0, bytesRead).indexOf(10, start);
          const piece = buf.subarray(start, end === -1 ? bytesRead : end);
          length += piece.length;
          if (length <= 8 * 1024 * 1024) parts.push(Buffer.from(piece));
          if (end === -1) break;
          let record;
          if (length <= 8 * 1024 * 1024 && (!this.meta || this.ordinal >= this.meta.start)) {
            try { record = JSON.parse(Buffer.concat(parts).toString()); } catch { /* Damaged event. */ }
          }
          if (!this.meta) await this.identify(record);
          else if (record) this.apply(record);
          this.ordinal++;
          this.offset = position + end + 1;
          start = end + 1;
          parts = [];
          length = 0;
        }
        position += bytesRead;
      }
      if (!this.meta) throw Error('Waiting for local session metadata.');
    } finally { await fd.close(); }
  }
}

// Restrict both ends of a conversation to validated, visible peers doing
// work in this parent turn. Older rollouts lack explicit parent turn IDs.
// In that case the timestamp must advance, unless the child was just hired.
function collaboration(root, visible) {
  const result = { assignments: [], kickoff: null, handoffs: [] };
  if (!Number.isFinite(root.turn?.at)) return result;
  const team = new Map();
  for (const { thread } of visible) {
    // A nested worker has a different immediate parent. Only explicit root
    // attribution can put its task on the board, never in the direct kickoff.
    if (thread.parent !== root.id) {
      const start = thread.turn;
      if (root.turn.id && start?.at >= root.turn.at && start.roots.length &&
          start.roots.every(id => id === root.turn.id)) result.assignments.push(thread.state.id);
      continue;
    }
    const hired = root.children.get(thread.id)?.registered === root.turn;
    const current = thread.starts.filter(start => {
      if (!Number.isFinite(start.at) || start.at < root.turn.at) return false;
      if (start.parents.length && root.turn.id) return start.parents.every(id => id === root.turn.id);
      return hired || start.at > root.turn.at;
    });
    if (!current.includes(thread.turn)) continue;
    result.assignments.push(thread.state.id);
    team.set(thread.id, { thread, current, at: current[0].at });
  }
  // The checklist survives completion and includes solo or late starts.
  // Only live teamwork needs a meeting or handoff animation.
  if (root.state.status !== 'working' || team.size < 2) return result;
  const ordered = [...team.values()].sort((a, b) => a.at - b.at);
  // Native starts are staggered. A later assignment on a long-running prompt
  // can still exchange work, but shouldn't call the opening meeting again.
  const at = ordered[0].at;
  const participants = ordered.filter(p => p.at - at <= 45_000).map(p => p.thread.state.id);
  if (participants.length >= 2) result.kickoff = { id: root.state.turnId, at, participants };
  for (const { thread, current } of ordered) {
    for (const message of thread.messages) {
      const receiver = team.get(message.to);
      if (!receiver || !current.includes(message.turn) || message.at < message.turn.at) continue;
      // A kickoff peer may send before the recipient's first start lands.
      // Show delivery only once both assignments exist, never on a later turn.
      if (message.at < receiver.at && (receiver.at - message.at > 10_000 ||
          !participants.includes(thread.state.id) || !participants.includes(receiver.thread.state.id) ||
          thread.turn !== message.turn || receiver.thread.turn !== receiver.current[0])) continue;
      result.handoffs.push({ id: message.id, fromId: thread.state.id, toId: receiver.thread.state.id,
        at: Math.max(message.at, receiver.at), kind: 'report', source: 'message' });
    }
  }
  result.handoffs = result.handoffs.sort((a, b) => a.at - b.at).slice(-32);
  return result;
}

export class OfficeFeed {
  constructor({ sessions, threadId, cwd }) {
    if (!validId(threadId)) throw Error('Run inside the local Codex conversation to display.');
    this.sessions = sessions;
    this.root = new Thread(threadId, null, cwd);
    this.threads = new Map([[threadId, this.root]]);
  }

  asset(name) { return this.visuals?.get(name); }

  async snapshot() {
    this.root.cwd = await realpath(this.root.cwd);
    this.visuals ??= new OfficeVisuals({ cwd: this.root.cwd });
    const describe = t => t.note && t.note !== t.state.detail ? t.note + '\n\n' + t.state.detail : t.state.detail;
    const agents = [], pending = [this.root], seen = new Set([this.root.id]);
    while (pending.length) {
      const parent = pending.shift();
      if (parent === this.root) await parent.read(this.sessions);
      for (const [id, hint] of parent.children) {
        if (seen.has(id)) continue;
        seen.add(id);
        const child = this.threads.get(id) || new Thread(id, parent.id, this.root.cwd);
        if (child.parent !== parent.id) continue;
        this.threads.set(id, child);
        try { await child.read(this.sessions); } catch { continue; }
        const name = title(summary(child.meta.name?.split('/').pop() || hint.name || 'Agent')).slice(0, 32);
        const role = roleOf(name, child.meta.role);
        const task = child.note || (child.state.status === 'working' && child.state.detail) || role;
        agents.push({ thread: child, ...child.state, detail: describe(child), name, role, task, updatedAt: child.state.updatedAt || hint.at });
        if (child.children.size) pending.push(child);
      }
    }
    if (agents.length > 8) agents.sort((a,b) => Number(b.status === 'working') - Number(a.status === 'working') || b.updatedAt - a.updatedAt);
    const root = this.root.state;
    const usage = this.root.usage;
    const visible = agents.slice(0, 8);
    const activeScreens = new Set([root.id, ...visible.map(a => a.id)]);
    for (const t of this.threads.values()) {
      if (!activeScreens.has(t.state.id)) this.visuals.clear(t.state.id);
    }
    const screens = await Promise.all(visible.map(async ({thread, ...agent}) => ({
      ...agent, preview: await thread.screen.show(this.root.cwd, agent, this.visuals),
    })));
    return { session: root.id, project: basename(this.root.cwd), turnId: root.turnId,
      ...collaboration(this.root, visible),
      preview: await this.root.screen.show(this.root.cwd, root, this.visuals),
      usage: usage && usage.resetsAt * 1000 > Date.now() ? usage : null,
      task: this.root.note || (root.status === 'working' ? root.detail : 'Ready'),
      active: root.status === 'working', detail: describe(this.root), tokens: root.tokens, updatedAt: root.updatedAt, agents: screens };
  }
}
