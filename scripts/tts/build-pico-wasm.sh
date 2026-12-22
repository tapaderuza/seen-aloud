#!/usr/bin/env bash
# Rebuilds public/voice/ from the SVOX Pico sources (Apache-2.0). Needs emscripten and curl.
# Usage: scripts/tts/build-pico-wasm.sh [work-dir]
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
out="$here/../../public/voice"
work="${1:-$(mktemp -d)}"
mkdir -p "$out" "$work"
cd "$work"
[ -f svox.tgz ] || curl -sSfo svox.tgz 'http://archive.ubuntu.com/ubuntu/pool/multiverse/s/svox/svox_1.0+git20130326.orig.tar.gz'
echo "$(sha256sum svox.tgz)"
tar xzf svox.tgz
src="$(echo svox-*/pico)"
emcc -O3 -w -fwrapv -fno-strict-aliasing -fsigned-char -DPICO_PLATFORM=PICO_Linux -I"$src/lib" "$src"/lib/*.c "$here/pico_wrapper.c" -o pico.js \
  -s MODULARIZE=1 -s EXPORT_ES6=1 -s EXPORT_NAME=createPico -s ENVIRONMENT=web,worker,node -s USE_ES6_IMPORT_META=1 \
  -s ALLOW_MEMORY_GROWTH=1 -s INITIAL_MEMORY=16777216 -s FILESYSTEM=1 -s FORCE_FILESYSTEM=1 \
  -s EXPORTED_RUNTIME_METHODS=ccall,FS,HEAP16
cp pico.js pico.wasm "$out/"
for f in es-ES_ta es-ES_zl0_sg en-GB_ta en-GB_kh0_sg; do cp "$src/lang/$f.bin" "$out/"; done
cp "$src/lib/NOTICE" "$out/NOTICE-svox-pico.txt"
ls -la "$out"
