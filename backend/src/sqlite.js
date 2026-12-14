import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { sqlPersistence } from './persistence.js';

export function sqlitePersistence(path) {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
  db.exec(readFileSync(new URL('../db/migrations/0001_state.sql', import.meta.url), 'utf8'));
  return {
    ...sqlPersistence({
      prepare(sql) {
        const stmt = db.prepare(sql);
        return { first: () => stmt.get(), bind: (...params) => ({ run: () => ({ meta: stmt.run(...params) }) }) };
      },
    }),
    close: () => db.close(),
  };
}
