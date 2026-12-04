import type { Database } from 'sql.js';

export interface SqlDatabaseAdapter {
  readonly dbPath: string;
  readonly instance: Database;
  persist(): void;
  getSizeBytes(): number;
  reset(): void;
  close(): void;
}
