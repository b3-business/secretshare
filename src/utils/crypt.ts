import { lastMessage } from "@/src/utils/log.ts";
export async function encrypt(key: string, secret: string) {
  const passphraseHash = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(key),
    ),
  );
  if (!key || key.length < 1) {
    lastMessage.value = {
      type: "string",
      text: "Bitte geben Sie eine Passphrase ein!",
    };
    return;
  }
  const iv = crypto.getRandomValues(new Uint8Array(12)); // AES-GCM requires a 12-byte IV

  const encryptedRaw = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: iv,
    },
    await crypto.subtle.importKey(
      "raw",
      passphraseHash,
      "AES-GCM",
      false,
      ["encrypt"],
    ),
    new TextEncoder().encode(secret),
  );
  const encryptedSecret = btoa(
    String.fromCharCode(...new Uint8Array(encryptedRaw)),
  );
  return { encryptedSecret, iv };
}

export async function decrypt(
  encryptedSecret: string,
  iv: Uint8Array<ArrayBuffer>,
  key: string,
) {
  if (!key || key.length < 1) {
    lastMessage.value = {
      type: "string",
      text: "Bitte geben Sie eine Passphrase ein!",
    };
    return;
  }

  // hash passphrase to create a 256 bit Uint8Array functioning as key
  const passphraseHash = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(key),
    ),
  );

  const decryptKey = await crypto.subtle.importKey(
    "raw",
    passphraseHash,
    "AES-GCM",
    false,
    ["decrypt"],
  ).catch(() => {
    return;
  });

  if (!decryptKey) {
    return;
  }

  // secret from base64 to Uint8Array
  const b64 = atob(encryptedSecret);
  const secret = new Uint8Array(b64.length);
  for (let i = 0; i < b64.length; i++) {
    secret[i] = b64.charCodeAt(i);
  }

  let isError = false;
  const decryptedRaw = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: iv,
    },
    decryptKey,
    secret,
  ).catch(() => {
    lastMessage.value = {
      type: "error",
      text: "Fehler beim Entschlüsseln des Secrets!",
    };
    isError = true;
  });

  if (!decryptedRaw || isError) {
    return false;
  }

  const decryptedSecret = new TextDecoder().decode(decryptedRaw);
  return decryptedSecret;
}
