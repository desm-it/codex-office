import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { readFile, mkdir, writeFile, unlink, readdir, realpath, stat } from 'node:fs/promises';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { OfficeFeed, validId } from './feed.mjs';
import { OfficeReviews } from './reviews.mjs';

const script = fileURLToPath(import.meta.url);
const assets = join(dirname(script), 'viewer');
const home = process.env.CODEX_HOME || join(homedir(), '.codex');
const sessions = join(home, 'sessions');
const threadId = process.env.CODEX_THREAD_ID;
const cwd = await realpath(process.cwd());
const key = createHash('sha256').update(JSON.stringify([cwd,threadId])).digest('hex');
const runtime = join(homedir(), '.codex-office', 'run');
const file = join(runtime, key + '.json');
const types = { '.html':'text/html', '.css':'text/css', '.svg':'image/svg+xml', '.mjs':'text/javascript' };
const [action = 'open', ...args] = process.argv.slice(2);

// Only the coordinator may supply slide text. An interaction event proves
// delivery of a message, never its contents or a decision by the team.
function publicLine(value) {
  if (typeof value !== 'string' || /[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069|]/.test(value)) return '';
  const line = value.trim().replace(/\s+/g, ' ');
  if (line.length > 62 || /(?:\w+:\/\/|(?:^|\s)(?:~?\/|[a-z]:\\)|\b(?:sk-|gh[pousr]_|github_pat_|Bearer\s+)|\b(?:password|token|key|secret)\s*[:=]|[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12})/i.test(line)) return '';
  return line;
}

function discussion(state, kind, [subject, outcome, ...summaries]) {
  const title = publicLine(subject), decision = publicLine(outcome);
  if (!['brainstorm', 'general'].includes(kind) || !title || !decision ||
      summaries.length < 2 || summaries.length > 12) return;
  const attendees = new Set(), lines = [];
  for (const summary of summaries) {
    if (typeof summary !== 'string') return;
    const split = summary.indexOf('|');
    const speaker = summary.slice(0, split).trim();
    const text = publicLine(summary.slice(split + 1));
    if (split < 1 || !speaker || !text) return;
    let actorId = 'codex';
    if (speaker.toLowerCase() !== 'codex') {
      const matches = state.agents.filter(a => a.id === speaker || a.name.toLowerCase() === speaker.toLowerCase());
      const [person] = matches;
      if (matches.length !== 1 || !state.assignments.includes(person.id) ||
          !person.turnId || !['working','complete'].includes(person.status)) return;
      actorId = person.id;
      attendees.add(actorId);
    }
    lines.push({actorId, text});
  }
  if (attendees.size < 2) return;
  const deck = {turnId:state.turnId, kind, title, attendees:[...attendees], lines, decision};
  const id = createHash('sha256').update(JSON.stringify(deck)).digest('hex').slice(0,32);
  return {id, at:Date.now(), ...deck};
}

