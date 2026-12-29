#!/bin/bash
# Rebuilds ../half-said-demo.mp4 in about two minutes. Needs ffmpeg, Chrome, and Python with numpy, scipy and playwright.
# The app's words come from the saved run in take5/log.json, so no Sarvam key is used.
set -e; cd "$(dirname "$0")"; PY=${PY:-$HOME/.venvs/cinetic-studio/bin/python}
(cd ../..; SARVAM_API_KEY=unused DATABASE_URL= PORT=3011 exec node server/index.js) & APP=$!
python3 -m http.server 8123 --bind 127.0.0.1 >/dev/null 2>&1 & WEB=$!
trap 'kill $APP $WEB' EXIT; sleep 2
all() { for p in "$@"; do wait "$p"; done; }
"$PY" replay.py 0 380 & A=$!; "$PY" replay.py 380 755 & B=$!; "$PY" replay.py 755 1128 & C=$!; all $A $B $C
mkdir -p parts; "$PY" sound.py
"$PY" shoot.py movie 0 360 parts/0.mp4 & A=$!; "$PY" shoot.py movie 360 720 parts/1.mp4 & B=$!
"$PY" shoot.py movie 720 1080 parts/2.mp4 & C=$!; "$PY" shoot.py movie 1080 1500 parts/3.mp4 & E=$!; all $A $B $C $E
printf "file 'parts/%s.mp4'\n" 0 1 2 3 > parts.txt
ffmpeg -v error -y -f concat -safe 0 -i parts.txt -i sound.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -movflags +faststart -t 25 ../half-said-demo.mp4
