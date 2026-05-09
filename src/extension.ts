import * as vscode from 'vscode';
import { MySQLConnector, DatabaseSchema, escId, isValidIdent, SSLMode } from './mysqlConnector';
import { DiagramPanel } from './diagramPanel';

interface SavedConnection {
  name: string;
  host: string;
  port: number;
  user: string;
  database?: string;
  // Legacy boolean kept for migration of older saved connections.
  useSSL?: boolean;
  sslMode?: SSLMode;
}

const ALLOWED_CHARSETS = new Set(['utf8mb4', 'utf8', 'latin1']);
const ALLOWED_COLLATIONS = new Set(['utf8mb4_unicode_ci', 'utf8_general_ci', 'latin1_swedish_ci']);

function migrateSSL(c: SavedConnection): SSLMode {
  if (c.sslMode) { return c.sslMode; }
  return c.useSSL ? 'insecure' : 'off';
}

async function pickSSLMode(): Promise<SSLMode | undefined> {
  const items: { label: string; description: string; value: SSLMode }[] = [
    { label: 'Aus', description: 'Keine Verschluesselung', value: 'off' },
    { label: 'Verifiziert', description: 'TLS mit Zertifikatspruefung (empfohlen)', value: 'verify' },
    { label: 'Unsicher (ohne Zertifikatspruefung)', description: 'TLS aktiv, Server-Zertifikat wird NICHT geprueft – nur fuer Test/Selfsigned!', value: 'insecure' },
  ];
  const pick = await vscode.window.showQuickPick(items, { placeHolder: 'SSL/TLS-Modus' });
  return pick?.value;
}

function parsePort(input: string | undefined): number | null {
  if (!input) { return null; }
  const n = Number.parseInt(input, 10);
  if (!Number.isInteger(n) || n < 1 || n > 65535) { return null; }
  return n;
}

let connector: MySQLConnector | undefined;
let currentSchema: DatabaseSchema | undefined;

function getSavedConnections(context: vscode.ExtensionContext): SavedConnection[] {
  return context.globalState.get<SavedConnection[]>('dbvis.connections', []);
}

async function saveConnection(context: vscode.ExtensionContext, conn: SavedConnection, password: string) {
  const conns = getSavedConnections(context);
  const idx = conns.findIndex(c => c.name === conn.name);
  if (idx >= 0) { conns[idx] = conn; } else { conns.push(conn); }
  await context.globalState.update('dbvis.connections', conns);
  await context.secrets.store('dbvis.pw.' + conn.name, password);
}

async function deleteConnection(context: vscode.ExtensionContext, name: string) {
  const conns = getSavedConnections(context).filter(c => c.name !== name);
  await context.globalState.update('dbvis.connections', conns);
  await context.secrets.delete('dbvis.pw.' + name);
}

