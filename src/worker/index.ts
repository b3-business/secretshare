import { handle, type SecretRecord, type Store, type Action } from "./handle.ts";
import { DurableObject } from "cloudflare:workers";
import start from "@tanstack/react-start/server-entry";

export class Secret extends DurableObject {
  async create(record: SecretRecord) {
    await this.ctx.storage.transaction(async (tx) => {
      await tx.put("record", record);
      await tx.setAlarm(record.expiresAt);
    });
  }

  async consume() {
    // No yield between checking and consuming a view.
    const kv = this.ctx.storage.kv;
    const record = kv.get<SecretRecord>("record");
    if (!record) return null;
    if (Date.now() >= record.expiresAt) {
      kv.delete("record");
      return null;
    }
    const { secret, iv } = record;
    const viewsLeft = --record.viewsLeft;
    if (viewsLeft === 0) await this.ctx.storage.deleteAll();
    else kv.put("record", record);
    return { secret, iv, viewsLeft };
  }

  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}

type Env = Record<`${Action}_LIMIT`, RateLimit>;

export default {
  fetch(request: Request, env: Env, ctx: { exports: { Secret: Store } }) {
    return handle(request, start, ctx.exports.Secret, (action) =>
      env[`${action}_LIMIT`].limit({ key: request.headers.get("CF-Connecting-IP") || "unknown" })
        .then(result => result.success));
  },
};
