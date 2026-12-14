import { ApiError } from './rewards-store.js';

export function sqlPersistence(db) {
  return {
    async load() {
      const row = await db.prepare('SELECT version, payload FROM app_state WHERE id = 1').first();
      return row ? { version: row.version, state: JSON.parse(row.payload) } : null;
    },
    async save(version, state) {
      const payload = JSON.stringify(state);
      if (new TextEncoder().encode(payload).byteLength > 1_800_000) {
        throw new ApiError(507, '저장 구조 확장이 필요한 용량에 도달했어요.');
      }
      const result = version === null
        ? await db.prepare('INSERT OR IGNORE INTO app_state(id, version, payload) VALUES (1, 0, ?)').bind(payload).run()
        : await db.prepare('UPDATE app_state SET version = version + 1, payload = ? WHERE id = 1 AND version = ?')
          .bind(payload, version).run();
      return Number(result.meta.changes) === 1;
    },
  };
}

export function memoryPersistence() {
  let record = null;
  return {
    load: () => structuredClone(record),
    save(version, state) {
      if ((record?.version ?? null) !== version) return false;
      record = { version: (version ?? -1) + 1, state: structuredClone(state) };
      return true;
    },
  };
}
