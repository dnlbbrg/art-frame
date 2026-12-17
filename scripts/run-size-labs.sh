#!/bin/bash
# Runs the memory and disk size labs (size_labs.py) in throwaway containers with a 1 GB memory limit (never the artframe-ha container).
# Usage: scripts/run-size-labs.sh <output dir>
set -euo pipefail
repo="$(cd "$(dirname "$0")/.." && pwd)"
out="$(mkdir -p "$1" && cd "$1" && pwd)"
image="${LAB_IMAGE:-ghcr.io/home-assistant/home-assistant:2026.12.1}"
run() {  # run <command...> inside one container with the 1 GB limit
  docker run --rm --memory 1g --memory-swap 1g -v "$repo":/work:ro -v "$out":/out --entrypoint sh "$image" -c "$*"
}
# The fixtures are generated in a container without the limit (generating an 80 MP array takes more than 1 GB,
# which is not what is measured), into $out/fx. Delete $out/fx after the run.
docker run --rm -v "$repo":/work:ro -v "$out":/out --entrypoint python "$image" /work/scripts/size_labs.py gen /out/fx | tee "$out/l5-fixtures.txt"
# One container per fixture, then 1, 2 and 3 workers, each its own process.
for file in jpeg-24mp.jpg jpeg-48mp.jpg jpeg-80mp.jpg png-80mp.png jpeg-108mp.jpg; do
  base="l5-${file%.*}"
  run "for w in 1 2 3; do /usr/bin/time -v python /work/scripts/size_labs.py l5 /out/fx/$file --workers \$w > /out/$base-w\$w.json 2> /out/$base-w\$w.time; echo exit \$? >> /out/$base-w\$w.time; done" || echo "container exit $? (killed by the memory limit?)" > "$out/$base.oom"
done
run "python /work/scripts/size_labs.py l6 /tmp/lib --count 200 > /out/l6.json"
