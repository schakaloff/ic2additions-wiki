#!/usr/bin/env bash
# Refreshes data/export.json and the item icons from the running game, then rebuilds the site data.
# A Minecraft window opens for about 30 seconds and closes by itself.
# The mod's dev config is moved aside during the export so recipes come from the code defaults.
set -euo pipefail
SITE="$(cd "$(dirname "$0")/.." && pwd)"
MOD="${IC2A_MOD:-$HOME/IdeaProjects/IC2Additions}"
CFG="$MOD/run/config/ic2a.cfg"
[ -x "$MOD/gradlew" ] || { echo "Mod repo not found at $MOD. Set IC2A_MOD to its folder." >&2; exit 1; }

# Minecraft 1.12.2 only starts on Java 8
if [ -z "${JAVA_HOME:-}" ] && [ -d /usr/lib/jvm/java-8-openjdk ]; then export JAVA_HOME=/usr/lib/jvm/java-8-openjdk; fi

restore() { if [ -e "$CFG.aside" ]; then mv -f "$CFG.aside" "$CFG"; fi; }
trap restore EXIT
if [ -e "$CFG" ]; then mv "$CFG" "$CFG.aside"; fi

before="$(stat -c %Y "$SITE/data/export.json" 2>/dev/null || echo 0)"
(cd "$MOD" && IC2A_EXPORT_WIKI="$SITE" ./gradlew -I "$SITE/scripts/export-always-run.gradle" runClient)
after="$(stat -c %Y "$SITE/data/export.json" 2>/dev/null || echo 0)"
[ "$after" != "$before" ] || { echo "The game closed without writing a new export; see $MOD/run/logs/latest.log" >&2; exit 1; }

IC2A_MOD="$MOD" python3 "$SITE/scripts/build-data.py"
