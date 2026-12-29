#!/bin/bash
# Rebuilds ../../half-said-how-to.mp4 from the saved recordings in about five minutes. Uses no Sarvam key.
# Needs ffmpeg, node, Chrome, and Python with numpy, scipy and playwright.
set -e; cd "$(dirname "$0")"
for s in a b c; do mkdir -p scene-$s/f; ffmpeg -v error -y -i scene-$s/screen.mp4 -fps_mode passthrough -start_number 0 -q:v 2 scene-$s/f/%05d.jpg; done
python3 -m http.server 8124 --bind 127.0.0.1 >/dev/null 2>&1 & WEB=$!; trap "kill $WEB" EXIT; sleep 1
P=${PY:-$HOME/.venvs/cinetic-studio/bin/python}; $P cut.py; N=$(python3 -c "import json;print(round(json.load(open('cut.json'))['length']*60))"); mkdir -p parts; rm -f parts.txt; S=$(( (N/5+59)/60*60 )); ids=()
for i in 0 1 2 3 4; do a=$((i*S)); z=$((a+S)); [ $i = 4 ] && z=$N; echo "file 'parts/$i.mp4'" >> parts.txt; $P shoot2.py movie $a $z parts/$i.mp4 & ids+=($!); done; for p in "${ids[@]}"; do wait $p || echo part failed; done
ffmpeg -v error -y -f concat -safe 0 -i parts.txt -i sound.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -movflags +faststart ../../half-said-how-to.mp4
