#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CORE_DIR="$ROOT_DIR/klio-core"
GEN_DIR="$ROOT_DIR/Klio/Generated"
BUILD_DIR="$ROOT_DIR/build/uniffi"
HDR_DIR="$ROOT_DIR/build/xcf-headers"
OUT_XCF="$ROOT_DIR/Vendor/KlioCoreFFI.xcframework"

WITH_SIM="${1:-}"

export IPHONEOS_DEPLOYMENT_TARGET="${IPHONEOS_DEPLOYMENT_TARGET:-27.0}"

echo "Building klio-core for aarch64-apple-ios (iOS $IPHONEOS_DEPLOYMENT_TARGET)..."
cargo build --manifest-path "$CORE_DIR/Cargo.toml" --release --lib --target aarch64-apple-ios

IOS_LIB="$CORE_DIR/target/aarch64-apple-ios/release/libklio_core.a"
test -f "$IOS_LIB"

if [[ "$WITH_SIM" == "--with-sim" ]]; then
  echo "Building klio-core for aarch64-apple-ios-sim..."
  cargo build --manifest-path "$CORE_DIR/Cargo.toml" --release --lib --target aarch64-apple-ios-sim
  SIM_LIB="$CORE_DIR/target/aarch64-apple-ios-sim/release/libklio_core.a"
  test -f "$SIM_LIB"
fi

rm -rf "$BUILD_DIR" "$HDR_DIR" "$OUT_XCF"
mkdir -p "$BUILD_DIR" "$HDR_DIR" "$GEN_DIR" "$(dirname "$OUT_XCF")"

echo "Generating UniFFI Swift bindings from $IOS_LIB..."
(
  cd "$CORE_DIR"
  cargo run --bin uniffi-bindgen -- generate \
    --library "$IOS_LIB" \
    --language swift \
    --out-dir "$BUILD_DIR"
)

cp "$BUILD_DIR/klio_core.swift" "$GEN_DIR/klio_core.swift"
# Ensure Xcode never sees stray header/modulemap files inside Klio/Generated
rm -f "$GEN_DIR/klio_coreFFI.h" "$GEN_DIR/klio_coreFFI.modulemap"

cp "$BUILD_DIR/klio_coreFFI.h" "$HDR_DIR/klio_coreFFI.h"
cp "$BUILD_DIR/klio_coreFFI.modulemap" "$HDR_DIR/module.modulemap"

echo "Packaging $OUT_XCF..."
if [[ "$WITH_SIM" == "--with-sim" ]]; then
  xcodebuild -create-xcframework \
    -library "$IOS_LIB" -headers "$HDR_DIR" \
    -library "$SIM_LIB" -headers "$HDR_DIR" \
    -output "$OUT_XCF"
else
  xcodebuild -create-xcframework \
    -library "$IOS_LIB" -headers "$HDR_DIR" \
    -output "$OUT_XCF"
fi

echo "Done: $OUT_XCF"