export function activate(context: vscode.ExtensionContext) {
  console.log('DB Visualizer activated');

  const cmdMap: Record<string, string> = {
    'Connect to MySQL': 'dbVisualizer.connect',
    'Open Schema Diagram': 'dbVisualizer.openDiagram',
    'New Empty Diagram': 'dbVisualizer.newDiagram',
    'Create New Database': 'dbVisualizer.createDatabase',
    'Schema Uebersicht': 'dbVisualizer.schemaOverview'
  };
  vscode.window.registerTreeDataProvider('db-visualizer-view', {
    getTreeItem: (element: string) => {
      const item = new vscode.TreeItem(element);
      item.command = { command: cmdMap[element] || 'dbVisualizer.connect', title: element };
      return item;
    },
    getChildren: () => ['Connect to MySQL', 'Open Schema Diagram', 'New Empty Diagram', 'Create New Database', 'Schema Uebersicht']
  });

  const connectCmd = vscode.commands.registerCommand('dbVisualizer.connect', async () => {
    const saved = getSavedConnections(context);

    if (saved.length > 0) {
      const items: vscode.QuickPickItem[] = saved.map(c => ({
        label: c.name,
        description: c.user + '@' + c.host + ':' + c.port + (c.database ? '/' + c.database : '')
      }));
      items.push({ label: 'Neue Verbindung', description: 'Manuell eingeben' });
      items.push({ label: 'Verbindung loeschen', description: 'Gespeicherte Verbindung entfernen' });
      const pick = await vscode.window.showQuickPick(items, { placeHolder: 'Verbindung auswaehlen' });
      if (!pick) { return; }

      if (pick.label === 'Verbindung loeschen') {
        const delItems = saved.map(c => ({ label: c.name, description: c.user + '@' + c.host + ':' + c.port }));
        const delPick = await vscode.window.showQuickPick(delItems, { placeHolder: 'Welche Verbindung loeschen?' });
        if (delPick) {
          await deleteConnection(context, delPick.label);
          vscode.window.showInformationMessage('Verbindung "' + delPick.label + '" geloescht.');
        }
        return;
      }

      if (pick.label === 'Neue Verbindung') {
        return await doConnect(context, saved);
      }
      const conn = saved.find(c => c.name === pick.label);
      if (!conn) { return; }
      const storedPw = await context.secrets.get('dbvis.pw.' + conn.name);
      let pw = storedPw;
      if (pw === undefined) {
        pw = await vscode.window.showInputBox({ prompt: 'Passwort fuer ' + conn.name, password: true });
        if (pw === undefined) { return; }
      }
      return await doConnect(context, saved, conn.host, conn.port, conn.user, pw, migrateSSL(conn));
    }
    return await doConnect(context, saved);
  });

  const diagramCmd = vscode.commands.registerCommand('dbVisualizer.openDiagram', () => {
    if (!currentSchema) {
      vscode.window.showWarningMessage('Zuerst mit MySQL verbinden!');
      return;
    }
    DiagramPanel.createOrShow(context.extensionUri, currentSchema, connector);
  });

  const newDiagramCmd = vscode.commands.registerCommand('dbVisualizer.newDiagram', () => {
    const emptySchema: DatabaseSchema = {
      databaseName: 'New Diagram',
      tables: [],
      relationships: [],
      analyzedAt: new Date().toISOString()
    };
    DiagramPanel.createOrShow(context.extensionUri, emptySchema);
  });

  const createDbCmd = vscode.commands.registerCommand('dbVisualizer.createDatabase', async () => {
    const saved = getSavedConnections(context);
    let host = '', port = 3306, user = '', password = '', sslMode: SSLMode = 'off';

    if (saved.length > 0) {
      const items: vscode.QuickPickItem[] = saved.map(c => ({
        label: c.name,
        description: c.user + '@' + c.host + ':' + c.port
      }));
      items.push({ label: 'Neue Verbindung', description: 'Manuell eingeben' });
      const pick = await vscode.window.showQuickPick(items, { placeHolder: 'Server auswaehlen fuer neue Datenbank' });
      if (!pick) { return; }

      if (pick.label !== 'Neue Verbindung') {
        const conn = saved.find(c => c.name === pick.label);
        if (!conn) { return; }
        host = conn.host; port = conn.port; user = conn.user; sslMode = migrateSSL(conn);
        const storedPw = await context.secrets.get('dbvis.pw.' + conn.name);
        if (storedPw !== undefined) { password = storedPw; }
        else {
          const pw = await vscode.window.showInputBox({ prompt: 'Passwort fuer ' + conn.name, password: true });
          if (pw === undefined) { return; }
          password = pw;
        }
      }
    }

    if (!host) {
      const ih = await vscode.window.showInputBox({ prompt: 'MySQL Host', value: 'localhost' });
      if (!ih) { return; }
      host = ih;
      const ip = await vscode.window.showInputBox({
        prompt: 'MySQL Port', value: '3306',
        validateInput: (v) => parsePort(v) === null ? 'Port muss zwischen 1 und 65535 liegen' : null,
      });
      const parsedPort = parsePort(ip);
      if (parsedPort === null) { return; }
      port = parsedPort;
      const iu = await vscode.window.showInputBox({ prompt: 'MySQL Benutzername', value: 'root' });
      if (!iu) { return; }
      user = iu;
      const ipw = await vscode.window.showInputBox({ prompt: 'MySQL Passwort', password: true });
      if (ipw === undefined) { return; }
      password = ipw;
      const mode = await pickSSLMode();
      if (!mode) { return; }
      sslMode = mode;
    }

    const dbName = await vscode.window.showInputBox({
      prompt: 'Name der neuen Datenbank',
      placeHolder: 'z.B. my_new_database',
      validateInput: (v) => {
        if (!v.trim()) { return 'Name darf nicht leer sein'; }
        if (!isValidIdent(v.trim())) { return 'Nur Buchstaben, Zahlen, _ und $ erlaubt (max 64 Zeichen)'; }
        return null;
      }
    });
    if (!dbName) { return; }
    if (!isValidIdent(dbName)) { return; }

    const charsetItems: vscode.QuickPickItem[] = [
      { label: 'utf8mb4', description: 'Empfohlen - Unterstuetzt alle Unicode-Zeichen inkl. Emojis' },
      { label: 'utf8', description: 'Standard UTF-8 (3 Byte)' },
      { label: 'latin1', description: 'Westeuropaeisch' }
    ];
    const charsetPick = await vscode.window.showQuickPick(charsetItems, { placeHolder: 'Zeichensatz waehlen' });
    if (!charsetPick) { return; }
    const charset = charsetPick.label;
    const collation = charset === 'utf8mb4' ? 'utf8mb4_unicode_ci' : charset === 'utf8' ? 'utf8_general_ci' : 'latin1_swedish_ci';

    if (!ALLOWED_CHARSETS.has(charset) || !ALLOWED_COLLATIONS.has(collation)) {
      vscode.window.showErrorMessage('Ungueltiger Zeichensatz oder Collation');
      return;
    }

    try {
      const tmpConnector = new MySQLConnector(host, port, user, password, sslMode);
      await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: 'Erstelle Datenbank "' + dbName + '"...' },
        async () => {
          // MySQL does not accept prepared placeholders for DDL. dbName is identifier-validated;
          // charset/collation are constrained by the whitelist above.
          await tmpConnector.execute(
            'CREATE DATABASE ' + escId(dbName) + ' CHARACTER SET ' + charset + ' COLLATE ' + collation
          );
        }
      );
      vscode.window.showInformationMessage('Datenbank "' + dbName + '" erstellt!');

      const openNow = await vscode.window.showInformationMessage('Jetzt mit "' + dbName + '" verbinden?', 'Ja', 'Nein');
      if (openNow === 'Ja') {
        connector = tmpConnector;
        connector.setDatabase(dbName);
        currentSchema = await vscode.window.withProgress(
          { location: vscode.ProgressLocation.Notification, title: 'Analysiere Schema...' },
          () => connector!.introspectSchema()
        );
        DiagramPanel.createOrShow(context.extensionUri, currentSchema, connector);
        const connName = user + '@' + host + ':' + port + '/' + dbName;
        const doSave = await vscode.window.showInformationMessage('Verbindung speichern?', 'Ja', 'Nein');
        if (doSave === 'Ja') {
          await saveConnection(context, { name: connName, host, port, user, database: dbName, sslMode }, password);
          vscode.window.showInformationMessage('Verbindung "' + connName + '" gespeichert!');
        }
      } else {
        await tmpConnector.disconnect();
      }
    } catch (err: any) {
      vscode.window.showErrorMessage('Datenbank erstellen fehlgeschlagen: ' + err.message);
    }
  });

  const schemaOverviewCmd = vscode.commands.registerCommand('dbVisualizer.schemaOverview', async () => {
    if (!connector) {
      vscode.window.showWarningMessage('Keine MySQL-Verbindung! Zuerst mit "Connect to MySQL" verbinden.');
      return;
    }

    let S: DatabaseSchema;
    try {
      S = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: 'Lese Schema direkt von Datenbank...' },
        () => connector!.introspectSchema()
      );
    } catch (err: any) {
      vscode.window.showErrorMessage('Schema konnte nicht gelesen werden: ' + err.message);
      return;
    }

    const totalCols = S.tables.reduce((a, t) => a + t.columns.length, 0);
    let out = '';
    out += '='.repeat(70) + '\n';
    out += '  Schema Uebersicht (Live von DB): ' + S.databaseName + '\n';
    out += '  Abgefragt: ' + new Date().toLocaleString() + '\n';
    out += '  ' + S.tables.length + ' Tabellen, ' + totalCols + ' Spalten, ' + S.relationships.length + ' Beziehungen\n';
    out += '='.repeat(70) + '\n\n';

    for (const t of S.tables) {
      const pks = t.columns.filter(c => c.isPrimaryKey).map(c => c.name);
      out += '-'.repeat(70) + '\n';
      out += 'TABELLE: ' + t.name + '\n';
      out += '  Engine: ' + (t.engine || 'InnoDB');
      out += '  |  Zeilen: ~' + (t.rowCount || 0);
      if (pks.length) { out += '  |  PK: ' + pks.join(', '); }
      out += '\n';
      if (t.comment) { out += '  Kommentar: ' + t.comment + '\n'; }
      out += '-'.repeat(70) + '\n';
      out += '  ' + '#'.padEnd(4) + 'Name'.padEnd(28) + 'Typ'.padEnd(22) + 'NULL'.padEnd(7) + 'Flags\n';
      out += '  ' + '-'.repeat(4) + '-'.repeat(28) + '-'.repeat(22) + '-'.repeat(7) + '-'.repeat(25) + '\n';
      t.columns.forEach((c, i) => {
        const flags: string[] = [];
        if (c.isPrimaryKey) { flags.push('PK'); }
        if (c.isForeignKey) { flags.push('FK'); }
        if (c.isUnique && !c.isPrimaryKey) { flags.push('UQ'); }
        if (c.isAutoIncrement) { flags.push('AI'); }
        if (c.defaultValue !== null && c.defaultValue !== undefined && String(c.defaultValue) !== '') {
          flags.push('Default: ' + c.defaultValue);
        }
        if (c.comment) { flags.push('"' + c.comment + '"'); }
        const nullable = c.nullable ? 'YES' : 'NO';
        out += '  ' + String(i + 1).padEnd(4) + c.name.padEnd(28) + c.type.padEnd(22) + nullable.padEnd(7) + flags.join(', ') + '\n';
      });

      const tblFKs = S.relationships.filter(r => r.fromTable === t.name);
      if (tblFKs.length) {
        out += '\n  Foreign Keys:\n';
        for (const fk of tblFKs) {
          out += '    ' + fk.constraintName + ':  ' + fk.fromColumn + ' -> ' + fk.toTable + '.' + fk.toColumn;
          out += '  [DEL: ' + fk.onDelete + ', UPD: ' + fk.onUpdate + ']\n';
        }
      }

      const refdBy = S.relationships.filter(r => r.toTable === t.name);
      if (refdBy.length) {
        out += '\n  Referenziert von:\n';
        for (const fk of refdBy) {
          out += '    ' + fk.fromTable + '.' + fk.fromColumn + ' -> ' + fk.toColumn;
          out += '  (' + fk.constraintName + ')\n';
        }
      }
      out += '\n';
    }

    if (S.relationships.length > 0) {
      out += '='.repeat(70) + '\n';
      out += '  Alle Beziehungen (' + S.relationships.length + ')\n';
      out += '='.repeat(70) + '\n\n';
      out += '  ' + 'Constraint'.padEnd(32) + 'Von'.padEnd(30) + 'Nach'.padEnd(30) + 'Regeln\n';
      out += '  ' + '-'.repeat(32) + '-'.repeat(30) + '-'.repeat(30) + '-'.repeat(20) + '\n';
      for (const r of S.relationships) {
        const from = r.fromTable + '.' + r.fromColumn;
        const to = r.toTable + '.' + r.toColumn;
        const rules = 'DEL: ' + r.onDelete + ', UPD: ' + r.onUpdate;
        out += '  ' + r.constraintName.padEnd(32) + from.padEnd(30) + to.padEnd(30) + rules + '\n';
      }
      out += '\n';
    } else {
      out += 'Keine Beziehungen vorhanden.\n\n';
    }

    const doc = await vscode.workspace.openTextDocument({ content: out, language: 'plaintext' });
    await vscode.window.showTextDocument(doc);
  });

  context.subscriptions.push(connectCmd, diagramCmd, newDiagramCmd, createDbCmd, schemaOverviewCmd);
}

