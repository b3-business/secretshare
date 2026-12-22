import { Database } from "bun:sqlite";
import { handle, type Store, type Action, type Renderer } from "./worker/handle.ts";

function storage(path: string): Store {
  const db = new Database(path);
  db.exec(`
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
  setInterval(cleanup, 60_000);
  return {
    getByName(id) {
      return {
        create({ secret, iv, expiresAt, viewsLeft }) {
          insert.run(id, secret, JSON.stringify(iv), expiresAt, viewsLeft);
        },
        consume: () => consume(id),
      };
    },
  };
}

/** @public Called by the generated Bun entry point. */
export function serve(start: Renderer, assets: ReadonlyMap<string, Blob>) {
  const namespace = storage(process.env.DATABASE_PATH || "secretshare.sqlite");
  const counts = new Map<string, number>();
  let minute: number;
  function allowed(ip: string, action: Action) {
    const now = Math.floor(Date.now() / 60_000);
    if (now !== minute) {
      counts.clear();
      minute = now;
    }
    const key = action + ip;
    const count = (counts.get(key) || 0) + 1;
    counts.set(key, count);
    return count <= (action === "CREATE" ? 10 : 60);
  }

  const server = Bun.serve({
    hostname: process.env.HOST || "127.0.0.1",
    port: Number(process.env.PORT ?? 3000),
    development: false,
    fetch(request, server) {
      const proxy = process.env.TRUST_PROXY === "1";
      const ip = (proxy && request.headers.get("x-real-ip")) || server.requestIP(request)?.address || "unknown";
      const secure = proxy && request.headers.get("x-forwarded-proto") === "https";
      return handle(request, start, namespace, action => allowed(ip, action), assets, secure);
    },
  });
  console.log(server.url.href);
}
