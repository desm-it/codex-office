// Private intermediate records only. The caller verifies the thread, validates
// paths and redacts content before constructing anything sent to the browser.
const string = value => typeof value === 'string' ? value : '';
const pathOf = value => typeof value === 'string' && value.length <= 4096 && !/[\x00-\x1f]/.test(value) ? value : '';
const imageFile = /\.(?:png|jpe?g|webp|svg)$/i;
const linesOf = value => string(value).replace(/\r?\n$/, '').split(/\r?\n/);
const completed = status => !status || status === 'completed' || status === 'success';

function edit(path, cwd, content = '', line) {
  path = pathOf(path);
  if (!path) return null;
  const file = { path, ...(cwd && { cwd }) };
  if (imageFile.test(path)) return { kind: 'image', ...file };
  const lines = linesOf(content);
  const omit = Math.max(0, lines.length - 60);
  return { kind: 'code', ...file, ...(content && { content: lines.slice(omit).join('\n').slice(0, 12000) }),
    ...(line && { line: line + omit }) };
}

function patch(path, diff, cwd, bare = false) {
  // Retain a contiguous run of additions and its location. Removed lines,
  // context, file headers and patch instructions never become preview text.
  let number, current, last;
  for (const raw of linesOf(diff)) {
    const header = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw);
    if (header || (bare && /^@@/.test(raw))) {
      number = header ? Number(header[1]) : undefined;
      current = null;
    } else if (raw.startsWith('+') && (number || bare)) {
      current ??= { line: number, rows: [] };
      current.rows.push(raw.slice(1));
      if (number) number++;
      if (raw.trim().length > 1) last = current;
    } else {
      if (number && raw.startsWith(' ')) number++;
      current = null;
    }
  }
  return last ? edit(path, cwd, last.rows.join('\n'), last.line) : null;
}

function changes(item) {
  if (!completed(item.status) || !item.changes || typeof item.changes !== 'object') return null;
  let latest;
  for (const [key, change] of Object.entries(item.changes)) {
    const type = change?.type || change?.kind?.type || change?.kind;
    if (type !== 'add' && type !== 'update') continue;
    const path = pathOf(change.move_path || change.kind?.move_path || change.path || key);
    if (!path) continue;
    const cwd = pathOf(item.cwd);
    const diff = string(change.unified_diff || change.diff);
    const next = imageFile.test(path) ? edit(path, cwd) : type === 'add' ?
      edit(path, cwd, string(change.content ?? change.diff), 1) : patch(path, diff, cwd);
    if (next) latest = next;
  }
  return latest ?? null;
}

function directPatch(input) {
  if (!string(input).startsWith('*** Begin Patch') || input.length > 500000) return null;
  let latest;
  for (const part of input.split(/^\*\*\* (?=(?:Add|Update|Delete) File: )/m).slice(1)) {
    const header = /^(Add|Update) File: ([^\r\n]+)\r?\n(?:\*\*\* Move to: ([^\r\n]+)\r?\n)?/.exec(part);
    if (!header) continue;
    const next = patch(header[3] || header[2], part.slice(header[0].length), '', true);
    if (next) latest = next;
  }
  return latest ?? null;
}

