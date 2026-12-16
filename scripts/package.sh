#!/bin/sh
# Build the standalone skill and the static demo from the same source.
set -eu
cd "$(dirname "$0")/.."
staging=$(mktemp -d)
trap 'rm -rf "$staging"' EXIT
base=$PWD
src=plugins/codex-office
dest=$staging/codex-office
mkdir -p "$dest/viewer" docs/demo dist
cp "$src"/SKILL.md "$src"/open.sh "$src"/office.mjs "$src"/feed.mjs "$dest/"
for asset in "$src"/viewer/*.mjs "$src"/viewer/*.html "$src"/viewer/*.svg "$src"/viewer/*.css; do
  cp "$asset" "$dest/viewer/"
  cp "$asset" docs/demo/
done
(cd "$staging" && zip -q -X -r codex-office.zip codex-office)
mv "$staging/codex-office.zip" dist/
(cd dist && LC_ALL=C shasum -a 256 codex-office.zip > SHA256SUMS)
