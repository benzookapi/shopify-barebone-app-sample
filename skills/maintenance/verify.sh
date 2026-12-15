#!/usr/bin/env bash
# Run at the project root. The caller supplies a separate, trusted reference directory.
set -euo pipefail
reference="${1:?Expected the path to the reviewed runner and web-pixel.json}"
pnpm run build
pnpm run test
node "$reference/golden.mjs" replay
