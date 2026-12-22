import { limits } from "../../server/limits.ts";
import type { Action } from "../../server/contracts.ts";

export function createLimiter() {
  const buckets = new Map<Action, { window: number; counts: Map<string, number> }>();
  return async (ip: string, action: Action) => {
    const { period, limit } = limits[action];
    const window = Math.floor(Date.now() / (period * 1000));
    let bucket = buckets.get(action);
    if (bucket?.window !== window) {
      bucket = { window, counts: new Map() };
      buckets.set(action, bucket);
    }
    const count = (bucket.counts.get(ip) ?? 0) + 1;
    bucket.counts.set(ip, count);
    return count <= limit;
  };
}
