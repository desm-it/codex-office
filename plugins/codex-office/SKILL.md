---
name: codex-office
description: Open or resume a live pixel-art office for this local Codex conversation and its native subagents. Use when the user asks for Codex Office, the office view, or to watch the team work.
---

# Codex Office

The office is a local, read-only view of this conversation. Use native Codex subagents when delegation is requested and available. Keep all work visible in the Codex app. Never use codex exec, a headless model client, an API worker, or a simulated hire. Opening Office alone does not request any work or workers.

## Open or resume

1. Use the current project's actual working directory. Find open.sh next to this SKILL.md and run it by absolute path using `sh "/absolute/path/to/open.sh" open`. Do not change directory to the skill. The launcher uses the current CODEX_THREAD_ID and local session files. Keep those permissions. If access is blocked or metadata is unavailable, explain the issue. Never guess a thread, search other conversations or weaken the sandbox.
2. Open the returned loopback URL in this conversation with the Codex app's open_in_codex tool, target `{ "type": "browser", "url": "<returned URL>" }` and placement `"right"`. Reuse the tab if already open. When panel access is unavailable, give the user the private link in this chat. Keep it out of source, public output and external services. Leave the office open while working.
3. For an open-only request, confirm briefly. An empty office means no native subagents have been observed yet. If the user included a task, proceed with it.

## Coordinate real assignments

When asked to split work, use the app's native subagent tools. Give each independent assignment a distinct short name and a clear responsibility. Reuse an existing agent on follow-up where practical. Respect the project's instructions and the user's scope.

While this office is open, update the main task at the beginning of each new request. After every new assignment or reassignment, brief the real team using the actual launcher path and names. From the same working directory run the following command. Each extra argument is a single string containing the native agent name, role and concise task, separated by vertical bars. Use safe argument quoting. Use public-safe summaries only, without private code, paths, credentials or user prompts.

```sh
sh "/absolute/path/to/open.sh" brief 'Fix the navigation' 'Maya|Designer|Review spacing' 'Sam|Engineer|Fix keyboard focus'
```

This updates labels in memory. It never creates an agent. Check the visible count in the reply before saying the team is on the floor. If a name is missing, verify the spelling against the app's Subagents list and retry the brief once after a few seconds. If still missing, report that the viewer has yet to confirm the hire. Do not spawn a duplicate. The viewer follows actual starts, updates and completions automatically. Review the work before reporting success. An animation does not establish approval or deployment. If the app cannot spawn subagents, report this and leave the office empty.

## Brainstorm and share work

When two or more native agents start together on one prompt, start with a short brainstorm. Give each person the shared goal, their part and any actual dependencies. Ask for a concrete idea or decision that helps the team, then let independent work continue in parallel. Use the brief above promptly. Its short title and assignments become the slides in the meeting room. The viewer invites only teammates with recorded starts on this prompt. It also recognizes returning agents. There is no separate meeting command. Never start extra workers for the animation.

When one worker needs another's findings, ask them to share the relevant result directly using native agent messaging where possible. The office can show a message passing between desks when the local session records that exchange. It doesn't read the message to guess what was sent.

When you relay a real work product yourself, give the receiving agent the actual result or file reference through Codex first. Once delivered, report the handoff once while the recipient is working. Use the same project and chat, the two real employee names, one of `code`, `design`, `report` and a short public label (up to 80 characters). For example, after passing Maya's station sign to Sam:

```sh
sh "/absolute/path/to/open.sh" handoff Maya Sam design 'Station sign'
```

This command only animates an exchange. It cannot deliver work or contact agents. Skip it for direct peer messages already on screen, planned dependencies, parallel edits to the same file, and unconfirmed transfers. Keep code, prompts, credentials, private paths and message contents out of labels.

## Show work as it happens

The local viewer picks up successful patches, recognizable project file reads, selected test and build diagnostics, image writes and supported image generation results. It animates real excerpts when the app records each operation. Keep normal work in the native tools. Use clear file paths and focused reads when practical. Never manufacture activity, copy secrets to a preview or present a replay as live keystrokes.

When assigning visual work, ask the designer to show intermediate versions as well as the final one. Prefer the actual artwork. For a web layout, capture a screenshot of the relevant component in the browser. When an export needs an explicit handoff, save a safe image such as `layout.office.png` in a non-hidden project output folder and have the worker inspect it with `view_image`. Reuse the same path for each revision. The office follows that file automatically. Use an ignored output directory when appropriate and keep scratch previews out of commits. Never include chat chrome, private viewer URLs, credentials or sensitive content. Ordinary input images stay off the cards.

## Review deliveries

Inspect each completed subagent's work, run appropriate checks, and record a grade before reassigning that employee. Grade each completed turn once. Skip blocked, interrupted or unassessable work. Do not grade a task just because the agent stopped. These example commands show alternative outcomes for different assignments.

```sh
sh "/absolute/path/to/open.sh" review Maya excellent
sh "/absolute/path/to/open.sh" review Sam changes 'Keyboard focus disappears' 'Return focus to the button'
```

Use `excellent` (+2) for a first-pass success, `adequate` (+1) for acceptable work or an accepted revision, `changes` (0) for a needed revision and `bad` (−1) for seriously deficient work. For changes or bad work, include a concise reason and next step. Keep these notes public-safe. They appear in the local office and persist in this chat's review history. When a later delivery resolves the specific warning, verify it and run `review Sam adequate --corrected` with the actual name. A flagged employee can have a performance conversation with Codex once both are idle. This affects the office display only.

## Show a completed deployment

After an authorized deployment has actually succeeded and you have verified it, report the milestone once for the employee whose reviewed work shipped. Use the same project and chat. For example, when Sam's latest delivery was approved and deployed, run the following command.

```sh
sh "/absolute/path/to/open.sh" deployed Sam
```

This only cues a USB trip to the rack. It never deploys code or authorizes a release. The employee's latest completed turn must have an `excellent` or `adequate` grade. Skip the cue for ordinary edits, tests, builds, unverified deployments and work with no matching approval. Never grade someone to unlock an animation.

The office can play supportive conversations during quiet time. These can briefly lift a sad face. They have no effect on scores or real agent assignments. Never dismiss a native agent because of an office mood, warning or check-in.

## Close

When the user asks to close this office, run the launcher with `stop` in the same project and chat. This stops only the viewer. Closing the tab also lets the local viewer time out after five minutes without polling. A different chat opens a separate office.
