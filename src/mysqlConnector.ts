import * as mysql from 'mysql2/promise';

export interface Column {
  name: string; type: string; nullable: boolean;
  isPrimaryKey: boolean; isForeignKey: boolean; isUnique: boolean;
  isAutoIncrement: boolean; defaultValue: string | null; comment: string;
  _originalName?: string;
}
export interface Table {
  name: string; columns: Column[]; engine: string; comment: string; rowCount: number;
  _originalName?: string;
}
export interface Relationship {
  id: string; fromTable: string; fromColumn: string;
  toTable: string; toColumn: string; constraintName: string;
  onDelete: string; onUpdate: string;
}
export interface DatabaseSchema {
  databaseName: string; tables: Table[]; relationships: Relationship[]; analyzedAt: string;
  _deletedTables?: string[];
  _deletedColumns?: {table: string; column: string}[];
}

/** Safely escape a MySQL identifier: wrap in backticks, double any internal backticks */
export function escId(name: string): string {
  return '`' + name.replace(/`/g, '``') + '`';
}

/** Validate an identifier: only safe chars, max 64 chars */
export function isValidIdent(s: string): boolean {
  return /^[a-zA-Z0-9_$][a-zA-Z0-9_$]*$/.test(s) && s.length <= 64;
}

/** Whitelist of allowed simple SQL data types (no ENUM/SET — those use parseColumnType's dedicated branch). */
const TYPE_NAMES = new Set([
  'INT', 'INTEGER', 'BIGINT', 'SMALLINT', 'TINYINT', 'MEDIUMINT',
  'FLOAT', 'DOUBLE', 'DECIMAL', 'NUMERIC', 'BIT', 'BOOLEAN', 'BOOL',
  'DATE', 'DATETIME', 'TIMESTAMP', 'TIME', 'YEAR',
  'CHAR', 'VARCHAR', 'BINARY', 'VARBINARY',
  'TINYBLOB', 'BLOB', 'MEDIUMBLOB', 'LONGBLOB',
  'TINYTEXT', 'TEXT', 'MEDIUMTEXT', 'LONGTEXT',
  'JSON', 'GEOMETRY', 'POINT', 'LINESTRING', 'POLYGON',
]);

/** Parse the body of an ENUM(...) / SET(...) into validated string values. Returns null on malformed input. */
function parseEnumValues(body: string): string[] | null {
  const values: string[] = [];
  let i = 0;
  while (i < body.length) {
    while (i < body.length && /\s/.test(body[i])) { i++; }
    if (body[i] !== "'") { return null; }
    i++;
    let s = '';
    while (i < body.length) {
      if (body[i] === '\\' && i + 1 < body.length) { s += body[i + 1]; i += 2; continue; }
      if (body[i] === "'") {
        if (body[i + 1] === "'") { s += "'"; i += 2; continue; }
        break;
      }
      s += body[i++];
    }
    if (body[i] !== "'") { return null; }
    i++;
    values.push(s);
    while (i < body.length && /\s/.test(body[i])) { i++; }
    if (i < body.length) {
      if (body[i] !== ',') { return null; }
      i++;
    }
  }
  return values.length > 0 ? values : null;
}

/**
 * Strictly parse a column type and return a re-canonicalised, safe version,
 * or null if the input is unrecognised. The output string is built from
 * validated tokens — never the raw input — so it is safe to concatenate
 * into DDL statements.
 */
export function parseColumnType(raw: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed.length > 200) { return null; }

  const enumMatch = trimmed.match(/^(ENUM|SET)\s*\(([\s\S]+)\)$/i);
  if (enumMatch) {
    const name = enumMatch[1].toUpperCase();
    const values = parseEnumValues(enumMatch[2].trim());
    if (!values) { return null; }
    const escaped = values.map(v => "'" + v.replace(/\\/g, '\\\\').replace(/'/g, "''") + "'");
    return name + '(' + escaped.join(',') + ')';
  }

  const m = trimmed.match(/^([A-Za-z]+)(?:\((\d+)(?:\s*,\s*(\d+))?\))?(\s+UNSIGNED)?(\s+ZEROFILL)?$/);
  if (!m) { return null; }
  const name = m[1].toUpperCase();
  if (!TYPE_NAMES.has(name)) { return null; }
  let out = name;
  if (m[2]) { out += '(' + m[2] + (m[3] ? ',' + m[3] : '') + ')'; }
  if (m[4]) { out += ' UNSIGNED'; }
  if (m[5]) { out += ' ZEROFILL'; }
  return out;
}

/** Strict whitelist of FK ON DELETE / ON UPDATE actions. */
export const FK_ACTIONS = new Set(['RESTRICT', 'CASCADE', 'SET NULL', 'NO ACTION', 'SET DEFAULT']);

/** Numeric literal pattern (no Infinity, no hex, no exponent — strict SQL number). */
const NUMERIC_RE = /^-?(?:\d+\.?\d*|\.\d+)$/;
/** SQL keywords accepted as raw DEFAULT tokens. */
const DEFAULT_KEYWORDS = new Set(['CURRENT_TIMESTAMP', 'NULL', 'TRUE', 'FALSE']);

/** Returns true if the given default value can be emitted as a raw SQL token (keyword or number). */
export function isRawDefault(dv: string): boolean {
  return DEFAULT_KEYWORDS.has(dv.toUpperCase()) || NUMERIC_RE.test(dv);
}

export type SSLMode = 'off' | 'verify' | 'insecure';

export class MySQLConnector {
  private connection: mysql.Connection | null = null;
  private host: string; private port: number;
  private user: string; private password: string;
  private database: string = '';
  private sslMode: SSLMode;

  constructor(host: string, port: number, user: string, password: string, sslMode: SSLMode = 'off') {
    this.host = host; this.port = port; this.user = user; this.password = password;
    this.sslMode = sslMode;
  }

  setDatabase(db: string) { this.database = db; }

  private async getConnection(): Promise<mysql.Connection> {
    if (!this.connection) {
      const opts: mysql.ConnectionOptions = {
        host: this.host, port: this.port, user: this.user,
        password: this.password, database: this.database || undefined,
        connectTimeout: 10000,
      };
      if (this.sslMode === 'verify') {
        opts.ssl = { rejectUnauthorized: true, minVersion: 'TLSv1.2' };
      } else if (this.sslMode === 'insecure') {
        opts.ssl = { rejectUnauthorized: false, minVersion: 'TLSv1.2' };
      }
      this.connection = await mysql.createConnection(opts);
    }
    return this.connection;
  }

  async listDatabases(): Promise<string[]> {
    const conn = await this.getConnection();
    const [rows] = await conn.query('SHOW DATABASES');
    return (rows as any[]).map(r => r.Database)
      .filter((db: string) => !['information_schema','performance_schema','mysql','sys'].includes(db));
  }

  async introspectSchema(): Promise<DatabaseSchema> {
    const conn = await this.getConnection();
    if (this.database) {
      await conn.query('USE ' + escId(this.database));
    }

    const [tableRows] = await conn.query(
      'SELECT TABLE_NAME as tableName, ENGINE as engine, TABLE_COMMENT as comment, TABLE_ROWS as rowCount ' +
      'FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = \'BASE TABLE\' ORDER BY TABLE_NAME',
      [this.database]
    );

    const tables: Table[] = [];
    for (const tableRow of tableRows as any[]) {
      const [colRows] = await conn.query(
        'SELECT COLUMN_NAME as name, COLUMN_TYPE as type, IS_NULLABLE as nullable, ' +
        'COLUMN_KEY as columnKey, EXTRA as extra, COLUMN_DEFAULT as defaultValue, COLUMN_COMMENT as comment ' +
        'FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION',
        [this.database, tableRow.tableName]
      );

      const [fkRows] = await conn.query(
        'SELECT COLUMN_NAME as colName FROM information_schema.KEY_COLUMN_USAGE ' +
        'WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND REFERENCED_TABLE_NAME IS NOT NULL',
        [this.database, tableRow.tableName]
      );
      const fkCols = new Set((fkRows as any[]).map(r => r.colName));

      const columns: Column[] = (colRows as any[]).map(c => ({
        name: c.name, type: c.type, nullable: c.nullable === 'YES',
        isPrimaryKey: c.columnKey === 'PRI', isForeignKey: fkCols.has(c.name),
        isUnique: c.columnKey === 'UNI', isAutoIncrement: (c.extra || '').includes('auto_increment'),
        defaultValue: c.defaultValue, comment: c.comment || '',
      }));

      tables.push({
        name: tableRow.tableName, columns, engine: tableRow.engine || 'InnoDB',
        comment: tableRow.comment || '', rowCount: tableRow.rowCount || 0,
      });
    }

    const [relRows] = await conn.query(
      'SELECT CONSTRAINT_NAME as constraintName, TABLE_NAME as fromTable, COLUMN_NAME as fromColumn, ' +
      'REFERENCED_TABLE_NAME as toTable, REFERENCED_COLUMN_NAME as toColumn ' +
      'FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA = ? AND REFERENCED_TABLE_NAME IS NOT NULL',
      [this.database]
    );

    const [refRows] = await conn.query(
      'SELECT CONSTRAINT_NAME as constraintName, DELETE_RULE as onDelete, UPDATE_RULE as onUpdate ' +
      'FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ?',
      [this.database]
    );

    const rules = new Map<string, {onDelete:string;onUpdate:string}>();
    for (const r of refRows as any[]) {
      rules.set(r.constraintName, {onDelete: r.onDelete, onUpdate: r.onUpdate});
    }

    const relationships: Relationship[] = (relRows as any[]).map((r, i) => {
      const rule = rules.get(r.constraintName) || {onDelete:'RESTRICT',onUpdate:'RESTRICT'};
      return {
        id: 'rel_' + i, fromTable: r.fromTable, fromColumn: r.fromColumn,
        toTable: r.toTable, toColumn: r.toColumn, constraintName: r.constraintName,
        onDelete: rule.onDelete, onUpdate: rule.onUpdate,
      };
    });

    return { databaseName: this.database, tables, relationships, analyzedAt: new Date().toISOString() };
  }

  /** Execute raw SQL (only for trusted/generated statements) */
  async execute(sql: string) {
    const conn = await this.getConnection();
    await conn.query(sql);
  }

  /** Execute parameterized query (use ?? for identifiers, ? for values) */
  async executeParam(sql: string, params: any[]) {
    const conn = await this.getConnection();
    await conn.query(sql, params);
  }

  async disconnect() {
    if (this.connection) { await this.connection.end(); this.connection = null; }
  }
}