const shell = /^(?:\S*\/)?(?:bash|zsh|sh)$/;
function words(command) {
  // Parse only literal operands. Never run shell code or infer contents from
  // a heredoc. For redirects we can ask the caller to check the file on disk.
  if (Array.isArray(command)) {
    if (!command.every(s => typeof s === 'string')) return [];
    if (!shell.test(command[0])) return [...command];
    if (command.length !== 3 || !['-lc','-c'].includes(command[1])) return [];
    command = command[2];
  }
  if (!string(command) || command.length > 500000) return [];
  const wrapped = /^(\S+) -l?c (['"])([\s\S]*)\2$/.exec(command.trim());
  if (wrapped && shell.test(wrapped[1])) command = wrapped[3];
  const body = command.includes('<<') ? command.split('\n', 1)[0] : command;
  if (body.length > 8192) return [];
  const input = body.trim().replace(/\|\s*(?:head|tail)(?:\s+-(?:n ?)?\d+)?$/, '');
  const tokens = /[ \t\r]+|&&|;|\n|>>?|<<|'[^'\n]*'|"[^"$\\\n]*"|[^\s'"`$;&|<>\\()]+/gy;
  const result = [];
  let end = 0;
  for (const token of input.matchAll(tokens)) {
    end = token.index + token[0].length;
    if (token[0] === '\n') result.push(';');
    else if (/^['"]/.test(token[0])) {
      const value = token[0].slice(1,-1);
      if ([';','&&','>','>>','<<'].includes(value)) return [];
      result.push(value);
    } else if (token[0].trim()) result.push(token[0]);
  }
  return end === input.length ? result : [];
}

function readSpec(argv) {
  const [tool, ...args] = argv;
  if (args.some(arg => [';', '&&', '>', '>>', '<<'].includes(arg))) return null;
  if (tool === 'cat') {
    if (args[0] === '--') args.shift();
    if (args.length && args.every(a => !a.startsWith('-'))) return { path: args.at(-1), line: 1, multi: args.length > 1 };
  } else if (tool === 'sed' && args[0] === '-n' && args.length === 3) {
    const range = /^(\d{1,8})(?:,(\d{1,8}|\$))?p$/.exec(args[1]);
    if (!range || !Number(range[1])) return null;
    const line = Number(range[1]);
    return { path: args[2], line, endLine: range[2] === '$' ? undefined : Math.max(line, Number(range[2] ?? line)) };
  } else if (['head','tail'].includes(tool) && args.length) {
    const options = args.slice(0,-1).join(' ');
    const count = options ? Number(/^(?:-n ?|-)(\d{1,8})$/.exec(options)?.[1]) : 10;
    if (!count) return null;
    return { path: args.at(-1), ...(tool === 'head' ? { line: 1, endLine: count } : { tailLines: count }) };
  } else if (['rg','grep'].includes(tool) && args.includes('-n') && args.length === 3) {
    return { path: args.at(-1), search: true };
  }
  return null;
}

const check = /^(?:node --(?:test|check)|(?:npm|yarn|pnpm|bun) (?:run )?(?:test|check|build|lint|typecheck)|(?:npx )?(?:tsc|eslint|vitest|jest|playwright test)|(?:python3? -m )?(?:unittest|pytest)|cargo (?:test|check|build)|go (?:test|build)|make)(?: |$)/;
const diagnostic = /^(?:[✔✓✖✗×√]\s|(?:ℹ|#) (?:tests|suites|pass|fail|skipped|duration_ms|cancelled|todo)\s+\d|(?:ok|not ok) \d+\b|(?:PASS\b|FAIL\b|Tests:|Test Suites:|Test Files|Ran \d+ tests?|test result:|error(?:\[\w+\])?:|warning:|built in |Compiled |Finished )|[\w./-]+\(\d+,\d+\): error TS\d+|=+ .*\d+ (?:failed|passed)|\d+ (?:failed|passed|passing|failing)\b)/i;

const tests = /^(?:node --test|(?:npm|yarn|pnpm|bun) (?:run )?test|(?:npx )?(?:vitest|jest|playwright test)|(?:python3? -m )?(?:unittest|pytest)|cargo test|go test)(?: |$)/;

// Count completed suite summaries, never checkmarks, command names or prose.
// In particular, a successful process with no tests isn't a passing suite.
function testResult(lines, item) {
  const counts = {};
  let summaries = 0, ambiguous = false;
  for (const line of lines) {
    const node = /^(?:ℹ|#) (tests|pass|fail|skipped|cancelled|todo)\s+(\d{1,8})$/.exec(line);
    if (node) {
      if (node[1] === 'tests') summaries++;
      if (Object.hasOwn(counts, node[1])) ambiguous = true;
      counts[node[1]] = Number(node[2]);
      continue;
    }
    // Jest, Vitest and pytest each report one delimited totals line.
    const summary = /^Tests:?\s+((?:\d{1,8} (?:passed|failed|skipped|todo)[,|\s]+)+)\(?(\d{1,8})(?: total|\))$/.exec(line)
      || /^=*\s*((?:\d{1,8} (?:passed|failed|skipped)(?:, | ))+)in [\d.]+s(?:\s*=+)?$/.exec(line);
    if (!summary) continue;
    summaries++;
    counts.pass = counts.fail = counts.skipped = counts.todo = 0;
    for (const [, n, key] of summary[1].matchAll(/(\d+) (passed|failed|skipped|todo)/g)) {
      counts[{passed:'pass',failed:'fail',skipped:'skipped',todo:'todo'}[key]] += Number(n);
    }
    counts.tests = Number(summary[2] ?? counts.pass + counts.fail + counts.skipped);
  }
  const { tests: total, pass: passed, fail: failed, skipped = 0 } = counts;
  const valid = !ambiguous && summaries === 1 && total === passed + failed + skipped && !counts.cancelled && !counts.todo;
  const failure = item.status === 'failed' || (Number.isInteger(item.exit_code) && item.exit_code !== 0) || failed > 0;
  const success = valid && passed > 0 && item.exit_code === 0 && completed(item.status)
    && !lines.some(line => /^(?:[✖✗×]\s|not ok |FAIL(?:ED)? )/.test(line));
  return { status: failure ? 'failed' : success ? 'passed' : 'incomplete',
    ...(valid && { total, passed, failed, skipped }) };
}

function command(item, started = false) {
  const exitCode = item.exit_code ?? (item.status === 'completed' ? 0 : null);
  let cwd = pathOf(item.cwd);
  const steps = [[]];
  for (const word of words(item.command)) {
    if (word === '&&' || word === ';') {
      if (steps.at(-1).length) steps.push([]);
    } else steps.at(-1).push(word);
  }
  if (!steps.at(-1).length) steps.pop();
  const argv = steps.pop() || [];
  let mixed = false;
  for (const step of steps) {
    if (step[0] === 'cd' && step.length === 2) {
      const dir = pathOf(step[1]);
      if (!dir || dir.startsWith('-')) return null;
      cwd = !cwd || dir.startsWith('/') ? dir : cwd + '/' + dir;
    } else if (step[0] !== 'export' || !step.slice(1).every(arg => /^[A-Za-z_]\w*=/.test(arg))) {
      // Only select the last file. The previous commands' stdout can never
      // be attributed to it, even when all of the steps were file reads.
      if (!readSpec(step)) return null;
      mixed = true;
    }
  }
  if (argv.length) argv[0] = argv[0].split('/').pop();
  const output = string(item.aggregated_output || item.stdout);
  // A pipeline's exit code belongs to its final filter, not the test runner.
  const source = Array.isArray(item.command) ? item.command.at(-1) : item.command;
  const single = !mixed && !argv.some(a => ['&&',';','>','>>','<<'].includes(a));
  const testing = single && tests.test(argv.join(' ')) && !string(source).includes('|');
  if (started) return testing ? { kind:'terminal', content:'Running tests', qa:{status:'running'} } : null;
  if (!testing && !Number.isInteger(exitCode)) return null;
  if (!testing && exitCode === 0 && completed(item.status)) {
    const redirect = argv.findIndex(arg => arg === '>' || arg === '>>');
    if (['cat','printf','echo','tee'].includes(argv[0])) {
      if (redirect > 0) return edit(argv[redirect + 1], cwd);
      if (argv[0] === 'tee' && argv.includes('<<')) return edit(argv[1], cwd);
    }
    const parsed = Array.isArray(item.parsed_cmd) ? item.parsed_cmd : [];
    const meta = parsed.findLast(part => part?.type === 'read' && pathOf(part.path));
    const spec = readSpec(argv) || (meta && { path: meta.path, multi: parsed.length > 1 });
    const path = pathOf(spec?.path);
    if (path && !imageFile.test(path)) {
      let line = spec.line;
      let content = mixed || spec.multi ? '' : output.slice(0,12000).replace(/\r?\n$/, '');
      // Reconstructing the input file would undo a pipe's output limit.
      if (!content.trim() && string(source).includes('|')) return null;
      if (spec.search) {
        const hit = /^(\d{1,8}):(.*)$/m.exec(content);
        if (!hit || !hit[2].trim()) return null;
        line = Number(hit[1]);
        spec.endLine = line;
        content = hit[2];
      }
      return { kind:'read', path, ...(cwd && { cwd }), ...(line && { line }),
        ...(spec.endLine && { endLine: spec.endLine }), ...(spec.tailLines && { tailLines: spec.tailLines }),
        ...(content && { content }) };
    }
  }
  if (!single || !check.test(argv.join(' '))) return null;
  const lines = linesOf(output.slice(-32000)).map(line => line.slice(0, 500).replace(/\x1b\[[0-9;]*m/g, '').trim());
  const diagnostics = lines.filter(line => diagnostic.test(line) || (testing && /^(?:Tests\s+\d|FAILED )/.test(line)));
  const rows = diagnostics.slice(-20);
  if (testing) {
    const failure = diagnostics.find(line => /^(?:[✖✗×]\s|not ok |FAIL(?:ED)? )/.test(line));
    if (failure && rows[0] !== failure) {
      if (rows.includes(failure)) rows.splice(rows.indexOf(failure), 1);
      rows.unshift(failure);
    }
  }
  const content = rows.map(line => line.slice(0, 240)).join('\n');
  if (testing) return { kind:'terminal', content: content || 'No test summary recorded', qa:testResult(lines, item) };
  return content ? { kind:'terminal', content, exitCode } : null;
}

function native(item) {
  if (item?.type === 'FileChange') return changes(item);
  if (item?.type === 'CommandExecution') return command(item);
  if (item?.type === 'ImageView' && completed(item.status) && /\.office\.(?:png|jpe?g|webp|svg)$/i.test(pathOf(item.path))) {
    return edit(item.path, pathOf(item.cwd));
  }
  if (item?.type === 'WebSearch' || (item?.type === 'Extension' && ['web.search','web_search'].includes(item.kind))) {
    const titles = Array.isArray(item.results) ? item.results.slice(0, 6).map(r => string(r?.title).trim().slice(0,160))
      .filter(title => title && !/https?:\/\//i.test(title)) : [];
    return titles.length ? { kind: 'web', content: titles.join('\n') } : null;
  }
  return null;
}

function parse(json) {
  try { return JSON.parse(json); } catch { return null; }
}

export class WorkEvents {
  pending = new Map();

  read(record) {
    const { type, payload: p } = record ?? {};
    if (!p) return null;
    if (type === 'event_msg') {
      if (['task_started','task_complete','task_failed','turn_aborted'].includes(p.type)) this.pending.clear();
      if (p.type === 'item_started' && p.item?.type === 'CommandExecution') return command(p.item, true);
      if (p.type === 'exec_command_begin') return command(p, true);
      if (p.type === 'item_completed') return native(p.item);
      if (p.type === 'exec_command_end') return command(p);
      if (p.type === 'patch_apply_end' && p.success === true) return changes(p);
      return null;
    }
    if (type !== 'response_item') return null;
    if (p.type === 'image_generation_call' && p.status === 'completed' && string(p.result)) {
      return { kind: 'image', content: p.result };
    }
    // Older runtimes also emit paired tool calls. Bind results by call ID
    // inside one work turn. Never consider generic exec wrappers or messages.
    const id = string(p.call_id);
    if (!id || id.length > 256) return null;
    if (['function_call','custom_tool_call'].includes(p.type)) {
      let call;
      const args = p.type === 'function_call' && string(p.arguments).length <= 500000 && parse(p.arguments);
      if (p.name === 'apply_patch') {
        const patch = directPatch(p.input || args?.input || args?.patch);
        if (patch) call = { patch };
      } else if (['exec_command','shell_command','shell'].includes(p.name) && args) {
        call = { command: args.cmd || args.command, cwd: args.workdir || args.cwd };
      }
      this.pending.delete(id);
      if (call) this.pending.set(id, call);
      if (this.pending.size > 16) this.pending.delete(this.pending.keys().next().value);
      return null;
    }
    if (!['function_call_output','custom_tool_call_output'].includes(p.type)) return null;
    const call = this.pending.get(id);
    this.pending.delete(id);
    if (!call) return null;
    const raw = string(p.output);
    if (call.patch) return /^Success\. Updated the following files/.test(raw) ? call.patch : null;
    const data = raw.startsWith('{') && parse(raw);
    if (Number.isInteger(data?.metadata?.exit_code)) {
      return command({ ...call, exit_code: data.metadata.exit_code, aggregated_output: data.output });
    }
    const match = /^Process exited with code (\d+)\r?\n(?:Original token count: \d+\r?\n)?Output:\r?\n/m.exec(raw);
    return match ? command({ ...call, exit_code: Number(match[1]), aggregated_output: raw.slice(match.index + match[0].length) }) : null;
  }
}
