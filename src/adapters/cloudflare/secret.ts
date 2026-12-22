import { DurableObject } from "cloudflare:workers";
import type { SecretRecord } from "../../server/contracts.ts";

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
