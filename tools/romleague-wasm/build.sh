#!/bin/sh
# build.sh: lib/romleague.wasm, the native port's league maker (NHL94Genesis-C-Port tools/romleague.c and the files it
# builds with: its Makefile's build/romleague) as WebAssembly for lib/romleague-run.js: the runtime library's PNG and zip
# code (ext/pulseman src/platform, or MDRT_DIR) and shim.c for the Genesis colour curves.
#   PORT_DIR=../NHL94Genesis-C-Port WASI_SDK=/path/to/wasi-sdk tools/romleague-wasm/build.sh
# wasi-sdk: https://github.com/WebAssembly/wasi-sdk/releases (25 or later). lib/romleague.wasm.txt records the port commit.
set -e
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
port=${PORT_DIR:-$root/../NHL94Genesis-C-Port}
sdk=${WASI_SDK:?set WASI_SDK to a wasi-sdk folder}
cd "$port"
"$sdk/bin/clang" --sysroot="$sdk/share/wasi-sysroot" --target=wasm32-wasip1 -Os -std=gnu11 -DROM95G_NO_SDL \
    -Isrc -Inative -I"${MDRT_INCLUDE:-ext/pulseman/include}" -o "$root/lib/romleague.wasm" \
    native/rosters.c native/rom95g.c native/banner.c native/romsrc.c native/art.c native/ratings.c src/rosters.c src/rom.c \
    tools/romleague.c "${MDRT_DIR:-ext/pulseman}/src/platform/png.c" "${MDRT_DIR:-ext/pulseman}/src/platform/zip.c" "$here/shim.c" -Wl,--strip-all -Wl,-z,stack-size=8388608
echo "NHL94Genesis-C-Port $(git rev-parse HEAD) tools/romleague.c (tools/romleague-wasm/build.sh)" > "$root/lib/romleague.wasm.txt"
echo "lib/romleague.wasm: $(wc -c < "$root/lib/romleague.wasm") bytes"
