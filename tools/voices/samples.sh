#!/bin/bash
# Renders voice samples with Piper (open-source offline TTS) into samples/.
set -u
mkdir -p models samples
HF=https://huggingface.co/rhasspy/piper-voices/resolve/main
get() { # lang/name quality
  local loc=$1 name=$2 q=$3 lang=${1%%_*}
  local f="models/$loc-$name-$q.onnx"
  [ -f "$f" ] || { curl -sSfL -o "$f" "$HF/$lang/$loc/$name/$q/$loc-$name-$q.onnx" && curl -sSfL -o "$f.json" "$HF/$lang/$loc/$name/$q/$loc-$name-$q.onnx.json"; } || { rm -f "$f"; return 1; }
  echo "$f"
}
say() { # model text out length_scale pitch
  local raw=$(mktemp --suffix .wav)
  echo "$2" | piper --model "$1" --output_file "$raw" --length_scale "$4" --sentence_silence 0.35 >/dev/null 2>&1 || return 1
  local af="aresample=48000"
  [ "$5" != "1" ] && af="$af,rubberband=pitch=$5:formant=preserved:pitchq=quality"
  ffmpeg -v error -y -i "$raw" -af "$af,highpass=f=70,equalizer=f=250:t=q:w=1.2:g=-2,equalizer=f=3200:t=q:w=1:g=3,deesser=i=0.4,loudnorm=I=-16" -b:a 160k "samples/$3.mp3"
}
BALL="Fibonacci versus Axe. Who wins? ... Axe wins!"
STORY="In this town, everyone gets a free sandwich every morning. Except me. I get a sock. Huss. Huss. Huss."

# Ball videos: the current narrator plus two alternatives
R=$(get en_US ryan high)
say "$R" "$BALL" "ball-A-current (ryan, slightly deeper)" 1.08 0.95
say "$R" "$BALL" "ball-B-natural pitch (ryan)" 1.08 1
say "$R" "$BALL" "ball-C-faster and brighter (ryan)" 0.98 1.03

# TikTok story voices: calm, deadpan male voices
n=1
for v in "en_US joe medium" "en_US john medium" "en_US bryce medium" "en_US kusal medium" "en_US hfc_male medium" "en_US norman medium" "en_GB northern_english_male medium" "en_GB alan medium" "en_US ryan high"; do
  set -- $v
  m=$(get $1 $2 $3) || { echo "skip $v"; continue; }
  say "$m" "$STORY" "tiktok-$n-$2 ($1)" 1.12 1 && n=$((n+1))
done
ls -la samples
