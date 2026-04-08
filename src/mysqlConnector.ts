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

export class MySQLConnector {
  private connection: mysql.Connection | null = null;
  private host: string; private port: number;
  private user: string; private password: string;
  private database: string = '';
  private useSSL: boolean;

  constructor(host: string, port: number, user: string, password: string, useSSL: boolean = false) {
    this.host = host; this.port = port; this.user = user; this.password = password;
    this.useSSL = useSSL;
  }

  setDatabase(db: string) { this.database = db; }

  private async getConnection(): Promise<mysql.Connection> {
    if (!this.connection) {
      const opts: mysql.ConnectionOptions = {
        host: this.host, port: this.port, user: this.user,
        password: this.password, database: this.database || undefined,
      };
      if (this.useSSL) {
        opts.ssl = { rejectUnauthorized: false };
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
