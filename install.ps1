# DB Visualizer - Installation script for Windows (PowerShell)
# Builds the VS Code extension and installs it into VS Code (or VSCodium / Cursor).

[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
Set-Location -Path $PSScriptRoot

function Info($msg)  { Write-Host "[INFO]  $msg" -ForegroundColor Cyan }
function Warn($msg)  { Write-Host "[WARN]  $msg" -ForegroundColor Yellow }
function Fail($msg)  { Write-Host "[ERROR] $msg" -ForegroundColor Red; exit 1 }

Info "Detected platform: Windows ($([System.Environment]::OSVersion.VersionString))"

# --- check Node / npm -------------------------------------------------------
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Fail @"
Node.js is not installed.
  - winget:  winget install OpenJS.NodeJS.LTS
  - choco:   choco install nodejs-lts
  - Or download: https://nodejs.org/
"@
}
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    Fail "npm is not installed (it normally comes with Node.js)."
}
Info "Node $(node -v) / npm $(npm -v)"

# --- pick a VS Code-style CLI -----------------------------------------------
$codeCli = $null
foreach ($candidate in @("code", "code-insiders", "codium", "cursor")) {
    $cmd = Get-Command "$candidate.cmd" -ErrorAction SilentlyContinue
    if (-not $cmd) { $cmd = Get-Command $candidate -ErrorAction SilentlyContinue }
    if ($cmd) { $codeCli = $cmd.Source; break }
}

# --- install dependencies ---------------------------------------------------
Info "Installing npm dependencies..."
& npm install
if ($LASTEXITCODE -ne 0) { Fail "npm install failed." }

# --- compile ----------------------------------------------------------------
Info "Compiling TypeScript..."
& npm run compile
if ($LASTEXITCODE -ne 0) { Fail "Compilation failed." }

# --- package as VSIX --------------------------------------------------------
Info "Packaging extension as VSIX..."
& npm run package
if ($LASTEXITCODE -ne 0) { Fail "VSIX packaging failed." }

$vsixFile = Join-Path $PSScriptRoot "db-visualizer.vsix"
if (-not (Test-Path $vsixFile)) {
    Fail "Expected $vsixFile was not produced."
}
Info "Built: $vsixFile"

# --- install into editor ----------------------------------------------------
if (-not $codeCli) {
    Warn "No VS Code CLI (code/code-insiders/codium/cursor) found on PATH."
    Warn "Install manually with:  <editor> --install-extension `"$vsixFile`""
    Warn "Or in VS Code: Extensions panel -> ... menu -> Install from VSIX..."
    exit 0
}

Info "Installing into $codeCli ..."
& $codeCli --install-extension $vsixFile --force
if ($LASTEXITCODE -ne 0) { Fail "Extension installation failed." }

Info "Done. Restart your editor to activate the extension."
