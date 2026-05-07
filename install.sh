#!/usr/bin/env bash
# DB Visualizer - Installation script for Linux & macOS
# Builds the VS Code extension and installs it into VS Code (or VSCodium / Cursor).

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

info()  { printf "\033[1;34m[INFO]\033[0m  %s\n" "$*"; }
warn()  { printf "\033[1;33m[WARN]\033[0m  %s\n" "$*"; }
error() { printf "\033[1;31m[ERROR]\033[0m %s\n" "$*" >&2; }

# --- detect OS ---------------------------------------------------------------
OS_NAME="$(uname -s)"
case "$OS_NAME" in
  Linux*)  PLATFORM="linux"  ;;
  Darwin*) PLATFORM="macos"  ;;
  *)       PLATFORM="unknown";;
esac
info "Detected platform: $PLATFORM ($OS_NAME)"

# --- check Node / npm --------------------------------------------------------
if ! command -v node >/dev/null 2>&1; then
  error "Node.js is not installed."
  echo "  - macOS:  brew install node"
  echo "  - Linux (Debian/Ubuntu): sudo apt-get install -y nodejs npm"
  echo "  - Linux (Fedora):        sudo dnf install -y nodejs npm"
  echo "  - Or download: https://nodejs.org/"
  exit 1
fi
if ! command -v npm >/dev/null 2>&1; then
  error "npm is not installed (it normally comes with Node.js)."
  exit 1
fi
info "Node $(node -v) / npm $(npm -v)"

# --- pick a VS Code-style CLI ------------------------------------------------
CODE_CLI=""
for candidate in code code-insiders codium cursor; do
  if command -v "$candidate" >/dev/null 2>&1; then
    CODE_CLI="$candidate"
    break
  fi
done

# macOS fallback: the `code` shell helper is sometimes not on PATH
if [ -z "$CODE_CLI" ] && [ "$PLATFORM" = "macos" ]; then
  for app_path in \
    "/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code" \
    "/Applications/VSCodium.app/Contents/Resources/app/bin/codium" \
    "/Applications/Cursor.app/Contents/Resources/app/bin/cursor"; do
    if [ -x "$app_path" ]; then
      CODE_CLI="$app_path"
      break
    fi
  done
fi

# --- install dependencies ----------------------------------------------------
info "Installing npm dependencies..."
npm install

# --- compile -----------------------------------------------------------------
info "Compiling TypeScript..."
npm run compile

# --- package as VSIX ---------------------------------------------------------
info "Packaging extension as VSIX..."
npm run package

VSIX_FILE="$SCRIPT_DIR/db-visualizer.vsix"
if [ ! -f "$VSIX_FILE" ]; then
  error "Expected $VSIX_FILE was not produced."
  exit 1
fi
info "Built: $VSIX_FILE"

# --- install into editor -----------------------------------------------------
if [ -z "$CODE_CLI" ]; then
  warn "No VS Code CLI (code/code-insiders/codium/cursor) found on PATH."
  warn "Install manually with:  <editor> --install-extension \"$VSIX_FILE\""
  warn "Or in VS Code: Extensions panel -> ... menu -> Install from VSIX..."
  exit 0
fi

info "Installing into $CODE_CLI ..."
"$CODE_CLI" --install-extension "$VSIX_FILE" --force

info "Done. Restart $CODE_CLI to activate the extension."
