#!/usr/bin/env bash
# Builds the signed Mac app update: the dmg, the .app.tar.gz with its signature, and latest.json.
# It publishes nothing. At the end it prints the `gh release create` command for you to run.
# Needs the private key at ~/.tauri/atelier-updater.key and its password in the environment
# (TAURI_SIGNING_PRIVATE_KEY_PASSWORD, for example in ~/.config/zsh/local.zsh). Run it with
# `mise run desktop:release`, which builds the web app first. Steps: docs/development/mac-app.md.
source "$(dirname "$0")/lib.sh"

KEY_FILE="$HOME/.tauri/atelier-updater.key"
REPO=pavstev/atelier
CONF=app/desktop/tauri.conf.json
BUNDLE=app/desktop/target/release/bundle

[ "$(uname -m)" = arm64 ] || { echo "This script builds the darwin-aarch64 update: run it on an Apple silicon Mac." >&2; exit 1; }
command -v jq >/dev/null || { echo "jq is missing (mise install, or brew install jq)." >&2; exit 1; }
[ -f "$KEY_FILE" ] || { echo "No key at $KEY_FILE. Make it with: cargo tauri signer generate -w $KEY_FILE" >&2; exit 1; }
# Only checks that the variable is set. The value is never printed.
[ -n "${TAURI_SIGNING_PRIVATE_KEY_PASSWORD:-}" ] || {
  echo "TAURI_SIGNING_PRIVATE_KEY_PASSWORD is not set. Put it in ~/.config/zsh/local.zsh, open a new shell, run again." >&2
  exit 1
}
export TAURI_SIGNING_PRIVATE_KEY_PASSWORD
TAURI_SIGNING_PRIVATE_KEY=$(<"$KEY_FILE")
export TAURI_SIGNING_PRIVATE_KEY

version=$(jq -r .version "$CONF")
cargo_version=$(sed -n 's/^version = "\(.*\)"$/\1/p' app/desktop/Cargo.toml | head -n 1)
[ "$version" = "$cargo_version" ] || { echo "Version mismatch: tauri.conf.json $version, Cargo.toml $cargo_version." >&2; exit 1; }
grep -q UPDATER_PUBKEY_PENDING "$CONF" && { echo "$CONF still holds UPDATER_PUBKEY_PENDING. Put the public key there first." >&2; exit 1; }

stage "build Atelier $version (signed update)"
(cd app/desktop && cargo tauri build --config '{"bundle":{"createUpdaterArtifacts":true}}')

tarball="$BUNDLE/macos/Atelier.app.tar.gz"
sigfile="$tarball.sig"
dmg="$BUNDLE/dmg/Atelier_${version}_aarch64.dmg"
for f in "$tarball" "$sigfile" "$dmg"; do
  [ -f "$f" ] || { echo "Missing build output: $f" >&2; exit 1; }
done

stage "write latest.json"
out="$BUNDLE/latest.json"
jq -n \
  --arg version "$version" \
  --arg notes "Atelier $version" \
  --arg date "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  --arg sig "$(<"$sigfile")" \
  --arg url "https://github.com/$REPO/releases/download/v$version/Atelier.app.tar.gz" \
  '{version: $version, notes: $notes, pub_date: $date,
    platforms: {"darwin-aarch64": {signature: $sig, url: $url}}}' >"$out"

stage "done, nothing published"
echo "Run this to publish (after you check the files):"
echo
echo "gh release create v$version --repo $REPO --title 'Atelier $version' --notes 'Atelier $version' \\"
echo "  '$dmg' '$tarball' '$out'"
