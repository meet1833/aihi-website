#!/bin/zsh
# Builds every video/image the site uses from the source films.
# Re-run after changing the SEGMENTS list. Needs ffmpeg.
set -e
setopt null_glob

SITE="${0:A:h:h}"
OUT="$SITE/media"
TMP="${TMPDIR:-/tmp}/aihi-media"
GEN="/Users/thcomputer/Library/CloudStorage/GoogleDrive-aiyyo274@gmail.com/My Drive/AY 2025 - 2026/Projects/Gen AI Content"
FOOT="$GEN/Showreel/AiHi Male Showreel 60s - Handoff/02_Footage"
REEL="$GEN/Showreel/AiHi Male Showreel 60s - Handoff/04_Exports/AiHi Male Showreel 60s_08-12-26.mp4"
LOGO="$GEN/AiHi Logo/FINAL LOGO/AIHI Studios Logo.png"
MICRO="$GEN/Microdrama Showreel/AiHi Microdrama Showreel"
mkdir -p "$OUT" "$TMP"

X264=(-c:v libx264 -preset slow -profile:v high -pix_fmt yuv420p -movflags +faststart -an)

# ---------------------------------------------------------------
# 1. Sixteen 8 s seamless loops (file | start second), one per atlas cell.
#    Order = atlas cell order (row by row). Edit freely.
SEGMENTS=(
  "MV_Maruti_Victoris.mp4|8.5"
  "TT_ZEE5_Teen_Tigada.mp4|17.3"
  "HNS_HINT_Spacer_Teaser.mp4|5.75"
  "OSH_ZEE5_Oshompurno_Promo.mp4|30"
  "JP_ZEE5_Jungle_Power.mp4|17.2"
  "KIA_Kia_Seltos_DVC.mp4|10.7"
  "HNT_HINT_Savdhaan_Vishraam.mp4|35.5"
  "MFC_MyFitness_Creatine.mp4|9"
  "CK_ZEE5_Coffee_King.mp4|20.2"
  "HNS_HINT_Spacer_Teaser.mp4|11.5"
  "ATH_Ather_Rizta.mp4|15.4"
  "JP_ZEE5_Jungle_Power.mp4|34.5"
  "OSH_ZEE5_Oshompurno_Promo.mp4|15"
  "NAM_Nambiar_Main_Film.mp4|13.3"
  "TT_ZEE5_Teen_Tigada.mp4|8.65"
  "HNT_HINT_Savdhaan_Vishraam.mp4|17.75"
)

# loop <src> <start> <w> <h> <out>  : 8 s clip whose last 0.5 s crossfades into its first frame
loop() {
  ffmpeg -v error -y -ss "$2" -t 8.5 -i "$1" -filter_complex "
    [0:v]fps=25,scale=$3:$4:force_original_aspect_ratio=increase,crop=$3:$4,setsar=1,split[a][b];
    [a]trim=0.5:8.5,setpts=PTS-STARTPTS[main];
    [b]trim=0:0.5,setpts=PTS-STARTPTS[head];
    [main][head]xfade=transition=fade:duration=0.5:offset=7.5,format=yuv420p[v]" \
    -map "[v]" -c:v libx264 -preset veryfast -crf 14 -an "$5"
}

i=0
for s in $SEGMENTS; do
  f="${s%%|*}"; t="${s##*|}"
  loop "$FOOT/$f" "$t" 480 270 "$TMP/cell_$i.mp4"
  i=$((i+1))
done
echo "cells done"

# 2. Atlas: 4x4 grid of 480x270 = 1920x1080 (desktop) and 1280x720 (mobile)
inputs=(); layout=""
for i in {0..15}; do
  inputs+=(-i "$TMP/cell_$i.mp4")
  c=$((i % 4)); r=$((i / 4))
  layout+="$((c*480))_$((r*270))|"
done
ffmpeg -v error -y $inputs -filter_complex "xstack=inputs=16:layout=${layout%|}[v]" -map "[v]" \
  "${X264[@]}" -b:v 4.2M -maxrate 5M -bufsize 10M -g 50 -level 4.1 "$OUT/atlas-1080.mp4"
ffmpeg -v error -y -i "$OUT/atlas-1080.mp4" -vf scale=1280:720 \
  "${X264[@]}" -b:v 1.9M -maxrate 2.4M -bufsize 5M -g 50 -level 4.0 "$OUT/atlas-720.mp4"
ffmpeg -v error -y -i "$OUT/atlas-1080.mp4" -frames:v 1 -q:v 4 "$OUT/atlas-poster.jpg"
echo "atlas done"

# 3. Service-page hero loops (1280x720, micro-drama vertical 720x1280)
loop "$FOOT/KIA_Kia_Seltos_DVC.mp4" 10.7 1280 720 "$TMP/s1.mp4"
loop "$FOOT/OSH_ZEE5_Oshompurno_Promo.mp4" 30 1280 720 "$TMP/s2.mp4"
loop "$FOOT/HNS_HINT_Spacer_Teaser.mp4" 11.5 1280 720 "$TMP/s3.mp4"
loop "$MICRO/Queen Of The Cage_EP22_HR.mp4" 20 720 1280 "$TMP/s4.mp4"
loop "$FOOT/TT_ZEE5_Teen_Tigada.mp4" 17.3 1280 720 "$TMP/s5.mp4"
for n in 1 2 3 4 5; do
  name=(x ai-ad-films hybrid-films animation micro-dramas vfx-post)
  ffmpeg -v error -y -i "$TMP/s$n.mp4" "${X264[@]}" -crf 25 -maxrate 3M -bufsize 6M "$OUT/loop-${name[$((n+1))]}.mp4"
  ffmpeg -v error -y -i "$TMP/s$n.mp4" -frames:v 1 -q:v 4 "$OUT/loop-${name[$((n+1))]}.jpg"
done
echo "service loops done"

# 4. Before/after PLACEHOLDER for the hybrid slider: original on top, AI below (1280x1440).
#    Replace with a real frame-matched pair: same length, fps and framing.
ffmpeg -v error -y -i "$TMP/s2.mp4" -filter_complex "[0:v]split[t][b];[t]hue=s=0,eq=contrast=0.85:brightness=-0.04[top];[top][b]vstack[v]" \
  -map "[v]" "${X264[@]}" -crf 25 -level 5.1 "$OUT/hybrid-pair-placeholder.mp4"

# 5. Showreel with sound (1080p and 720p)
ffmpeg -v error -y -i "$REEL" -c:v libx264 -preset slow -crf 22 -maxrate 6M -bufsize 12M -pix_fmt yuv420p \
  -c:a aac -b:a 160k -movflags +faststart "$OUT/reel-1080.mp4"
ffmpeg -v error -y -i "$REEL" -vf scale=1280:720 -c:v libx264 -preset slow -crf 24 -maxrate 3M -bufsize 6M \
  -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart "$OUT/reel-720.mp4"
ffmpeg -v error -y -ss 3 -i "$REEL" -frames:v 1 -vf scale=1280:-2 -q:v 4 "$OUT/reel-poster.jpg"
echo "reel done"

# 6. Logo textures: white logo on black (dither source) and cream logo on transparent (nav)
ffmpeg -v error -y -i "$LOGO" -vf "format=gray,negate,pad=iw+120:ih+120:60:60:black" "$OUT/logo-mask.png"
ffmpeg -v error -y -i "$LOGO" -filter_complex "[0:v]format=gray,negate,split[a][m];[a]geq=r=242:g=236:b=224[c];[c][m]alphamerge,format=rgba" "$OUT/logo-cream.png"
echo "all done"; ls -la "$OUT"
