#!/bin/bash
# Builds core/board.js and core/board.wasm. Needs git, gcc and Emscripten (emcc; 7.0.5 was used) on the path.
set -e
cd "$(dirname "$0")"; S=$PWD; B=${BUILD:-$S/build}; mkdir -p "$B/gen" "$B/o"
get() { [ -d "$B/$1" ] || git clone -q "$2" "$B/$1"; git -C "$B/$1" checkout -q "$3"; }
get Musashi https://github.com/kstenerud/Musashi 313ebf1bd9f4d0d93341eb5ce21fd8a119e9dbdd
get z80 https://github.com/superzazu/z80 d64fe10a2274e5e40019b1086bf7d8990cbc5f23
get ymfm https://github.com/aaronsgiles/ymfm b174cf432dbcb1e14904e75703b49043a5b84b4e
gcc -o "$B/gen/m68kmake" "$B/Musashi/m68kmake.c"; (cd "$B/gen"; ./m68kmake . ../Musashi/m68k_in.c > /dev/null)
C=(-O3 -w -DMUSASHI_CNF='"conf.h"' -I"$B/Musashi" -I"$B/z80" -I"$B/ymfm/src" -I"$B/gen" -I"$S" -c)
for f in "$B/Musashi/m68kcpu.c" "$B/gen/m68kops.c" "$B/z80/z80.c"; do emcc "${C[@]}" "$f" -o "$B/o/$(basename "$f").o"; done
for f in "$B/ymfm/src/ymfm_opm.cpp" "$S/board.cpp"; do em++ -std=c++17 "${C[@]}" "$f" -o "$B/o/$(basename "$f").o"; done
em++ -O3 "$B"/o/*.o -o "${OUT:-$S/../core}/board.js" -sMODULARIZE -sEXPORT_NAME=Board -sENVIRONMENT=web,worker,node -sALLOW_MEMORY_GROWTH=0 -sINITIAL_MEMORY=33554432 -sFILESYSTEM=0 -sEXPORTED_RUNTIME_METHODS=HEAPU8,HEAP16,HEAPU16
