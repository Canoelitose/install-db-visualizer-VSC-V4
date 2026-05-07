# Installation – DB Visualizer (VS Code Extension)

Diese Extension läuft auf **Windows, macOS und Linux**. Sie wird lokal aus dem
Quelltext gebaut und als `.vsix` in VS Code (oder VSCodium / Cursor)
installiert.

## Voraussetzungen (alle Plattformen)

- **Node.js 18+** und **npm** – <https://nodejs.org/>
- **VS Code 1.85+** mit dem `code` CLI auf dem `PATH`
  (in VS Code: *Command Palette* → `Shell Command: Install 'code' command in PATH`).
  VSCodium (`codium`) und Cursor (`cursor`) werden ebenfalls automatisch erkannt.
- Optional: ein erreichbarer MySQL-Server zum Verbinden.

---

## Schnellstart

### Windows

Doppelklick auf `install.bat`, oder in PowerShell:

```powershell
.\install.ps1
```

Falls PowerShell die Skriptausführung blockiert, einmalig:

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

### macOS / Linux

```bash
chmod +x install.sh
./install.sh
```

Die Skripte erledigen automatisch:

1. Prüfen, ob Node.js / npm installiert sind
2. `npm install` (Dependencies)
3. `npm run compile` (TypeScript → `out/`)
4. `npm run package` (`.vsix` mit `@vscode/vsce` erzeugen)
5. `code --install-extension db-visualizer.vsix --force`

Anschließend VS Code neu starten – die Befehle erscheinen unter
**„DB Visualizer: …"** in der Command Palette.

---

## Manuelle Installation (alle Plattformen)

```bash
npm install
npm run compile
npm run package          # erzeugt db-visualizer.vsix
code --install-extension db-visualizer.vsix --force
```

Alternativ in VS Code: **Extensions-Panel** → Menü `…` → **Install from VSIX…**
→ `db-visualizer.vsix` wählen.

---

## Plattform-spezifische Hinweise

### Windows
- Wenn `code` nicht gefunden wird: VS Code öffnen → Command Palette →
  *Shell Command: Install 'code' command in PATH*.
- Bei Bedarf Node via `winget install OpenJS.NodeJS.LTS` oder
  `choco install nodejs-lts` installieren.

### macOS
- Node via Homebrew: `brew install node`.
- Apple-Silicon: keine Sonderschritte nötig – `mysql2` ist reines JavaScript.

### Linux
- Debian/Ubuntu: `sudo apt-get install -y nodejs npm`
- Fedora: `sudo dnf install -y nodejs npm`
- Arch: `sudo pacman -S nodejs npm`
- VS Code für Linux: <https://code.visualstudio.com/Download>

---

## Deinstallation

```bash
code --uninstall-extension nils-dev.db-visualizer
```

oder im Extensions-Panel über das Zahnrad-Menü.

---

## Fehlersuche

| Problem | Lösung |
|---|---|
| `code: command not found` | In VS Code: *Shell Command: Install 'code' command in PATH* |
| `tsc: not found` | `npm install` erneut ausführen |
| `vsce` Permission / Network | Skript erneut starten – `npx --yes @vscode/vsce` lädt es lokal |
| PowerShell blockiert das Skript | `powershell -ExecutionPolicy Bypass -File .\install.ps1` |
| Extension verbindet sich nicht zu MySQL | Host/Port/User prüfen; bei Remote-DB Firewall freigeben |
