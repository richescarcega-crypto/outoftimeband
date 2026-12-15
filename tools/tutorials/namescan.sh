#!/bin/bash
# namescan.sh <video.mp4>: one frame a second, OCR, print any second whose screen text names the old app.
v=$1; d=$(mktemp -d); ffmpeg -nostdin -v error -i "$v" -vf fps=1,scale=iw*2:-1 $d/f%04d.png
hits=0
for f in $d/f*.png; do
  t=$(OMP_THREAD_LIMIT=1 timeout 90 tesseract "$f" - --psm 11 2>/dev/null | tr '\n' ' ')
  if echo "$t" | grep -qiE "out of time|\bOOT\b|BandRoom|Band Room"; then n=$(basename $f .png); s=$((10#${n#f}-1)); echo "  $(printf '%d:%02d' $((s/60)) $((s%60)))  $(echo "$t" | grep -ioE '.{0,40}(out of time|\bOOT\b|band ?room).{0,40}' | head -1)"; hits=$((hits+1)); fi
done
echo "$(basename $v): $hits frame(s) name the old app"; rm -rf $d
