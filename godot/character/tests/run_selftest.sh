#!/usr/bin/env bash
# Runs the add-on's headless self-test in a throwaway project (the add-on folder itself stays a plain add-on).
# Usage: godot/character/tests/run_selftest.sh [path/to/godot]
set -euo pipefail
GODOT="${1:-${GODOT:-godot}}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/addons"
cp -r "$HERE" "$TMP/addons/heirloom_character"
cat > "$TMP/project.godot" <<'CFG'
config_version=5
[application]
config/name="heirloom-character-selftest"
config/features=PackedStringArray("4.8")
[rendering]
renderer/rendering_method="gl_compatibility"
CFG
"$GODOT" --headless --path "$TMP" --import >/dev/null 2>&1 || true
"$GODOT" --headless --path "$TMP" --script res://addons/heirloom_character/tests/selftest.gd