async function doConnect(context: vscode.ExtensionContext, saved: SavedConnection[], h?: string, p?: number, u?: string, pw?: string, ssl?: SSLMode) {
  let host = h || '';
  let port = p || 3306;
  let user = u || '';
  let password = pw || '';
  let sslMode: SSLMode = ssl || 'off';
  if (!host) {
    const ih = await vscode.window.showInputBox({ prompt: 'MySQL Host', value: 'localhost' });
    if (!ih) { return; }
    host = ih;
    const ip = await vscode.window.showInputBox({
      prompt: 'MySQL Port', value: '3306',
      validateInput: (v) => parsePort(v) === null ? 'Port muss zwischen 1 und 65535 liegen' : null,
    });
    const parsedPort = parsePort(ip);
    if (parsedPort === null) { return; }
    port = parsedPort;
    const iu = await vscode.window.showInputBox({ prompt: 'MySQL Benutzername', value: 'root' });
    if (!iu) { return; }
    user = iu;
    const ipw = await vscode.window.showInputBox({ prompt: 'MySQL Passwort', password: true });
    if (ipw === undefined) { return; }
    password = ipw;
    const mode = await pickSSLMode();
    if (!mode) { return; }
    sslMode = mode;
  }
  try {
    connector = new MySQLConnector(host, port, user, password, sslMode);
    const databases = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'Verbinde mit MySQL...' },
      () => connector!.listDatabases()
    );
    const dbName = await vscode.window.showQuickPick(databases, { placeHolder: 'Datenbank auswaehlen' });
    if (!dbName) { return; }
    connector.setDatabase(dbName);
    currentSchema = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'Analysiere Schema...' },
      () => connector!.introspectSchema()
    );
    vscode.window.showInformationMessage(
      'Schema geladen: ' + currentSchema.tables.length + ' Tabellen, ' + currentSchema.relationships.length + ' Beziehungen'
    );
    DiagramPanel.createOrShow(context.extensionUri, currentSchema, connector);
    const connName = user + '@' + host + ':' + port + '/' + dbName;
    const existing = saved.find(c => c.name === connName);
    if (!existing) {
      const doSave = await vscode.window.showInformationMessage('Verbindung speichern?', 'Ja', 'Nein');
      if (doSave === 'Ja') {
        await saveConnection(context, { name: connName, host, port, user, database: dbName, sslMode }, password);
        vscode.window.showInformationMessage('Verbindung "' + connName + '" gespeichert!');
      }
    } else {
      await saveConnection(context, { name: connName, host, port, user, database: dbName, sslMode }, password);
    }
  } catch (err: any) {
    vscode.window.showErrorMessage('Verbindung fehlgeschlagen: ' + err.message);
  }
}

export function deactivate() {
  connector?.disconnect();
}
