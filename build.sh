#!/usr/bin/env bash
set -eu

# Always build relative to the project, even when called from another directory.
cd "$(dirname "$0")"
BUILD_DIR="build"

if ! command -v npm >/dev/null 2>&1; then
    echo "npm is required to build this project." >&2
    exit 1
fi

# Install development dependencies on a fresh checkout.
if [ ! -x node_modules/.bin/tsc ]; then
    echo "Installing dependencies..."
    npm ci --include=dev
fi

# Compile before removing the previous deployable build.
echo "Building..."
npm run build
rm -rf "$BUILD_DIR"

# Create deployable build folder
echo "Creating build folder..."
mkdir -p "$BUILD_DIR/assets"

cp index.html "$BUILD_DIR/"
cp dist/bundle.js "$BUILD_DIR/"
cp -r assets/blocks "$BUILD_DIR/assets/"
cp -r assets/tiles "$BUILD_DIR/assets/"
cp -r assets/buttons "$BUILD_DIR/assets/"
cp -r assets/sounds "$BUILD_DIR/assets/"
cp -r assets/help "$BUILD_DIR/assets/"

# Update script path in build index.html (dist/bundle.js -> bundle.js)
sed -i 's|dist/bundle.js|bundle.js|' "$BUILD_DIR/index.html"

echo "Build folder created: $BUILD_DIR/"
echo "Files:"
find "$BUILD_DIR" -type f | sort
