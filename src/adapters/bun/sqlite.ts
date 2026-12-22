import { closeSync, openSync } from "node:fs";
import { Database } from "bun:sqlite";
import type { SecretStore } from "../../server/contracts.ts";

export function storage(path: string): SecretStore {
  if (process.platform !== "win32" && path !== ":memory:") {
    // Set permissions at creation, before SQLite writes any data.
    closeSync(openSync(path, "a", 0o600));
  }
  const db = new Database(path);
  db.exec(`
    PRAGMA busy_timeout = 1000;
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS secrets (
      id TEXT PRIMARY KEY, secret TEXT, iv TEXT, expires INTEGER, remaining INTEGER
    );
    CREATE INDEX IF NOT EXISTS expiry ON secrets(expires);
  `);
  const insert = db.query("INSERT INTO secrets VALUES (?, ?, ?, ?, ?)");
  const take = db.query<{ secret: string; iv: string; viewsLeft: number }, [string, number]>(`UPDATE secrets SET remaining = remaining - 1
    WHERE id = ? AND expires > ? RETURNING secret, iv, remaining AS viewsLeft`);
  const remove = db.query("DELETE FROM secrets WHERE id = ?");
  const consume = db.transaction((id: string) => {
    const row = take.get(id, Date.now());
    if (!row || !row.viewsLeft) remove.run(id);
    return row && { ...row, iv: JSON.parse(row.iv) };
  });
  const purge = db.query("DELETE FROM secrets WHERE expires <= ?");
  const cleanup = () => purge.run(Date.now());
  cleanup();
  setInterval(() => {
    try {
      cleanup();
    } catch {
      console.error("SQLite cleanup failed. Retrying in one minute.");
    }
  }, 60_000);
  return {
    async create(id, { secret, iv, expiresAt, viewsLeft }) {
      insert.run(id, secret, JSON.stringify(iv), expiresAt, viewsLeft);
    },
    async consume(id) {
      return consume(id);
    },
  };
}
