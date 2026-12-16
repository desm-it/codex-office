#!/bin/sh
# Build the standalone skill and the static demo from the same source.
set -eu
cd "$(dirname "$0")/.."
staging=$(mktemp -d)
trap 'rm -rf "$staging"' EXIT
src=plugins/codex-office
dest=$staging/codex-office
mkdir -p "$dest/viewer" docs/demo dist
cp "$src"/SKILL.md "$src"/open.sh "$src"/office.mjs "$src"/feed.mjs "$src"/reviews.mjs "$dest/"
cp "$src"/screens.mjs "$src"/work-events.mjs "$src"/visuals.mjs "$dest/"
for asset in "$src"/viewer/*.mjs "$src"/viewer/*.html "$src"/viewer/*.svg "$src"/viewer/*.css; do
  cp "$asset" "$dest/viewer/"
  cp "$asset" docs/demo/
done
# Keep the public demo's module graph and styles on the same release, even
# when a returning visitor still has an older copy of a dependency cached.
node --input-type=module <<'JS'
import {readFileSync, readdirSync, writeFileSync} from 'node:fs';
const {version} = JSON.parse(readFileSync('plugins/codex-office/plugin.json'));
const file = 'docs/demo/index.html';
const modules = readdirSync('plugins/codex-office/viewer').filter(name => name.endsWith('.mjs'));
const imports = Object.fromEntries(modules.map(name => ['./' + name, './' + name + '?v=' + version]));
const html = readFileSync(file, 'utf8')
  .replace(/\.(css|mjs)"/g, '.$1?v=' + version + '"')
  .replace('<script type="module"', '<script type="importmap">' + JSON.stringify({imports}) + '</script>\n  <script type="module"');
writeFileSync(file, html);
JS
(cd "$staging" && zip -q -X -r codex-office.zip codex-office)
mv "$staging/codex-office.zip" dist/
(cd dist && LC_ALL=C shasum -a 256 codex-office.zip > SHA256SUMS)
