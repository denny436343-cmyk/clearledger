import fs from 'node:fs';
import path from 'node:path';
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import { runMigrations } from './migrations';
import type { SqlDatabaseAdapter } from './adapter';

const SQLITE_MAGIC = 'SQLite format 3\0';

let sqlModulePromise: Promise<SqlJsStatic> | null = null;

function resolveWasmPath(): string {
  const candidates: string[] = [];

  try {
    const resolved = require.resolve('sql.js/dist/sql-wasm.wasm');
    candidates.push(resolved.replace('app.asar', 'app.asar.unpacked'));
    candidates.push(resolved);
  } catch {
    // Fallback paths below
  }

  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string })
    .resourcesPath;
  if (resourcesPath) {
    candidates.push(
      path.join(
        resourcesPath,
        'app.asar.unpacked',
        'node_modules',
        'sql.js',
        'dist',
        'sql-wasm.wasm',
      ),
    );
  }

  candidates.push(
    path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
  );

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(`Unable to locate sql-wasm.wasm. Checked: ${candidates.join(', ')}`);
}

export async function getSqlJs(): Promise<SqlJsStatic> {
  if (!sqlModulePromise) {
    const wasmPath = resolveWasmPath();
    const wasmBuf = fs.readFileSync(wasmPath);
    const wasmBinary = wasmBuf.buffer.slice(
      wasmBuf.byteOffset,
      wasmBuf.byteOffset + wasmBuf.byteLength,
    );
    sqlModulePromise = initSqlJs({ wasmBinary });
  }
  return sqlModulePromise;
}

/**
 * Atomically writes binary data to targetPath via temp file + fsync + rename.
 * Ensures the SQLite database file on disk is never left half-written on crash.
 */
export function writeFileAtomic(targetPath: string, data: Uint8Array): void {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });

  const tmpPath = path.join(
    dir,
    `.${path.basename(targetPath)}.tmp.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2, 8)}`,
  );

  let fd: number | null = null;
  try {
    fd = fs.openSync(tmpPath, 'w', 0o600);
    fs.writeSync(fd, data, 0, data.byteLength, 0);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore close errors during cleanup
      }
    }
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // ignore cleanup errors
    }
    throw err;
  }
}

export class DatabaseConnection implements SqlDatabaseAdapter {
  private sql: SqlJsStatic;
  private db: Database;
  public readonly dbPath: string;
  private closed = false;

  private constructor(sql: SqlJsStatic, db: Database, dbPath: string) {
    this.sql = sql;
    this.db = db;
    this.dbPath = dbPath;
  }

  static async open(dbPath: string): Promise<DatabaseConnection> {
    const sql = await getSqlJs();
    let db: Database;

    if (fs.existsSync(dbPath)) {
      const bytes = fs.readFileSync(dbPath);
      db = new sql.Database(bytes);
    } else {
      db = new sql.Database();
    }

    const conn = new DatabaseConnection(sql, db, dbPath);
    conn.db.run('PRAGMA foreign_keys = ON;');
    const migrated = runMigrations(conn.db);
    if (migrated > 0 || !fs.existsSync(dbPath)) {
      conn.persist();
    }
    return conn;
  }

  get instance(): Database {
    if (this.closed) {
      throw new Error('DatabaseConnection is closed');
    }
    return this.db;
  }

  persist(): void {
    if (this.closed) {
      throw new Error('Cannot persist closed database');
    }
    const bytes = this.db.export();
    writeFileAtomic(this.dbPath, bytes);
  }

  backupTo(destinationPath: string): void {
    if (this.closed) {
      throw new Error('Cannot backup closed database');
    }
    const bytes = this.db.export();
    writeFileAtomic(destinationPath, bytes);
  }

  restoreFrom(sourcePath: string): void {
    if (this.closed) {
      throw new Error('Cannot restore into closed database');
    }
    if (!fs.existsSync(sourcePath)) {
      throw new Error('Backup file does not exist');
    }
    const raw = fs.readFileSync(sourcePath);
    if (raw.byteLength < 100) {
      throw new Error('Invalid SQLite database file (file is too small)');
    }
    const header = raw.subarray(0, 16).toString('utf8');
    if (header !== SQLITE_MAGIC) {
      throw new Error('Selected file is not a valid SQLite 3 database');
    }

    // Validate in an isolated in-memory instance before replacing active DB
    const candidate = new this.sql.Database(raw);
    try {
      const check = candidate.exec('PRAGMA integrity_check;');
      const status = check[0]?.values[0]?.[0];
      if (status !== 'ok') {
        throw new Error(`SQLite integrity check failed: ${String(status)}`);
      }
      candidate.run('PRAGMA foreign_keys = ON;');
      // Verify core ClearLedger tables or migrate older versions cleanly
      const tables = candidate.exec(
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('accounts','categories','transactions','budgets','settings');",
      );
      const foundTables = new Set((tables[0]?.values ?? []).map((row) => String(row[0])));
      if (!foundTables.has('accounts') || !foundTables.has('transactions')) {
        throw new Error('Backup file is not a ClearLedger database');
      }
      runMigrations(candidate);
      const validatedBytes = candidate.export();
      writeFileAtomic(this.dbPath, validatedBytes);

      const previous = this.db;
      this.db = candidate;
      previous.close();
    } catch (err) {
      candidate.close();
      throw err;
    }
  }

  reset(): void {
    if (this.closed) {
      throw new Error('Cannot reset closed database');
    }
    const fresh = new this.sql.Database();
    fresh.run('PRAGMA foreign_keys = ON;');
    runMigrations(fresh);
    const bytes = fresh.export();
    writeFileAtomic(this.dbPath, bytes);
    const previous = this.db;
    this.db = fresh;
    previous.close();
  }

  getSizeBytes(): number {
    try {
      return fs.statSync(this.dbPath).size;
    } catch {
      return this.db.export().byteLength;
    }
  }

  close(): void {
    if (!this.closed) {
      this.db.close();
      this.closed = true;
    }
  }
}
