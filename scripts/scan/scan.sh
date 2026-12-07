#!/usr/bin/env bash
# One command: room video (or a folder of photos) -> photo-real Gaussian-splat scan in the app.
#
#   scripts/scan/scan.sh <video.mp4 | photo-folder> <venue-id> [train-steps]
#
# Steps: ffmpeg frames -> COLMAP features + sequential matching -> COLMAP global mapper (GLOMAP)
#        -> Brush training -> public/splat/<venue-id>.ply, and prints the `scan:` line for venues.ts.
#
# Needs: ffmpeg, colmap (4.x, `brew install colmap`), python3, and Brush
#        (https://github.com/ArthurBrussee/brush/releases; set BRUSH=/path/to/brush_app).
# Capture tips: 1-2 min slow walk around the room, lights on, nobody moving, no fast turns.
set -euo pipefail

if [ $# -lt 2 ]; then
  echo "usage: $0 <video.mp4 | photo-folder> <venue-id> [train-steps]" >&2
  exit 2
fi
INPUT=$1
ID=$2
STEPS=${3:-15000}
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
BRUSH=${BRUSH:-brush_app}
WORK=${SCAN_WORK:-$HOME/.cache/event-studio-scan}/$ID
TARGET_FRAMES=${TARGET_FRAMES:-300}
MAX_SIZE=${MAX_SIZE:-1600}
THREADS=${THREADS:-$(sysctl -n hw.ncpu 2>/dev/null || nproc)}

command -v "$BRUSH" >/dev/null || [ -x "$BRUSH" ] || { echo "Brush not found: set BRUSH=/path/to/brush_app" >&2; exit 1; }
for t in ffmpeg ffprobe colmap python3; do command -v $t >/dev/null || { echo "missing: $t" >&2; exit 1; }; done

step() { printf '\n[%s] %s\n' "$(date +%H:%M:%S)" "$*"; }
START=$(date +%s)
rm -rf "$WORK"
mkdir -p "$WORK/images" "$WORK/sparse" "$WORK/out"

step "1/5 Frames"
if [ -d "$INPUT" ]; then
  find "$INPUT" -maxdepth 1 -type f \( -iname '*.jpg' -o -iname '*.jpeg' -o -iname '*.png' \) -exec cp {} "$WORK/images/" \;
else
  DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$INPUT")
  FPS=$(python3 -c "print(round(min(4.0, max(0.5, $TARGET_FRAMES / float('$DUR'))), 3))")
  echo "video ${DUR}s -> ${FPS} fps"
  ffmpeg -v error -i "$INPUT" -vf "fps=$FPS,scale='min($MAX_SIZE,iw)':-2" -q:v 2 "$WORK/images/%05d.jpg"
fi
N=$(ls "$WORK/images" | wc -l | tr -d ' ')
echo "$N images"
[ "$N" -ge 20 ] || { echo "too few images ($N); need 20+" >&2; exit 1; }

cd "$WORK"
step "2/5 Features (COLMAP)"
colmap feature_extractor --database_path db.db --image_path images \
  --ImageReader.single_camera 1 --ImageReader.camera_model OPENCV \
  --FeatureExtraction.max_image_size "$MAX_SIZE" --FeatureExtraction.num_threads "$THREADS" \
  --FeatureExtraction.use_gpu 0 > features.log 2>&1

step "3/5 Matching neighbouring frames"
# Brute-force CPU matching: the default index (faiss) crashes on macOS builds.
colmap sequential_matcher --database_path db.db --SequentialMatching.overlap 12 \
  --SequentialMatching.loop_detection 0 --SiftMatching.cpu_brute_force_matcher 1 \
  --FeatureMatching.use_gpu 0 > matching.log 2>&1

step "4/5 Camera positions (global mapper)"
colmap global_mapper --database_path db.db --image_path images --output_path sparse > mapper.log 2>&1
# Keep the model with the most registered images as sparse/0.
BEST=$(for d in sparse/*/; do n=$(colmap model_analyzer --path "$d" 2>&1 | sed -n 's/.*Registered images: *\([0-9]*\).*/\1/p'); echo "${n:-0} $d"; done | sort -nr | head -1)
echo "best model: $BEST of $N images"
BEST_DIR=${BEST#* }
if [ "${BEST_DIR%/}" != "sparse/0" ]; then rm -rf sparse/best && mv "$BEST_DIR" sparse/best && rm -rf sparse/0 && mv sparse/best sparse/0; fi
for d in sparse/*/; do [ "${d%/}" = "sparse/0" ] || rm -rf "$d"; done
mkdir -p txt && colmap model_converter --input_path sparse/0 --output_path txt --output_type TXT > /dev/null 2>&1

step "5/5 Training the splat (Brush, $STEPS steps)"
"$BRUSH" "$WORK" --total-steps "$STEPS" --max-resolution "$MAX_SIZE" --sh-degree 2 \
  --export-every "$STEPS" --export-path "$WORK/out" --export-name 'scan.ply' > train.log 2>&1
[ -s out/scan.ply ] || { echo "Brush produced no splat; see $WORK/train.log" >&2; exit 1; }

mkdir -p "$ROOT/public/splat"
cp out/scan.ply "$ROOT/public/splat/$ID.ply"
CAM=$(python3 "$HERE/start_camera.py" txt/images.txt)
step "Done in $(( ($(date +%s) - START) / 60 )) min -> public/splat/$ID.ply ($(du -h out/scan.ply | cut -f1))"
echo "Add to the venue in src/data/venues.ts:"
echo "    scan: { url: '/splat/$ID.ply', $CAM },"
