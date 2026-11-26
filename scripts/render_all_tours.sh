#!/bin/sh
# Renders the themed 360° tours (Entrance / Centre / Stage panoramas) for every
# setup, guest tier and decor theme into public/tour/<venue>-<style>-<guests>-<theme>/.
# Already-rendered tours are skipped, so it can be stopped and re-run.
#
#   sh scripts/render_all_tours.sh            # all
#   RES=1600 SAMPLES=24 sh scripts/render_all_tours.sh   # quick draft
cd "$(dirname "$0")/.."
RES=${RES:-2560}
SAMPLES=${SAMPLES:-40}
LAYOUTS="theatre-120 cluster-60 theatre-80 theatre-40 cluster-30 reception-80 classroom-56 reception-40 classroom-28 ushape-35 boardroom-40"
THEMES="standard royal-maroon ivory-gold pastel-floral marigold-festive"
for l in $LAYOUTS; do
  for t in $THEMES; do
    id="br1-$l-$t"
    if [ -f "public/tour/$id/tour.json" ]; then echo "skip $id"; continue; fi
    start=$(date +%s)
    blender -b -P scripts/blender/render_tour.py -- --layout "scripts/blender/layouts/br1-$l.json" \
      --out public/tour --res "$RES" --samples "$SAMPLES" --theme "$t" --wb 5000 > "${LOGDIR:-/tmp}/render-$id.log" 2>&1
    if [ -f "public/tour/$id/tour.json" ]; then echo "done $id in $(( $(date +%s) - start ))s"; else echo "FAILED $id (see ${LOGDIR:-/tmp}/render-$id.log)"; fi
  done
done
echo "ALL DONE"
