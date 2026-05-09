import * as vscode from 'vscode';
import * as crypto from 'crypto';
import { DatabaseSchema, MySQLConnector, escId, isValidIdent, parseColumnType, FK_ACTIONS, isRawDefault } from './mysqlConnector';
import { getWebviewContent } from './webviewContent';

export class DiagramPanel {
  public static currentPanel: DiagramPanel | undefined;
  private readonly panel: vscode.WebviewPanel;
  private disposables: vscode.Disposable[] = [];
  private connector: MySQLConnector | undefined;

  public static createOrShow(extensionUri: vscode.Uri, schema: DatabaseSchema, connector?: MySQLConnector) {
    const column = vscode.window.activeTextEditor ? vscode.window.activeTextEditor.viewColumn : undefined;
    if (DiagramPanel.currentPanel) {
      DiagramPanel.currentPanel.panel.reveal(column);
      DiagramPanel.currentPanel.update(schema);
      if (connector) DiagramPanel.currentPanel.connector = connector;
      return;
    }
    const panel = vscode.window.createWebviewPanel('dbVisualizer', 'DB: ' + schema.databaseName,
      column || vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [vscode.Uri.joinPath(extensionUri, 'media')],
      }
    );
    DiagramPanel.currentPanel = new DiagramPanel(panel, schema, connector);
  }

  private constructor(panel: vscode.WebviewPanel, schema: DatabaseSchema, connector?: MySQLConnector) {
    this.panel = panel;
    this.connector = connector;
    this.update(schema);
    this.panel.webview.onDidReceiveMessage(async (msg) => {
      if (msg.command === 'exportSQL') {
        vscode.workspace.openTextDocument({ content: msg.data, language: 'sql' }).then(doc => vscode.window.showTextDocument(doc));
      }
      if (msg.command === 'sync') {
        if (!this.connector) {
          vscode.window.showWarningMessage('Keine MySQL-Verbindung! Zuerst mit "Connect to MySQL" verbinden.');
          this.panel.webview.postMessage({ command: 'syncResult', ok: 0, fail: 0, error: 'Keine Verbindung' });
          return;
        }
        try {
          const desired = msg.schema;
          const current = await this.connector.introspectSchema();
          const stmts: string[] = [];
          const curTbls: Record<string, any> = {};
          current.tables.forEach(t => { curTbls[t.name] = t; });

          // Validate all identifiers before generating SQL
          const allIdents: string[] = [];
          for (const t of desired.tables) {
            allIdents.push(t.name);
            if (t._originalName) { allIdents.push(t._originalName); }
            for (const c of t.columns) {
              allIdents.push(c.name);
              if (c._originalName) { allIdents.push(c._originalName); }
            }
          }
          for (const r of desired.relationships) {
            allIdents.push(r.fromTable, r.fromColumn, r.toTable, r.toColumn, r.constraintName);
          }
          const badIdent = allIdents.find(id => !isValidIdent(id));
          if (badIdent) {
            vscode.window.showErrorMessage('Ungueltiger Bezeichner: "' + badIdent + '". Nur Buchstaben, Zahlen, _ und $ erlaubt.');
            this.panel.webview.postMessage({ command: 'syncResult', ok: 0, fail: 1 });
            return;
          }

          const esc = (s: string) => (s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");

          const safeType = (t: string): string => {
            const parsed = parseColumnType(t);
            if (!parsed) { throw new Error('Ungueltiger Datentyp: ' + t); }
            return parsed;
          };

          const colDef = (c: any): string => {
            const type = safeType(c.type);
            let d = escId(c.name) + ' ' + type;
            if (!c.nullable) { d += ' NOT NULL'; } else { d += ' NULL'; }
            if (c.isAutoIncrement) { d += ' AUTO_INCREMENT'; }
            if (c.defaultValue != null && String(c.defaultValue) !== '') {
              const dv = String(c.defaultValue);
              if (isRawDefault(dv)) {
                d += ' DEFAULT ' + dv.toUpperCase();
              } else {
                d += " DEFAULT '" + esc(dv) + "'";
              }
            }
            if (c.comment) { d += " COMMENT '" + esc(c.comment) + "'"; }
            return d;
          };

          const colEq = (a: any, b: any): boolean =>
            a.type.toLowerCase() === b.type.toLowerCase() && a.nullable === b.nullable &&
            a.isAutoIncrement === b.isAutoIncrement && String(a.defaultValue ?? '') === String(b.defaultValue ?? '') &&
            (a.comment || '') === (b.comment || '') &&
            !!a.isPrimaryKey === !!b.isPrimaryKey && !!a.isUnique === !!b.isUnique;

          // Validate identifiers in deletion lists from the webview before they are escaped & emitted.
          const deletedCols: {table: string; column: string}[] = Array.isArray(desired._deletedColumns) ? desired._deletedColumns : [];
          for (const dc of deletedCols) {
            if (!dc || !isValidIdent(dc.table) || !isValidIdent(dc.column)) {
              throw new Error('Ungueltiger Bezeichner in geloeschten Spalten');
            }
          }
          const deletedTbls: string[] = Array.isArray(desired._deletedTables) ? desired._deletedTables : [];
          for (const dt of deletedTbls) {
            if (!isValidIdent(dt)) {
              throw new Error('Ungueltiger Tabellenname in geloeschten Tabellen: ' + dt);
            }
          }

          // Phase 1: Disable FK checks
          stmts.push('SET FOREIGN_KEY_CHECKS = 0');

          // Phase 2: Drop deleted columns
          for (const dc of deletedCols) {
            if (curTbls[dc.table]) {
              const curCol = curTbls[dc.table].columns.find((c: any) => c.name === dc.column);
              if (curCol) {
                stmts.push('ALTER TABLE ' + escId(dc.table) + ' DROP COLUMN ' + escId(dc.column));
              }
            }
          }

          // Phase 3: Drop deleted tables
          for (const dt of deletedTbls) {
            if (curTbls[dt]) {
              stmts.push('DROP TABLE ' + escId(dt));
            }
          }

          // Phase 4: Drop current FKs
          for (const r of current.relationships) {
            if (!deletedTbls.includes(r.fromTable)) {
              stmts.push('ALTER TABLE ' + escId(r.fromTable) + ' DROP FOREIGN KEY ' + escId(r.constraintName));
            }
          }

          // Phase 5: Rename tables
          for (const t of desired.tables) {
            if (t._originalName && t._originalName !== t.name && curTbls[t._originalName]) {
              stmts.push('RENAME TABLE ' + escId(t._originalName) + ' TO ' + escId(t.name));
            }
          }

          // Phase 6: Create new tables
          for (const t of desired.tables) {
            const dbName = t._originalName || t.name;
            if (!curTbls[dbName]) {
              let sql = 'CREATE TABLE ' + escId(t.name) + ' (\n';
              const defs = t.columns.map((c: any) => '  ' + colDef(c));
              const pks = t.columns.filter((c: any) => c.isPrimaryKey).map((c: any) => escId(c.name));
              if (pks.length) { defs.push('  PRIMARY KEY (' + pks.join(', ') + ')'); }
              t.columns.filter((c: any) => c.isUnique && !c.isPrimaryKey).forEach((c: any) => {
                defs.push('  UNIQUE KEY ' + escId('uq_' + c.name) + ' (' + escId(c.name) + ')');
              });
              sql += defs.join(',\n') + '\n) ENGINE=' + (t.engine === 'MyISAM' ? 'MyISAM' : t.engine === 'MEMORY' ? 'MEMORY' : 'InnoDB');
              if (t.comment) { sql += " COMMENT='" + esc(t.comment) + "'"; }
              stmts.push(sql);
            }
          }

          // Phase 7: Alter existing tables
          for (const t of desired.tables) {
            const dbName = t._originalName || t.name;
            const cur = curTbls[dbName];
            if (!cur) { continue; }
            const ecm: Record<string, any> = {};
            cur.columns.forEach((c: any) => { ecm[c.name] = c; });
            const parts: string[] = [];

            for (const c of t.columns) {
              const origColName = c._originalName;
              if (origColName && origColName !== c.name && ecm[origColName]) {
                parts.push('CHANGE COLUMN ' + escId(origColName) + ' ' + colDef(c));
              } else {
                const lookupName = origColName || c.name;
                const ec = ecm[lookupName];
                if (!ec) {
                  parts.push('ADD COLUMN ' + colDef(c));
                } else if (!colEq(ec, c)) {
                  parts.push('MODIFY COLUMN ' + colDef(c));
                }
              }
            }

            const curPks = cur.columns.filter((c: any) => c.isPrimaryKey).map((c: any) => c.name).sort().join(',');
            const desPks = t.columns.filter((c: any) => c.isPrimaryKey).map((c: any) => c.name).sort().join(',');
            if (curPks !== desPks) {
              if (curPks) { parts.push('DROP PRIMARY KEY'); }
              if (desPks) {
                const pkCols = t.columns.filter((c: any) => c.isPrimaryKey).map((c: any) => escId(c.name));
                parts.push('ADD PRIMARY KEY (' + pkCols.join(', ') + ')');
              }
            }

            const safeEngine = t.engine === 'MyISAM' ? 'MyISAM' : t.engine === 'MEMORY' ? 'MEMORY' : 'InnoDB';
            if ((cur.engine || '') !== (t.engine || '')) { parts.push('ENGINE=' + safeEngine); }
            if ((cur.comment || '') !== (t.comment || '')) { parts.push("COMMENT='" + esc(t.comment || '') + "'"); }
            if (parts.length) { stmts.push('ALTER TABLE ' + escId(t.name) + ' ' + parts.join(', ')); }
          }

          // Phase 8: Add desired FKs
          for (const r of desired.relationships) {
            const onDel = String(r.onDelete || '').toUpperCase();
            const onUpd = String(r.onUpdate || '').toUpperCase();
            if (!FK_ACTIONS.has(onDel) || !FK_ACTIONS.has(onUpd)) {
              throw new Error('Ungueltige FK-Aktion: ' + r.onDelete + '/' + r.onUpdate);
            }
            const refTbl = desired.tables.find((x: any) => x.name === r.toTable);
            const fkTbl = desired.tables.find((x: any) => x.name === r.fromTable);
            if (refTbl && fkTbl) {
              const refCol = refTbl.columns.find((x: any) => x.name === r.toColumn);
              const fkCol = fkTbl.columns.find((x: any) => x.name === r.fromColumn);
              if (refCol && fkCol) {
                const refType = parseColumnType(refCol.type);
                if (!refType) { throw new Error('Ungueltiger Typ fuer FK: ' + refCol.type); }
                stmts.push('ALTER TABLE ' + escId(r.fromTable) + ' MODIFY COLUMN ' + escId(r.fromColumn) + ' ' + refType + (fkCol.nullable ? ' NULL' : ' NOT NULL'));
              }
            }
            stmts.push('ALTER TABLE ' + escId(r.fromTable) + ' ADD CONSTRAINT ' + escId(r.constraintName) + ' FOREIGN KEY (' + escId(r.fromColumn) + ') REFERENCES ' + escId(r.toTable) + ' (' + escId(r.toColumn) + ') ON DELETE ' + onDel + ' ON UPDATE ' + onUpd);
          }

          let ok = 0, fail = 0;
          const errors: string[] = [];
          try {
            for (const sql of stmts) {
              try { await this.connector.execute(sql); ok++; }
              catch (e: any) { const errno = (e as any).errno || 0; if (errno === 1091 || errno === 1061) { ok++; } else { fail++; errors.push(sql + ' -> ' + e.message); } }
            }
          } finally {
            // Always re-enable FK checks, even if a statement above threw — the connection is reused
            // for the same session, so a partial failure must not leave it with FK checks disabled.
            try { await this.connector.execute('SET FOREIGN_KEY_CHECKS = 1'); } catch { /* ignore */ }
          }
          if (fail === 0) {
            vscode.window.showInformationMessage(ok <= 1 ? 'Schema ist bereits synchron!' : 'Sync erfolgreich! ' + (ok - 1) + ' Aenderungen.');
            this.panel.webview.postMessage({ command: 'syncResult', ok, fail, clearTracking: true });
          } else {
            vscode.window.showWarningMessage('Sync: ' + Math.max(0, ok - 1) + ' OK, ' + fail + ' Fehler. ' + errors[0]);
            this.panel.webview.postMessage({ command: 'syncResult', ok, fail });
          }
        } catch (err: any) {
          vscode.window.showErrorMessage('Sync fehlgeschlagen: ' + err.message);
          this.panel.webview.postMessage({ command: 'syncResult', ok: 0, fail: 1 });
        }
      }
    }, null, this.disposables);
    this.panel.onDidDispose(() => this.dispose(), null, this.disposables);
  }

  public update(schema: DatabaseSchema) {
    const nonce = crypto.randomBytes(16).toString('base64');
    this.panel.webview.html = getWebviewContent(schema, {
      nonce,
      cspSource: this.panel.webview.cspSource,
    });
  }

  private dispose() {
    DiagramPanel.currentPanel = undefined;
    this.panel.dispose();
    this.disposables.forEach(d => d.dispose());
  }
}
