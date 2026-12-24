#!/usr/bin/env bash
# usage: drive.sh <outdir> <width> <height> "key:wait:name" ...   (name "-" takes no shot)
out="$1"; w="$2"; h="$3"; shift 3
Xvfb :98 -screen 0 1280x800x24 >/dev/null 2>&1 &
export DISPLAY=:98 LIBGL_ALWAYS_SOFTWARE=1 SDL_AUDIODRIVER=dummy
sleep 1
rm -rf content/config
./game -content content -width "$w" -height "$h" >game.log 2>&1 &
sleep 7
shot() { id=$(xwininfo -root -tree | awk -v g="${w}x${h}" '$0 ~ g {print $1; exit}'); import -window "${id:-root}" "$out/$1.png"; }
for step in "$@"; do
  IFS=: read -r key wait name <<<"$step"
  if [ "$key" != "-" ]; then xdotool keydown $key; sleep 0.12; xdotool keyup $key; fi
  sleep "$wait"
  [ "$name" != "-" ] && shot "$name"
done
kill %2 %1 2>/dev/null
