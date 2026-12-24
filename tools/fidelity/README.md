# Fidelity: the editor's layout against the real game

`screenpack/view` lays a screen out as the game does. This tool checks it: it drives the game's own
native build under Xvfb with scripted keys, captures each screen, lays the same screen out with the
same state through `view`, paints the draw list (a plain rasteriser, not the editor's canvas) and
compares the two.

1. Captures, in the game's toolchain image (`game/native/scripts/docker.sh` builds it), from a copy of
   `game/native/testdata/content` and `game/native/dist/openkakutou-linux-amd64`:

   ```sh
   docker run --rm -e SDL_AUDIODRIVER=dummy --user "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD":/cap -w /cap \
     openkakutou-native:<tag> ./drive.sh shots 960 720 "-:0.5:title" "Return:1.5:menu" ...
   ```

   Each step is `key:seconds to wait:capture name` (`-` for no key or no capture). The keys that reach each
   screen (Return confirms, Down moves, Escape pauses) are listed in `docs/fidelity.md`.
2. `GOFLAGS=-mod=mod GOPROXY=off go build -o fid . && ./fid <out dir> <captures dir>` lays out every case of
   `cases.go` (the state of each capture) and prints, for the ink of each capture and of the drawing, the
   boxes and how far apart they are. `THR=95` includes dimmer text; `RED=1` compares the cursors' boxes.
