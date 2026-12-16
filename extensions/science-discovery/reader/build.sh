#!/usr/bin/env bash
set -eu
base=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
sd=$(CDPATH= cd -- "${1:?Pass the ScienceDiscovery checkout directory}" && pwd)
cd "$base"
dst=$(mktemp -d)
trap 'rm -rf -- "$dst"' EXIT
cp -r "$sd/apps/desktop/src" "$dst/src"
ln -s "$sd/apps/desktop/node_modules" "$dst/node_modules"
cp reader/index.tsx reader/Evidence.ts reader/reader.css "$dst/src/"
cp reader/Replay.tsx reader/replay.css reader/chartText.ts "$dst/src/"

cp reader/StructureViewer.tsx reader/CanvasStructure.ts "$dst/src/views/"
python "$base/reader/adapt.py" "$dst"
cd "$dst"
"$sd/node_modules/.pnpm/esbuild@0.28.1/node_modules/esbuild/bin/esbuild" src/index.tsx --bundle --jsx=automatic --minify --outfile="$base/package/plugins/research/assets/reader.js" --loader:.woff2=dataurl --loader:.png=dataurl --loader:.svg=dataurl --loader:.webp=dataurl --define:import.meta.env.DEV=false --define:localStorage=undefined --metafile="$base/reader-meta.json"
