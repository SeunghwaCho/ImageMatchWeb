#!/usr/bin/env bash
# Builds release/index.html, the whole game in one file.
set -eu

# Always build relative to the project, even when called from another directory.
cd "$(dirname "$0")"

if ! command -v npm >/dev/null 2>&1; then
    echo "npm is required to build this project." >&2
    exit 1
fi

# Install development dependencies on a fresh checkout.
if [ ! -x node_modules/.bin/tsc ]; then
    echo "Installing dependencies..."
    npm ci --include=dev
fi

npm run release
