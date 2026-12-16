<p align="center">
  <img src="docs/images/mark.svg" width="72" alt="Pixel office cat">
</p>
<h1 align="center">Codex Office</h1>
<p align="center"><b>Watch your Codex subagents at work beside your chat.</b></p>
<p align="center">
  <a href="https://desm-it.github.io/codex-office/">Website</a> ·
  <a href="https://desm-it.github.io/codex-office/demo/">Try the live demo</a> ·
  <a href="#install">Install</a> ·
  <a href="https://github.com/desm-it/codex-office/releases/latest?source=install">Releases</a>
</p>

[![An eight-person demo crew building a transit planner in Codex Office](docs/images/overview.png)](https://desm-it.github.io/codex-office/demo/)

Give Codex a task, ask it to split the work, and watch the same subagents you see in the app take their desks. Click a person to see their assignment, recent activity and reported tokens. When work finishes, the employee visits the printer and Codex walks over to review.

**One local chat per office.** Open another project or a second conversation without moving the first crew. Eight employee desks surround a glass corner office. There's a coffee pot, a meeting room, a break corner, a cat and a goldfish.

## Install

**macOS preview** · Local Codex project chat · No separate Codex CLI, API key, npm install or login service.

Paste this into the Codex app to install the [latest stable release](https://github.com/desm-it/codex-office/releases/latest?source=install). Review the files and approve installation if prompted.

```text
Install the codex-office skill from https://github.com/desm-it/codex-office/releases/latest/download/codex-office.zip?source=install into ~/.agents/skills/codex-office. Verify the ZIP against https://github.com/desm-it/codex-office/releases/latest/download/SHA256SUMS?source=install and inspect the skill before installing. Keep my projects unchanged.
```

Open a fresh local project chat. Type **`$codex-office`** or search for **codex-office** in the slash menu. Restart the desktop app if the skill hasn't appeared yet.

> **Try this**<br>
> $codex-office Open the office. Have two native subagents review this project in parallel. Ask Nora to explain the architecture and Sam to identify gaps in the tests. Report their findings without editing files.

Opening the office alone creates no agents. Give assignments in chat. Ask Codex to close the office when you're done.

**Updating from v0.1.0?** Version 0.1.1 fixes missing desks for native subagents on some Codex app builds. Ask Codex to close each open office first. For the standalone skill, repeat the install prompt above and ask Codex to replace only `~/.agents/skills/codex-office`. Reopen the office with `$codex-office`. If you installed through the marketplace, follow its update steps below instead.

<details>
<summary><b>Install manually or update</b></summary>

1. Download [codex-office.zip](https://github.com/desm-it/codex-office/releases/latest/download/codex-office.zip?source=install) and [SHA256SUMS](https://github.com/desm-it/codex-office/releases/latest/download/SHA256SUMS?source=install). Run `LC_ALL=C shasum -a 256 -c SHA256SUMS` in the download folder. Continue only if it prints `codex-office.zip: OK`.
2. Unzip it and inspect [the skill](plugins/codex-office/SKILL.md), [launcher](plugins/codex-office/open.sh) and [viewer service](plugins/codex-office/office.mjs). In Finder press ⇧⌘G, enter `~/.agents/skills` and create the folder if needed.
3. Put the **codex-office** directory inside it. The resulting path should be `~/.agents/skills/codex-office/SKILL.md`. To update, stop any open viewers and replace just this skill folder.
4. Start a new local chat. For troubleshooting, [Codex skill discovery](https://learn.chatgpt.com/docs/build-skills) explains personal and project skills.

</details>

<details>
<summary><b>Optional plugin marketplace</b></summary>

If you already use the Codex CLI, you can install the [marketplace plugin](.agents/plugins/marketplace.json) instead of the standalone ZIP. Choose one installation method.

**For updates only**, close your offices and run `codex plugin marketplace remove desm-it` first. Codex requires removing the old marketplace pin before switching tags.

For both installation and updates, run these commands in Terminal. They resolve GitHub's latest stable release and pin the marketplace to that tag.

```sh
release=$(curl -fsSL -o /dev/null -w '%{url_effective}' "https://github.com/desm-it/codex-office/releases/latest?install=$(date +%s)") &&
codex plugin marketplace add desm-it/codex-office --ref "${release##*/}" &&
codex plugin add codex-office@desm-it
```

Open a fresh chat and choose the plugin's **open** skill. The marketplace variant and standalone skill use the same local viewer.

</details>

## What you see

[![Two employee cards from the fictional River Line project](docs/images/cards.png)](https://desm-it.github.io/codex-office/demo/)

| In Codex | On the floor |
| --- | --- |
| A native subagent starts | A named employee arrives and takes a desk |
| It reports progress or runs a tool | Its card shows a short update or activity category |
| It completes a turn | A printout and desk visit acknowledge the result |
| It receives more work | The same agent returns to work |
| It stops or reports an error | Its card shows that the work needs attention |
| The viewer loses its connection | The last scene stays visible and reconnects |

The website and screenshots use a **fictional transit project** with example code and drawings. The installed skill follows actual local activity. It shows short plain-text updates, not raw code or terminal output. Tokens come from available thread counters, and dollar signs indicate a model class. Neither is a bill. Office animations are visual cues. They never approve, score, deploy or alter work.

## How it works

The skill asks Codex to open a local browser tab beside the conversation. The launcher tries Node bundled with the desktop app first, then Node 20+ on PATH. The viewer is a small JavaScript process using Node built-ins. It never starts model workers. Only Codex manages [native subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents).

- The viewer uses the invoking chat's `CODEX_THREAD_ID`, verifies the project path and follows child-start events. It checks each child's identity and parent before adding a desk. Recently active unrelated chats cannot take over.
- It reads local Codex JSONL session records incrementally from the configured Codex home. This file format is an implementation detail and can change. Unsupported clients, cloud chats, missing history or different workspaces may leave desks empty.
- It listens on a random loopback port with a private URL. Keep that URL private. The page can show a project name, team labels, assistant progress excerpts and token counts. Excerpts may contain sensitive text. The viewer excludes raw prompts, tool arguments, tool results and reasoning from its feed.
- The local viewer serves its own assets. It sends nothing to this website. The public demo runs entirely on example data. Codex itself continues to use your normal model settings and permissions.
- Closing the tab lets the viewer expire after five minutes without polling. A private connection file lives under `~/.codex-office/run` while active. History remains in Codex. Labels are in memory.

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

Inspired by [Pixel Office](https://github.com/frankshane/pixel-office) and its local browser approach. Codex Office uses its own game artwork and follows a specific conversation.

An independent project by [desm-it](https://github.com/desm-it). Unaffiliated with OpenAI.
