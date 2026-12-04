import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import type { SqlDatabaseAdapter } from '../../electron/db/adapter';
import { runMigrations } from '../../electron/db/migrations';

const IDB_NAME = 'clearledger_storage';
const IDB_STORE = 'sqlite_files';
const IDB_KEY = 'clearledger.db';
const SQLITE_MAGIC = 'SQLite format 3\0';

let sqlPromise: Promise<SqlJsStatic> | null = null;

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Unable to open IndexedDB'));
  });
}

async function idbLoadBytes(): Promise<Uint8Array | null> {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
    req.onsuccess = () => {
      const val = req.result;
      if (val instanceof Uint8Array) resolve(val);
      else if (val instanceof ArrayBuffer) resolve(new Uint8Array(val));
      else resolve(null);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to read database'));
  });
}

async function idbSaveBytes(bytes: Uint8Array): Promise<void> {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(bytes, IDB_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save database'));
  });
}

async function loadBrowserSqlJs(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    sqlPromise = initSqlJs({
      locateFile: () => './sql-wasm.wasm',
    });
  }
  return sqlPromise;
}

export class BrowserDatabaseConnection implements SqlDatabaseAdapter {
  public readonly dbPath = 'IndexedDB://clearledger.db (On-Device SQLite)';
  private sql: SqlJsStatic;
  private db: Database;
  private lastSizeBytes = 0;
  private persistChain: Promise<void> = Promise.resolve();
  private closed = false;

  private constructor(sql: SqlJsStatic, db: Database) {
    this.sql = sql;
    this.db = db;
    this.lastSizeBytes = db.export().byteLength;
  }

  static async open(): Promise<BrowserDatabaseConnection> {
    const sql = await loadBrowserSqlJs();
    const existing = await idbLoadBytes();
    const db = existing ? new sql.Database(existing) : new sql.Database();
    const conn = new BrowserDatabaseConnection(sql, db);
    conn.db.run('PRAGMA foreign_keys = ON;');
    const migrated = runMigrations(conn.db);
    if (migrated > 0 || !existing) {
      await conn.persistAsync();
    }
    return conn;
  }

  get instance(): Database {
    if (this.closed) {
      throw new Error('Database connection is closed');
    }
    return this.db;
  }

  persist(): void {
    const bytes = this.db.export();
    this.lastSizeBytes = bytes.byteLength;
    this.persistChain = this.persistChain
      .then(() => idbSaveBytes(bytes))
      .catch((err) => {
        console.error('Failed to persist SQLite database to IndexedDB:', err);
      });
  }

  async persistAsync(): Promise<void> {
    const bytes = this.db.export();
    this.lastSizeBytes = bytes.byteLength;
    this.persistChain = this.persistChain.then(() => idbSaveBytes(bytes));
    await this.persistChain;
  }

  exportBytes(): Uint8Array {
    const bytes = this.db.export();
    this.lastSizeBytes = bytes.byteLength;
    return bytes;
  }

  async restoreFromBytes(raw: Uint8Array): Promise<void> {
    if (raw.byteLength < 100) {
      throw new Error('Invalid SQLite database file (file is too small).');
    }
    const header = new TextDecoder().decode(raw.subarray(0, 16));
    if (header !== SQLITE_MAGIC) {
      throw new Error('Selected file is not a valid SQLite 3 database.');
    }

    const candidate = new this.sql.Database(raw);
    try {
      const check = candidate.exec('PRAGMA integrity_check;');
      const status = check[0]?.values[0]?.[0];
      if (status !== 'ok') {
        throw new Error(`SQLite integrity check failed: ${String(status)}`);
      }
      candidate.run('PRAGMA foreign_keys = ON;');
      const tables = candidate.exec(
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('accounts','transactions');",
      );
      const found = new Set((tables[0]?.values ?? []).map((r) => String(r[0])));
      if (!found.has('accounts') || !found.has('transactions')) {
        throw new Error('Backup file is not a ClearLedger database.');
      }
      runMigrations(candidate);
      const validated = candidate.export();
      await idbSaveBytes(validated);
      const prev = this.db;
      this.db = candidate;
      this.lastSizeBytes = validated.byteLength;
      prev.close();
    } catch (err) {
      candidate.close();
      throw err;
    }
  }

  getSizeBytes(): number {
    return this.lastSizeBytes;
  }

  reset(): void {
    const fresh = new this.sql.Database();
    fresh.run('PRAGMA foreign_keys = ON;');
    runMigrations(fresh);
    const prev = this.db;
    this.db = fresh;
    prev.close();
    this.persist();
  }

  close(): void {
    if (!this.closed) {
      this.db.close();
      this.closed = true;
    }
  }
}