async function serve() {
  const feed = new OfficeFeed({ sessions, threadId, cwd });
  const reviews = new OfficeReviews({directory:join(homedir(), '.codex-office', 'reviews'), key});
  await feed.snapshot();
  const token = randomBytes(24).toString('hex');
  const admin = randomBytes(32).toString('hex');
  const base = '/' + token + '/';
  const labels = new Map();
  // Coordinator-relayed work isn't a direct child-to-child message. Keep
  // explicit receipts in memory and bind both ends to their actual turns.
  const handoffs = new Map();
  const meetings = new Map();
  // A receipt for an already completed deployment. This viewer has no
  // credentials, deploy command, or access to a deployment service.
  let deployment = null;
  const reported = new Set();
  let title = '', briefTurn, host, busy, last = Date.now();
  const snapshot = () => busy ??= feed.snapshot().finally(() => { busy = null; });
  async function labeledState() {
    const state = await snapshot();
    const agents = state.agents.map(agent => {
      const label = labels.get(agent.name.toLowerCase());
      if (!label) return agent;
      // Bind a label sent before the child file appears on the first observation.
      if (!label.turnId || (label.pending && agent.turnId !== label.turnId && agent.startedAt <= label.at + 5000)) {
        label.turnId = agent.turnId;
        label.pending = false;
      }
      if (label.turnId !== agent.turnId) return { ...agent, role: label.role };
      return { ...agent, role: label.role, task: label.task, assignmentId: label.assignmentId };
    });
    if (deployment && (Date.now() - deployment.at >= 120_000 ||
        !agents.some(a => a.id === deployment.employeeId && a.turnId === deployment.turnId && a.status === 'complete'))) {
      deployment = null;
    }
    const brief = briefTurn === state.turnId && title;
    const kickoff = state.kickoff && brief ? { ...state.kickoff, title: brief } : state.kickoff;
    for (const [id, event] of handoffs) {
      if (Date.now() - event.at >= 120_000 ||
          !agents.some(a => a.id === event.fromId && a.turnId === event.fromTurnId && a.status !== 'failed') ||
          !agents.some(a => a.id === event.toId && a.turnId === event.toTurnId && a.status !== 'failed')) handoffs.delete(id);
    }
    for (const [id, event] of meetings) {
      if (event.turnId !== state.turnId || Date.now() - event.at >= 120_000 ||
          !event.attendees.every(guest => state.assignments.includes(guest))) meetings.delete(id);
    }
    return {...state, task:brief || state.task, agents, deployment, kickoff, meetings:[...meetings.values()],
      handoffs: [...(state.handoffs ?? []), ...handoffs.values()]};
  }
  const files = new Map();
  for (const name of await readdir(assets)) {
    const mime = types[extname(name)];
    if (mime) files.set(name, { mime, body: await readFile(join(assets, name)) });
  }
  const server = createServer(async (req,res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    const send = (code, data, mime = 'text/plain') => {
      res.writeHead(code, { 'Content-Type': mime.startsWith('image/') ? mime : mime + '; charset=utf-8' });
      res.end(data);
    };
    try {
      if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host) ||
          req.headers['sec-fetch-site'] === 'cross-site' && req.headers['sec-fetch-mode'] !== 'navigate' ||
          !req.url.startsWith(base)) return send(404, 'Not found');
      const name = req.url.slice(base.length).split('?')[0] || 'index.html';
      if (req.method === 'POST' && !req.headers.origin && req.headers.authorization === 'Bearer ' + admin) {
        if (name === 'stop') { send(200,'Stopped'); return stop(); }
        if (['brief','review','meeting','deployed','handoff'].includes(name)) {
          let body = '';
          req.setEncoding('utf8');
          for await (const chunk of req) {
            body += chunk;
            if (body.length > 5000) return send(400, 'Request too large');
          }
          const [main,...rows] = JSON.parse(body);
          if (name === 'meeting') {
            const state = await labeledState();
            if (!state.active || !state.turnId) return send(400, 'A meeting needs an active prompt.');
            const deck = discussion(state, main, rows);
            if (!deck) return send(400, 'Use meeting brainstorm|general "Topic" "Decision" "Name|Summary" "Name|Summary". Choose at least two distinct agents assigned to this prompt. Keep each public caption to 62 characters.');
            if (meetings.has(deck.id)) return send(200, 'Meeting already recorded.');
            if (meetings.size >= 8) return send(400, 'The meeting queue is full.');
            meetings.set(deck.id, deck);
            return send(200, 'Recorded the discussion for the office.');
          }
          if (name === 'handoff') {
            const [to, kind, description] = rows;
            const label = typeof description === 'string' ? description.trim() : '';
            if (rows.length !== 3 || !['code','design','report'].includes(kind) ||
                !label || label.length > 80 || /[\x00-\x1f\x7f]/.test(label)) {
              return send(400, 'Use handoff FROM TO code|design|report "Short public label" (max 80 characters).');
            }
            const {agents} = await labeledState();
            const resolve = value => {
              if (typeof value !== 'string') return;
              const matches = agents.filter(a => a.id === value || a.name.toLowerCase() === value.trim().toLowerCase());
              if (matches.length === 1) return matches[0];
            };
            const sender = resolve(main), recipient = resolve(to);
            if (!sender || !recipient || sender === recipient) return send(400, 'Choose two distinct visible employees by name or ID.');
            if (!sender.turnId || !recipient.turnId || !['working','complete'].includes(sender.status) ||
                recipient.status !== 'working') return send(400, 'The sender needs a valid assignment and the recipient must be working.');
            const id = createHash('sha256').update(JSON.stringify([sender.id, sender.turnId,
              recipient.id, recipient.turnId, kind, label])).digest('hex').slice(0,32);
            if (handoffs.has(id)) return send(200, 'Handoff already recorded.');
            handoffs.set(id, {id, source:'handoff', fromId:sender.id, toId:recipient.id,
              fromTurnId:sender.turnId, toTurnId:recipient.turnId, at:Date.now(), kind, label});
            if (handoffs.size > 32) handoffs.delete(handoffs.keys().next().value);
            return send(200, 'Recorded the handoff for the office.');
          }
          if (name === 'deployed') {
            if (typeof main !== 'string' || !main.trim() || rows.length) return send(400, 'Use deployed NAME');
            const state = reviews.snapshot(await labeledState(), { advance: false });
            const matches = state.agents.filter(a => a.id === main || a.name.toLowerCase() === main.trim().toLowerCase());
            if (matches.length !== 1) return send(400, 'Choose one visible employee by name or ID.');
            const agent = matches[0], review = agent.lastVerdict;
            if (agent.status !== 'complete' || !agent.turnId || review?.turnId !== agent.turnId ||
                !['excellent', 'adequate'].includes(review.verdict)) {
              return send(400, 'The latest completed turn needs an approving review first.');
            }
            if (reported.has(review.id)) return send(200, 'Deployment already reported for this review.');
            reported.add(review.id);
            deployment = { id: randomBytes(16).toString('hex'), employeeId: agent.id, turnId: agent.turnId, at: Date.now() };
            return send(200, 'Recorded the deployment for the USB animation.');
          }
          if (name === 'review') {
            const corrected = rows.at(-1) === '--corrected';
            if (corrected) rows.pop();
            if (!main || !rows.length || rows.length > 3) return send(400, 'Use review NAME GRADE [REASON NEXT_STEP] [--corrected]');
            const state = await labeledState();
            try {
              const [grade, reason, nextStep] = rows;
              const result = reviews.grade(state, main, grade, reason, nextStep, {corrected});
              return send(200, JSON.stringify(result), 'application/json');
            } catch (error) {
              return send(400, error.code ? 'Could not save this review.' : error.message);
            }
          }
          const { agents, turnId } = await snapshot();
          briefTurn = turnId;
          title = main.trim().slice(0,120);
          const requested = new Set();
          for (const row of rows.slice(0,8)) {
            const [name,role,task] = row.split('|').map(x => x.trim());
            if (!name || !role || !task) continue;
            requested.add(name.toLowerCase());
            const id = name.toLowerCase();
            const previous = labels.get(id);
            const current = agents.find(a => a.name.toLowerCase() === id);
            const same = previous && previous.task === task.slice(0,160) && previous.role === role.slice(0,36)
              && (!previous.turnId || previous.turnId === current?.turnId);
            if (!same) labels.set(id, { role: role.slice(0,36), task: task.slice(0,160), at: Date.now(),
              pending: current?.status === 'complete' || current?.status === 'idle',
              turnId: current?.turnId, assignmentId: randomBytes(10).toString('hex') });
          }
          if (!requested.size) return send(200,'Brief updated');
          const present = new Set(agents.map(a => a.name.toLowerCase()));
          const visible = [...requested].filter(name => present.has(name)).length;
          return send(200, `Brief updated. ${visible}/${requested.size} visible in this office.`);
        }
      }
      if (req.method !== 'GET') return send(405, 'Read only');
      if (name === 'state.json') {
        last = Date.now();
        const state = await labeledState();
        const floor = new URL(req.url, 'http://' + host).searchParams.get('floor');
        // Launcher health probes and background tabs must not finish an unseen
        // performance conversation while the game is busy with an assignment.
        const advance = floor === 'ready';
        return send(200, JSON.stringify(reviews.snapshot(state, {advance})), 'application/json');
      }
      if (name.startsWith('preview/')) {
        const image = feed.asset(name);
        if (!image) return send(404, 'Not found');
        res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
        res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox; base-uri 'none'; frame-ancestors 'none'");
        return send(200, image.body, image.mime);
      }
      const resource = files.get(name);
      if (!resource) return send(404, 'Not found');
      last = Date.now();
      send(200, resource.body, resource.mime);
    } catch { send(503,'Waiting for the local conversation'); }
  });
  async function stop() {
    server.close();
    server.closeAllConnections();
    try { if (JSON.parse(await readFile(file)).admin === admin) await unlink(file); } catch {}
    process.exit(0);
  }
  process.once('SIGINT',stop);
  process.once('SIGTERM',stop);
  await new Promise((resolve,reject) => server.once('error',reject).listen(0,'127.0.0.1',resolve));
  host = '127.0.0.1:' + server.address().port;
  const info = { url: 'http://' + host + base, admin };
  try { await writeFile(file, JSON.stringify(info), { flag:'wx', mode:0o600 }); }
  catch (err) { server.close(); throw err; }
  setInterval(() => { if (Date.now() - last > 300_000) stop(); }, 15000).unref();
  process.send?.({ready:true});
  process.disconnect?.();
}

