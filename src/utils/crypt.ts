import { ARGON_PREFIX, parseEnvelope } from "./envelope.ts";

const encoder = new TextEncoder();

export class DerivationError extends Error {}

async function derive(password: string, salt: Uint8Array) {
  let worker: Worker | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<ArrayBuffer>((resolve, reject) => {
      worker = new Worker(new URL("./argon2.worker.ts", import.meta.url), { type: "module" });
      timer = setTimeout(() => reject(), 30000);
      worker.onerror = (event) => {
        event.preventDefault();
        reject();
      };
      worker.onmessageerror = () => reject();
      worker.onmessage = ({ data }) => {
        if (data instanceof Uint8Array && data.length === 32) resolve(data.slice().buffer);
        else reject();
      };
      worker.postMessage({ password, salt });
    });
  } catch {
    throw new DerivationError("Argon2id konnte nicht geladen oder ausgeführt werden. Prüfe die Verbindung und ob dein Browser WebAssembly erlaubt.");
  } finally {
    clearTimeout(timer);
    worker?.terminate();
  }
}

async function importKey(passphrase: string, usage: "encrypt" | "decrypt", salt?: Uint8Array) {
  // Generated keys and all existing links use the raw SHA-256 digest.
  const hash = salt
    ? await derive(passphrase, salt)
    : await crypto.subtle.digest("SHA-256", encoder.encode(passphrase));
  return crypto.subtle.importKey("raw", hash, "AES-GCM", false, [usage]);
}

export async function encrypt(passphrase: string, secret: string, mode: "generated" | "passphrase") {
  if (!passphrase) return;
  const salt = mode === "passphrase" ? crypto.getRandomValues(new Uint8Array(16)) : undefined;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await importKey(passphrase, "encrypt", salt),
    encoder.encode(secret),
  );
  const prefix = salt ? ARGON_PREFIX + btoa(String.fromCharCode(...salt)) + "." : "";
  const encryptedSecret = prefix + btoa(String.fromCharCode(...new Uint8Array(ciphertext)));
  return { encryptedSecret, iv };
}

export async function decrypt(
  encryptedSecret: string,
  iv: Uint8Array<ArrayBuffer>,
  passphrase: string,
  generated = false,
): Promise<string | false | undefined> {
  if (!passphrase) return;
  try {
    const { salt, ciphertext } = parseEnvelope(encryptedSecret);
    if (generated && salt) return false;
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      await importKey(passphrase, "decrypt", salt),
      ciphertext,
    );
    return new TextDecoder().decode(plaintext);
  } catch (error) {
    if (error instanceof DerivationError) throw error;
    return false;
  }
}
