#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

version=0.2.129
if ! command -v wasm-bindgen >/dev/null || [[ $(wasm-bindgen --version) != "wasm-bindgen $version" ]]; then
  printf 'Install wasm-bindgen-cli %s before building. See README.md.\n' "$version" >&2
  exit 1
fi

cargo build --locked --release --target wasm32-unknown-unknown -p rust-lens-wasm
target_dir=$(cargo metadata --locked --no-deps --format-version 1 | python3 -c 'import json, sys; print(json.load(sys.stdin)["target_directory"])')

mkdir -p dist/wasm dist/lessons
cp apps/web/index.html apps/web/*.css apps/web/*.js dist/
cp content/foundations/ownership.json dist/lessons/
wasm-bindgen --target web --no-typescript --out-dir dist/wasm \
  "$target_dir/wasm32-unknown-unknown/release/rust_lens_wasm.wasm"