// Reuse the verified read-only health check. Never print the viewer URL,
// command arguments, review notes, raw activity, or a worker's screen.
function roster(state) {
  return state.agents.map(agent => ({
    name:agent.name, role:agent.role, tier:agent.tier ?? null, status:agent.status,
    task:agent.assignmentId ? agent.task : null,
    assigned:state.assignments?.includes(agent.id) ?? null,
    points:state.reviewError ? null : agent.usefulness,
    reviews:state.reviewError ? null : agent.reviewCount,
    grade:agent.turnId && agent.lastVerdict?.turnId === agent.turnId ? agent.lastVerdict.verdict : null,
    needsFollowUp:state.reviewError ? null : Boolean(agent.warning && !agent.warning.corrected),
  }));
}

async function current() {
  let info;
  try { info = JSON.parse(await readFile(file)); }
  catch { return null; }
  if (!/^http:\/\/127\.0\.0\.1:\d+\/[0-9a-f]{48}\/$/.test(info.url) || !/^[0-9a-f]{64}$/.test(info.admin)) return null;
  try {
    const r = await fetch(info.url+'state.json', {redirect:'error', signal:AbortSignal.timeout(6000)});
    if (!r.ok) throw Error('The saved office is unavailable. Reopen after the conversation is available.');
    const state = await r.json();
    if (state.session !== createHash('sha256').update(threadId).digest('hex').slice(0,20)) throw Error('Wrong office.');
    return { ...info, state };
  } catch (e) {
    if (e.cause?.code === 'ECONNREFUSED') return null;
    throw e;
  }
}

