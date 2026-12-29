#!/bin/bash
# Makes ../../youtube/ again (videos, audio, captions) from ../../half-said-how-to.mp4. Run build.sh once before this.
# After changing words in langs.json: delete v-<language>/<line>.wav, then run dub.mjs with the Sarvam key and fit.py.
set -e; cd "$(dirname "$0")"; P=${PY:-$HOME/.venvs/cinetic-studio/bin/python}; Y=../../youtube; mkdir -p $Y/videos $Y/audio $Y/captions
python3 -m http.server 8124 --bind 127.0.0.1 >/dev/null 2>&1 & WEB=$!; trap "kill $WEB" EXIT; sleep 1
$P cut.py; for l in hi ta te bn mr; do LG=$l $P cut.py; done; python3 srt.py $Y/captions
for set in "hi ta te" "bn mr clean"; do ids=(); for l in $set; do $P strip.py $l ../../half-said-how-to.mp4 & ids+=($!); done; for i in "${ids[@]}"; do wait $i; done; done
i=0; names=(hindi tamil telugu bengali marathi one-video); for l in hi ta te bn mr clean; do mv lang/$l.mp4 $Y/videos/half-said-${names[$i]}.mp4; i=$((i+1)); done
ffmpeg -v error -y -i sound.wav -c:a aac -b:a 192k $Y/audio/half-said-en.m4a; for l in hi ta te bn mr; do ffmpeg -v error -y -i sound-$l.wav -c:a aac -b:a 192k $Y/audio/half-said-$l.m4a; done
