#!/bin/sh
set -eu
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
for runtime in /Applications/ChatGPT.app/Contents/Resources/node /Applications/Codex.app/Contents/Resources/node "$HOME/Applications/ChatGPT.app/Contents/Resources/node" "$HOME/Applications/Codex.app/Contents/Resources/node" "$(command -v node || true)"; do
  if [ -x "$runtime" ] && "$runtime" -e 'process.exit(Number(process.versions.node.split(".")[0]) < 20 ? 1 : 0)' 2>/dev/null; then
    exec "$runtime" "$here/office.mjs" "$@"
  fi
done
echo 'Codex Office needs Node 20+. Update the desktop app or install Node from nodejs.org.' >&2
exit 1