async function launch() {
  const lock = file + '.lock';
  for (let i=0; ; i++) {
    try { await writeFile(lock,'',{flag:'wx',mode:0o600}); break; }
    catch (e) {
      if (e.code !== 'EEXIST' || i>120) throw Error('Office is busy. Please retry.');
      if (Date.now() - (await stat(lock).catch(()=>({mtimeMs:Date.now()}))).mtimeMs > 30000) await unlink(lock).catch(()=>{});
      await sleep(100);
    }
  }
  try {
    const info = await current();
    if (info) return info;
    await unlink(file).catch(()=>{});
    // One read-only viewer process. No model invocation, CLI worker or login service.
    const child = spawn(process.execPath,[script,'serve'],{detached:true,stdio:['ignore','ignore','ignore','ipc']});
    await new Promise((resolve,reject)=>{
      child.once('error',reject);
      child.once('exit',()=>reject(Error('Office could not start.')));
      child.once('message', data=>data.ready ? resolve() : reject(Error(data.error)));
    });
    child.unref();
    return current();
  } finally { await unlink(lock).catch(()=>{}); }
}

async function main() {
  if (!validId(threadId)) throw Error('Open this skill from a local Codex chat with a project folder.');
  if (action === 'serve') return serve();
  if (!['open','stop','brief','meeting','handoff','review','deployed','status','roster'].includes(action)) throw Error('Use open, status, roster, brief, meeting, handoff, review, deployed or stop.');
  await mkdir(runtime, {recursive:true, mode:0o700});
  const info = action === 'open' ? await launch() : await current();
  if (!info) throw Error('This chat has no open office.');
  if (action === 'roster') return console.log(JSON.stringify(roster(info.state)));
  if (action === 'open' || action === 'status') return console.log(info.url);
  const r = await fetch(info.url+action, {method:'POST',headers:{Authorization:'Bearer '+info.admin},
    body:JSON.stringify(args), redirect:'error',signal:AbortSignal.timeout(3000)});
  if (!r.ok) throw Error(r.status === 400 ? await r.text() : 'Office control failed.');
  console.log(await r.text());
}

main().catch(error=>{
  const message = error.code === 'ENOENT' ? 'Local session unavailable. Check the project and Codex session history.' : error.message;
  if (process.send) process.send({ error:message },()=>process.exit(1));
  else { console.error(message); process.exitCode = 1; }
});
