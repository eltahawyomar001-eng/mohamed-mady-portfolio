#!/bin/zsh
# Render every Blender asset for the site, headless, one Blender at a time.
set -e
cd "$(dirname "$0")/../.."
B=/Applications/Blender.app/Contents/MacOS/Blender
node scripts/export-model.mjs
OUT="$PWD/art/blender/out"
$B -b --factory-startup -P art/blender/render.py -- --mode poster --out "$OUT/poster.png" --samples 128 --res 1920x1080
$B -b --factory-startup -P art/blender/render.py -- --mode explode --frames 40 --out "$OUT/explode" --samples 32 --res 1280x960
# encode for the web
mkdir -p public/seq public/img
for f in "$OUT"/explode/*.png; do
  n=$(basename "$f" .png)
  magick "$f" -crop 1200x900+80+58 +repage -quality 78 -define webp:alpha-quality=85 "public/seq/$n.webp"
  magick "$f" -crop 1200x900+80+58 +repage -resize 640x480 -quality 76 -define webp:alpha-quality=80 "public/seq/$n-s.webp"
done
magick "$OUT/poster.png" -quality 82 public/img/church-poster.webp
magick "$OUT/poster.png" -resize 960x -quality 80 public/img/church-poster-960.webp
magick "$OUT/poster.png" -resize 1200x630^ -gravity center -extent 1200x630 -quality 88 public/og.jpg
echo done
