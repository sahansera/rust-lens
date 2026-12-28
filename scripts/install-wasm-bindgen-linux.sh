#!/usr/bin/env bash
set -euo pipefail

# Upstream release for the x86_64 Linux CI runner and Netlify build image.
release=wasm-bindgen-0.2.129-x86_64-unknown-linux-musl
checksum=82d12bb940e2d4e72e0d5605387fc1b8ca179044e012b620f0ce4e7440e8320e
download=$(mktemp -d)
trap 'rm -rf "$download"' EXIT
(
  cd "$download"
  curl --fail --silent --show-error --location --retry 3 \
    "https://github.com/wasm-bindgen/wasm-bindgen/releases/download/0.2.129/$release.tar.gz" \
    --output "$release.tar.gz"
  printf '%s  %s\n' "$checksum" "$release.tar.gz" | sha256sum --check
  tar -xzf "$release.tar.gz" "$release/wasm-bindgen"
)
install -m 755 "$download/$release/wasm-bindgen" "$1"
