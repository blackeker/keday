#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
BUILD_DIR="${ROOT_DIR}/build_linux"
DIST_DIR="${ROOT_DIR}/dist_linux/SoraMate"

echo "========================================"
echo "  SoraMate v4.1 - Native Linux Build"
echo "========================================"

for cmd in cmake g++ pkg-config; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "[ERROR] Missing build tool: $cmd"
    echo "Ubuntu/Debian: sudo apt update && sudo apt install -y build-essential cmake pkg-config libgtk-3-dev libwebkit2gtk-4.1-dev libayatana-appindicator3-dev"
    exit 1
  fi
done

cmake -S "${SCRIPT_DIR}" -B "${BUILD_DIR}" -DCMAKE_BUILD_TYPE=Release
cmake --build "${BUILD_DIR}" -j"$(nproc 2>/dev/null || echo 4)"

rm -rf "${DIST_DIR}"
mkdir -p "${DIST_DIR}"
cp "${BUILD_DIR}/SoraMate" "${DIST_DIR}/SoraMate"
chmod +x "${DIST_DIR}/SoraMate"
cp -r "${ROOT_DIR}/assets" "${DIST_DIR}/assets"
cp "${SCRIPT_DIR}/SoraMate.desktop" "${DIST_DIR}/SoraMate.desktop"
cp "${ROOT_DIR}/LICENSE" "${DIST_DIR}/LICENSE" 2>/dev/null || true

mkdir -p "${ROOT_DIR}/dist_linux"
tar -C "${ROOT_DIR}/dist_linux" -czf "${ROOT_DIR}/dist_linux/SoraMate-linux-x86_64.tar.gz" SoraMate

echo ""
echo "[OK] Linux binary : ${DIST_DIR}/SoraMate"
echo "[OK] Portable pkg : ${ROOT_DIR}/dist_linux/SoraMate-linux-x86_64.tar.gz"
echo "Run with: cd \"${DIST_DIR}\" && ./SoraMate"
