<p align="center">
  <img src="docs/images/mark.svg" width="72" alt="Pixel office cat">
</p>
<h1 align="center">Live Desks for Codex</h1>
<p align="center"><b>Watch your Codex subagents at work beside your chat.</b></p>
<p align="center">
  <a href="https://desm-it.github.io/codex-office/demo/?v=0.1.7">Try the interactive demo</a> ·
  <a href="https://desm-it.github.io/codex-office/">Quick-start guide</a> ·
  <a href="#install">Install</a> ·
  <a href="https://github.com/desm-it/codex-office/releases/latest?source=office-017">Releases</a>
</p>

[![Click for demo — some of the River Line team are at work while others take a break](docs/images/overview-demo.png)](https://desm-it.github.io/codex-office/demo/?v=0.1.7)

## Quick start

1. **Visit River Line.** [Open the interactive demo](https://desm-it.github.io/codex-office/demo/?v=0.1.7) and meet a fictional team building a train planner. The demo runs in your browser without an install.
2. **Follow a test from Kit’s desk.** Click Kit’s desk on the floor or the arrow on Kit’s card. Around 21 seconds in, a keyboard focus check fails. Watch the test results update as all four checks pass on the next run. Open another desk to see a design draft or a code change.
3. **Try the same thing in a project of your own.** [Install the skill](#install) and open a fresh local project chat in the Codex desktop app on macOS. Invoke `$codex-office` and ask Codex to assign two native subagents a read-only review. Open their desks to follow the work as Codex records it.

The installed viewer opens beside your chat under the name **Codex Office**. Each office follows one local conversation with space for Codex and up to eight subagents. The app controls subagent availability.

**New in v0.1.7** · Codex [checks who’s available throughout the project](#how-codex-chooses-the-team). On a website build, a designer and developer can work in parallel. As teammates finish, Codex gives them the next suitable task or brings in a missing specialist. No project `AGENTS.md` is required. [Update an existing office](#update).

## Install

**macOS preview for local Codex project chats.** Use the Codex desktop app with native subagents available in your chat. The standalone skill needs no separate Codex CLI, API key or npm install.

Paste this into the Codex app to install the [latest stable release](https://github.com/desm-it/codex-office/releases/latest?source=office-017). Review the files and approve installation if prompted.

```text
Install the codex-office skill from https://github.com/desm-it/codex-office/releases/latest/download/codex-office.zip?source=office-017 into ~/.agents/skills/codex-office. Verify the ZIP against https://github.com/desm-it/codex-office/releases/latest/download/SHA256SUMS?source=office-017 and inspect the skill before installing. Keep my projects unchanged.
```

Open a fresh local project chat. Type **`$codex-office`** or search for **codex-office** in the slash menu. Restart the desktop app if the skill hasn't appeared yet.

> **Try this**<br>
> $codex-office Open the office. Start two native subagents together for a read-only review. Have Nora map the most important user flow and Sam check the tests. Start with a short brainstorm. Pass Nora’s findings to Sam so he can check the gaps, then summarize their recommendations.

Opening the office alone creates no agents. To use it elsewhere, open that project’s local chat and invoke `$codex-office` with a task. The workflow respects that project’s existing instructions and requires no configuration files in the project. Ask Codex to close the office when you’re done.

### Update

You can upgrade directly from any earlier version, including **v0.1.6**. The update keeps your local review history.

1. In each chat with an open office, ask Codex to stop its local viewer. Closing the tab alone leaves the old viewer running for up to five minutes.
2. For the standalone skill, repeat the [install prompt](#install) and ask Codex to replace only `~/.agents/skills/codex-office`. If you installed through the marketplace, use the marketplace steps below.
3. Open a fresh local project chat and invoke `$codex-office` or the plugin's **open** skill. The viewer now loads the updated files.

<details>
<summary><b>Install manually or update</b></summary>

1. Download [codex-office.zip](https://github.com/desm-it/codex-office/releases/latest/download/codex-office.zip?source=office-017) and [SHA256SUMS](https://github.com/desm-it/codex-office/releases/latest/download/SHA256SUMS?source=office-017). Run `LC_ALL=C shasum -a 256 -c SHA256SUMS` in the download folder. Continue only if it prints `codex-office.zip: OK`.
2. Unzip it and inspect [the skill](plugins/codex-office/SKILL.md), [launcher](plugins/codex-office/open.sh), [viewer service](plugins/codex-office/office.mjs), [session reader](plugins/codex-office/feed.mjs), [work events](plugins/codex-office/work-events.mjs), [file previews](plugins/codex-office/screens.mjs), [image handling](plugins/codex-office/visuals.mjs) and [review storage](plugins/codex-office/reviews.mjs). In Finder press ⇧⌘G, enter `~/.agents/skills` and create the folder if needed.
3. Put the **codex-office** directory inside it. The resulting path should be `~/.agents/skills/codex-office/SKILL.md`. To update, stop any open viewers and replace just this skill folder.
4. Start a new local chat. For troubleshooting, [Codex skill discovery](https://learn.chatgpt.com/docs/build-skills) explains personal and project skills.

</details>

<details>
<summary><b>Optional plugin marketplace</b></summary>

If you already use the Codex CLI, you can install the [marketplace plugin](.agents/plugins/marketplace.json) through a [local marketplace](https://developers.openai.com/plugins/build/plugins). Choose one installation method.

**For updates only**, close your offices and run `codex plugin marketplace remove desm-it` first. Codex requires removing the old marketplace pin before switching tags.

For both installation and updates, run these commands in Terminal. They resolve GitHub's latest stable release and pin the marketplace to that tag.

```sh
release=$(curl -fsSL -o /dev/null -w '%{url_effective}' "https://github.com/desm-it/codex-office/releases/latest?source=office-017&install=$(date +%s)") &&
codex plugin marketplace add desm-it/codex-office --ref "${release##*/}" &&
codex plugin add codex-office@desm-it
```

Open a fresh chat and choose the plugin's **open** skill. The marketplace variant and standalone skill use the same local viewer.

</details>

## How Codex chooses the team

The [skill](plugins/codex-office/SKILL.md) tells Codex to check the app’s Subagents list and this chat’s `roster` on each request or follow-up, when someone finishes or gets blocked, and when a dependency is ready. Codex checks again before writing code or waiting for results. Specialists take on substantial design and development work. Codex coordinates the team, reviews and integrates their work, makes small fixes and verifies the result.

**Building an online store** starts with two assignments, even if the team has already brainstormed.

- The **designer** produces mobile and desktop layouts, product cards and empty-cart states.
- The **engineer** builds the cart logic and tests in parallel, then uses the designs to implement the storefront and checkout.

When the first layout is ready, Codex reviews it and passes the approved design to the engineer. Codex reviews and grades completed work before reassigning a teammate. It gives the next task to a qualified idle teammate first. If the team needs a different specialist and the app has capacity, Codex starts a new native agent.

The office shows up to eight desks. The app determines how many agents can work at once. A third teammate could test the cart while the engineer builds the storefront. If all slots are full or a task needs input, Codex queues it. Teammates can stay idle when all remaining work already has an owner or needs input.

The `roster` command shows visible desks, known tiers, assignment status and review totals. It leaves out screen contents, messages and review notes.

| Task complexity | Preferred tier | Reasoning effort | Example |
| --- | --- | --- | --- |
| Routine | Luna ($) | Low | Check links or run known tests |
| Low | Terra ($$) | Medium | Fix a contained layout bug |
| Medium | Sol ($$$) | Medium | Implement a feature and its integration tests |
| High | Astra ($$$$) | High | Trace a failure across multiple services |

These are preferences for the native agent tools. Your choices, model availability and the host’s permissions take precedence. When a requested setting is unavailable, Codex can use a suitable alternative or inherit the defaults. Badges reflect recorded tiers. The viewer cannot change models or increase concurrency.

Before an authorized release, Codex asks an independent reviewer to check the candidate or explains if it must run the checks itself.

## What you see

The [interactive demo](https://desm-it.github.io/codex-office/demo/?v=0.1.7) uses **River Line**, a fictional transit project. The local office follows the native subagents in your own chat.

### Meetings and handoffs

**Open Codex’s card during the kickoff.** The slides show the shared goal and each participant’s assignment. In the demo, Juno takes the route map and Aya takes the station signs. Bo stays out of the meeting because his data checks are already done.

[![Codex presents Juno and Aya’s assignments in the meeting room](docs/images/brainstorm.png)](https://desm-it.github.io/codex-office/demo/?v=0.1.7)

A prompt gets one kickoff when at least two native agents start within 45 seconds of the first assignment. Returning agents count too. The slides use the brief and assignment labels supplied by Codex, with roles as a fallback. The agents keep working while the animation plays.

**Follow the folder.** About 29 seconds into the demo, Aya brings the River Line artwork to Juno. A few seconds later Theo walks over with a sealed envelope.

[![Aya hands Juno a folder labeled River Line station artwork](docs/images/handoff.png)](https://desm-it.github.io/codex-office/demo/?v=0.1.7)

- **Folders** show a code, design or report handoff that Codex [confirms after sharing the result](plugins/codex-office/SKILL.md#brainstorm-and-share-work). Editing the same file never triggers a handoff on its own.
- **Envelopes** show a recorded peer message. The animation uses the sender and recipient, keeping the message itself private.

**Hear the team’s decision.** Near the two-minute mark, Pip, Aya and Zoe discuss a tight connection. The projector cycles through their ideas and the final decision. Remy and Kit then join a smaller general meeting to review the last train alert.

[![Zoe suggests showing walk time alongside color in the transfer brainstorm](docs/images/discussion.png)](https://desm-it.github.io/codex-office/demo/?v=0.1.7)

In your own chat, Codex supplies short public summaries of a real exchange using `meeting brainstorm` or `meeting general`. Private messages stay sealed. The meeting can replace an opening deck that hasn’t started or play after it.

The viewer sends no files or messages. It remembers which scenes you’ve seen in the tab so a refresh won’t replay them.

### Around the floor

[![Juno’s code, Aya’s River Line artwork and Kit’s test results in the demo](docs/images/cards.png)](https://desm-it.github.io/codex-office/demo/?v=0.1.7)

Use the arrow on a screen to inspect it. About 53 seconds in, click the **!** on Remy’s card to see what’s missing from the last train alert. Look for Kit carrying a USB stick to the server rack, then watch Remy meet Codex and take the revised alert back to the printer. The demo repeats every 2 minutes and 48 seconds.

| In Codex | On the floor |
| --- | --- |
| You give Codex a task | Its card shows the main task, named assignments and current activity |
| A native subagent starts | A named employee arrives and takes a desk |
| Two or more workers start on one prompt | Codex leads a brainstorm with slides showing the brief and assignments |
| A worker sends a teammate a direct message | The sender takes a message to the recipient’s desk |
| Codex reports a work handoff | The sender delivers a labeled design, code or report folder |
| It reads a project file | The screen scrolls through a file excerpt |
| It applies a patch | The editor types the actual added lines with nearby context |
| It runs checks | The terminal shows selected build and test diagnostics |
| It shares a design | The screen displays the artwork and follows revisions |
| It completes a turn | The agent prints the result and Codex visits the desk |
| Codex reports a successful deployment of approved work | The employee carries a USB stick to the server rack |
| Codex grades a delivery | A speech bubble shows the verdict and the employee's score updates |
| It receives more work | Codex briefs the same employee at their desk |
| It stops or reports an error | Its card shows that the work needs attention |
| The viewer loses its connection | The last scene stays visible and reconnects |

### Test results and task board

[![Kit’s keyboard checks fail once and pass on the next run](docs/images/qa.png)](https://desm-it.github.io/codex-office/demo/?v=0.1.7)

Watch Kit’s desk at about 21 seconds. One keyboard check fails, the runner starts again, and all four checks pass. The viewer recognizes supported Node, Jest, Vitest and pytest summaries. A live indicator appears when the app records a test start. Missing or partial results stay unconfirmed.

Open Codex’s card to see all assignments for this prompt, including late arrivals. Previous workers keep their desks. A **?** means the delivery awaits a review. Only an approving grade for that assignment earns a **✓**. A failed task or requested revision gets **!**.

### Live previews

[![Three successive previews of Aya’s River Line design, from early study to finished artwork](docs/images/drafts.png)](https://desm-it.github.io/codex-office/demo/?v=0.1.7)

The viewer checks for new work about every 600 ms while the team is active. Codex records edits in batches, so typing replays the latest addition after a successful operation. The tiny monitors use the same available previews as the cards, including miniature artwork, code, reading and test results. Desk animations pause when the worker steps away. A new task starts with a clean screen. Unsupported tools can show an activity label or the last available preview.

For design work, ask the agent to share intermediate exports. The viewer can show image writes, supported generated images and screenshots of a rendered component. For an explicit handoff, the agent can inspect a project file named `layout.office.png` with `view_image`. Saving revisions to the same file updates the screen. Supported images include PNG, JPEG, WebP and a restricted subset of static SVG. The viewer never runs project HTML or JavaScript.

### Performance reviews

<a href="https://desm-it.github.io/codex-office/demo/?v=0.1.7"><img align="right" width="268" src="docs/images/performance.png" alt="Juno's score, review count and comparison with the River Line team"></a>

Click the **face** on a card to see the score, number of reviews, points per review and team comparison. Try Juno's face in the [demo](https://desm-it.github.io/codex-office/demo/?v=0.1.7).

Codex checks a delivery before explicitly grading it. Each completed turn can receive one grade. Printing a result earns no points. Blocked, interrupted or unassessable work stays unscored.

| Review | Points |
| --- | ---: |
| Excellent on the first pass | +2 |
| Acceptable work or a verified revision | +1 |
| Changes needed | 0 |
| Poor work | −1 |

The face compares points per review with the average of other reviewed employees on the floor. Each coworker counts equally. A gap of 0.1 points or less, or too little data to compare, gives a neutral face.

After 30 seconds of quiet, Codex can invite a sad teammate to the corner office for a pep talk. A completed chat can lift their mood for three minutes. Click the face to see the unchanged numbers. The same person gets at least 15 minutes between pep talks. The office never fires a native agent.

<br clear="right">

Click **!** to read the issue and the requested fix. Codex can mark a verified correction on a later delivery. The badge stays until Codex and the employee finish a [check-in in the corner office](docs/images/check-in.png). Keep the viewer visible while the team is idle to see it. Interruptions leave the warning in place. A check-in never changes the score, deploys work or dismisses a native agent.

### The USB trip

When approved work goes live, Codex can report the verified deployment to the office. The employee picks up a USB stick, walks to the rack and plugs it in. Watch for the green checkmark, confetti and a quick cheer from the team. The celebration respects reduced motion. Tests and reviews alone leave the USB at the desk. The viewer has no deployment permissions.

[![Kit at the rack as Codex congratulates the team on a verified release](docs/images/release.png)](https://desm-it.github.io/codex-office/demo/?v=0.1.7)

### Around the office

The office follows your local clock. Overhead lighting stays bright enough to work at night, with warm floor lamps in the lounge and meeting room. Look for a tree in December, egg baskets around Easter and pumpkins in late October. When someone sits down in the lounge, the TV cycles through cartoons, news and stocks across breaks.

### Usage and tokens

[![Example usage meter at 36 percent of a five-hour window](docs/images/usage.png)](https://desm-it.github.io/codex-office/demo/?v=0.1.7)

The meter shows the **percentage used** in the primary Codex limit window last reported by the parent chat. Hover for the reset time. Usage can lag until Codex writes another update. The bar disappears if the window expires, the connection drops or the chat has no compatible limit data.

The viewer makes no separate account or CLI request. It omits secondary limits, plan and credit balances. Token counts come from available thread counters. Dollar signs indicate the model class when known. Neither measures actual spend.

## How it works

The skill asks Codex to open a local browser tab beside the conversation. The launcher tries Node bundled with the desktop app first, then Node 20+ on PATH. The viewer is a small JavaScript process using Node built-ins. It never starts model workers. Only Codex manages [native subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents).

- The viewer uses the invoking chat's `CODEX_THREAD_ID`, verifies the project path and follows child-start events. It checks each child's identity and parent before adding a desk. Recently active unrelated chats cannot take over.
- It reads local Codex JSONL session records incrementally from the configured Codex home. This file format is an implementation detail and can change. Unsupported clients, cloud chats, missing history or different workspaces may leave desks empty.
- It listens on a random loopback port with a private URL. Keep that URL private. The page can show local source excerpts, images, selected diagnostic lines, search result titles, progress notes and token counts. The viewer skips hidden files and common credential paths, masks common secrets and excludes raw prompts, command lines and reasoning. Filtering is best effort. Check text and visible image content before sharing your screen.
- The local viewer serves its own assets. It sends nothing to this website. The public demo runs entirely on example data. Codex itself continues to use your normal model settings and permissions.
- The tab remembers up to 60 opaque IDs per scene type in session storage so refreshing the page won't replay a meeting, handoff or USB trip.
- Closing the tab lets the viewer expire after five minutes without polling. A private connection file lives under `~/.codex-office/run` while active. Labels are in memory. Scores and feedback are saved locally per project and chat under `~/.codex-office/reviews`. Removing that folder clears the review history for all offices.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| No desks occupied | Ask explicitly for native subagents. Confirm they appear in the app's Subagents list in this chat. |
| No panel | Ask Codex to reopen Office in the built-in browser or use the private local link. Switch the tab to split view. |
| No matching session | Use a local desktop chat with an open project. Launch from the original project folder. Don't point the viewer at a different chat. |
| Node unavailable | Update the desktop app or install [Node.js](https://nodejs.org/) 20+. The bundled runtime's location varies by desktop build. |

To uninstall, ask Codex to close each office, then remove only `~/.agents/skills/codex-office`. If you chose the marketplace, remove the plugin in the app and remove its marketplace if no longer used. No project cleanup is required.

## Development

Run `node --test` from the repository root with Node 20+. Tests use temporary homes and synthetic session files. Run `sh scripts/package.sh` to refresh the Pages demo and produce the ZIP and checksum in `dist/`. The demo also works by serving `docs/` with any local static server and opening `/demo/`.

Inspired by [Pixel Office](https://github.com/frankshane/pixel-office) and its local browser approach. Live Desks for Codex uses its own game artwork and follows a specific conversation.

An independent project by [desm-it](https://github.com/desm-it). Unaffiliated with OpenAI.
