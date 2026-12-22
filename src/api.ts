import { parseEnvelope } from "./utils/envelope.ts";
import * as v from "valibot";

export const secretId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export const MAX_VIEWS = 10_000;
export const MAX_DAYS = 365;
export const MAX_DURATION = MAX_DAYS * 86_400_000;
// Reserve JSON overhead in the 64 KiB body and 16 bytes for the GCM tag.
export const MAX_SECRET_BYTES = (65_000 / 4) * 3 - 16;
export const MAX_SECRET_KB = Math.floor(MAX_SECRET_BYTES / 1000);

const integer = (min: number, max: number) =>
  v.pipe(v.number(), v.integer(), v.minValue(min), v.maxValue(max));

// JSON.stringify(Uint8Array) produces an object keyed by byte index.
const iv = v.strictObject(
  Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i, integer(0, 255)])),
);
const ciphertext = v.pipe(
  v.string(),
  v.minLength(24),
  v.maxLength(65_536),
  v.check((value) => {
    try {
      parseEnvelope(value);
      return true;
    } catch {
      return false;
    }
  }),
);

export const createInput = v.strictObject({
  encryptedSecret: ciphertext,
  iv,
  expireIn: v.union([v.literal(-1), integer(1, MAX_DURATION)]),
  allowedViews: integer(1, MAX_VIEWS),
});
export const linkResponse = v.strictObject({ link: v.pipe(v.string(), v.uuid()) });
export const secretResponse = v.strictObject({
  secret: ciphertext,
  iv,
  viewsLeft: integer(0, MAX_VIEWS - 1),
});
