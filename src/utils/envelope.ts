export const ARGON_PREFIX = "a2id-v1.";

function decode(value: string) {
  const bytes = atob(value);
  if (btoa(bytes) !== value) throw new Error();
  return Uint8Array.from(bytes, (byte) => byte.charCodeAt(0));
}

export function parseEnvelope(value: string) {
  let salt;
  if (value.startsWith(ARGON_PREFIX)) {
    const parts = value.slice(ARGON_PREFIX.length).split(".");
    if (parts.length !== 2) throw new Error();
    salt = decode(parts[0]);
    if (salt.length !== 16) throw new Error();
    value = parts[1];
  }
  const ciphertext = decode(value);
  if (ciphertext.length <= 16) throw new Error();
  return { salt, ciphertext };
}
