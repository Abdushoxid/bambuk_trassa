#!/bin/bash
# O'yin fayllarini public/ papkaga nusxalaydi (serverga yuklashdan oldin ishga tushiring)
set -e
cd "$(dirname "$0")"
rm -rf public && mkdir -p public
for f in index.html game.js tex.js track.js car.js extras.js zones.js race.js events.js net.js sky.js fx.js decor.js; do cp "../$f" public/; done
cp -r ../lib public/lib
echo "public/ tayyor"
