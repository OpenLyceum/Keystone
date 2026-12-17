#!/usr/bin/env bash
# Replace a vendored video-analysis engine / TimeModel with @openlyceum/keystone imports in the sim at $1.
# Prototype codemod (not shipped). Afterwards: npm i @openlyceum/keystone, add the Vitest inline rule, npm run fix.
set -euo pipefail
cd "$1"
if [[ -d src/common/video-analysis ]]; then
  rm -rf src/common/video-analysis scripts/check-video-analysis-drift.sh
  grep -rlE '"(\.\./)+(src/)?common/video-analysis/|"(\./|(\.\./)+)video-analysis/' src tests --include=*.ts | xargs -r sed -i -E \
    -e 's#"(\.\./)+(src/)?common/video-analysis/#"@openlyceum/keystone/video-analysis/#g' \
    -e 's#"(\./|(\.\./)+)video-analysis/#"@openlyceum/keystone/video-analysis/#g'
fi
if [[ -f src/common/TimeModel.ts ]]; then
  rm src/common/TimeModel.ts
  grep -rlE '"(\.\./)+(src/)?common/TimeModel\.js"|"\./TimeModel\.js"' src tests --include=*.ts | xargs -r sed -i -E \
    -e 's#"(\.\./)+(src/)?common/TimeModel\.js"#"@openlyceum/keystone/time"#g' \
    -e 's#"\./TimeModel\.js"#"@openlyceum/keystone/time"#g'
fi
