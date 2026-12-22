import { argon2id } from "hash-wasm";

// RFC 9106, section 4, second recommended profile. Immutable for a2id-v1.
self.onmessage = async ({ data: { password, salt } }) => {
  try {
    const key = await argon2id({
      password: new TextEncoder().encode(password),
      salt,
      memorySize: 65536,
      iterations: 3,
      parallelism: 4,
      hashLength: 32,
      outputType: "binary",
    });
    self.postMessage(key);
  } catch {
    self.postMessage(null);
  }
};
