# Final Fight player

A web page that plays the arcade version of Final Fight on iPhone and iPad, full screen, with touch controls.

**Play: https://asifsatt.github.io/final-fight-ios-web/**

**The game is not included.** Choose your own ROM set (`ffight.zip`, World version). It stays on your device. In Safari, use Share, then Add to Home Screen, for full screen and offline play.

## Graphics

| Mode | Picture |
|---|---|
| Classic | the arcade's pixels and colours, 60 pictures a second |
| HD | edges smoothed at 4 times the size (xBR), original colours |
| Enhanced | HD with more shades, light on the fighters, shadows, glow and trails |

On screens faster than 60 Hz, HD and Enhanced add pictures between the game's own. If a mode is too much for a device, the page lowers its detail; the colours stay the same.

## Controls

| | Touch | Keyboard | Gamepad |
|---|---|---|---|
| Walk | slide on the left side | arrows or WASD | stick or D-pad |
| Attack | Attack (hold to repeat) | Z or J | yes |
| Jump | Jump | X, K or Space | yes |
| Special | Special | C or L | yes |

Coins go in by themselves. A second gamepad's Start brings in player 2. The place is saved on pause and on leaving.

## Run it locally

    python3 -m http.server 8000

## Build the core

`core/` is built from `src/board.cpp` by `src/build.sh`, which needs git, gcc and Emscripten. `src/mk.py` makes `index.html` from `src/page.html`.

## Licences

The core uses Musashi (MIT), superzazu/z80 (MIT) and ymfm (BSD-3-Clause), and the smoothing in `screen.js` follows xBR by Hyllian (MIT): see `core/LICENSE.txt`.

Final Fight belongs to Capcom. This project is not connected with them.
