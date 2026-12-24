#!/usr/bin/env bash
# Copies the shared suite files from ydna-world-atlas into its sibling atlas repos.
#   scripts/sync_suite.sh          copy
#   scripts/sync_suite.sh --check  report drift only (exit 1 if any)
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
files=(src/utils/lineage.ts src/utils/atlasTools.ts src/utils/suite.ts src/utils/editorialAtlas.ts src/utils/mrcaCompare.ts src/utils/researchExport.ts src/utils/ancientInsights.ts src/suite.css scripts/split_data.ts scripts/clade_pages_core.ts tests/lineage.test.ts tests/clade_pages.test.ts)
drift=0
for repo in r1b-macro-atlas ireland-ydna-atlas r-s1194-atlas; do
  dest="$here/../$repo"
  [ -d "$dest" ] || { echo "skip $repo (not checked out)"; continue; }
  for f in "${files[@]}"; do
    cmp -s "$here/$f" "$dest/$f" && continue
    if [ "${1:-}" = "--check" ]; then echo "DRIFT $repo/$f"; drift=1; else mkdir -p "$(dirname "$dest/$f")"; cp "$here/$f" "$dest/$f"; echo "synced $repo/$f"; fi
  done
done
exit $drift
