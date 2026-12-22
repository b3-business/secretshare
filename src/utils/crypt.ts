const encoder = new TextEncoder();

async function importKey(passphrase: string, usage: "encrypt" | "decrypt") {
  // Existing links use the raw SHA-256 digest as the AES key.
  const hash = await crypto.subtle.digest("SHA-256", encoder.encode(passphrase));
  return crypto.subtle.importKey("raw", hash, "AES-GCM", false, [usage]);
}

export async function encrypt(passphrase: string, secret: string) {
  if (!passphrase) return;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await importKey(passphrase, "encrypt"),
    encoder.encode(secret),
  );
  const encryptedSecret = btoa(String.fromCharCode(...new Uint8Array(ciphertext)));
  return { encryptedSecret, iv };
}

export async function decrypt(
  encryptedSecret: string,
  iv: Uint8Array<ArrayBuffer>,
  passphrase: string,
) {
  if (!passphrase) return;
  const ciphertext = Uint8Array.from(atob(encryptedSecret), (byte) => byte.charCodeAt(0));
  try {
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      await importKey(passphrase, "decrypt"),
      ciphertext,
    );
    return new TextDecoder().decode(plaintext);
  } catch {
    return false;
  }
}
