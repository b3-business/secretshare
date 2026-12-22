import { safeParse } from "valibot";
import { secretId, secretResponse } from "@/src/api.ts";
import { decrypt } from "@/src/utils/crypt.ts";
import type { FormResult } from "./result";

export default async function onSubmit(
  formData: FormData,
  uuid: string,
  encryptionKey: string | null,
): Promise<FormResult> {
  if (!secretId.test(uuid)) {
    return { type: "error", text: "Der Link ist ungültig." };
  }
  const response = await fetch(`/api/secret/${uuid}`, {
    method: "POST",
    cache: "no-store",
  });

  if (response.status === 404) {
    return {
      type: "error",
      text: "Der Link ist ungültig, abgelaufen oder aufgebraucht. Bitte um einen neuen Link.",
    };
  }
  if (response.status !== 200) throw new Error();
  const result = safeParse(secretResponse, await response.json());
  if (!result.success) throw new Error();
  const data = result.output;
  const secret = await decrypt(
    data.secret,
    new Uint8Array(Object.values(data.iv)),
    encryptionKey || String(formData.get("passphrase")),
  );
  const remaining =
    data.viewsLeft === 0
      ? "Keine weiteren Abrufe möglich."
      : `Verbleibende Abrufe: ${data.viewsLeft}`;
  if (!secret) {
    return {
      type: "error",
      text: `Entschlüsselung fehlgeschlagen. Prüfe ${encryptionKey ? "den Link" : "die Passphrase"}. ${remaining}`,
    };
  }
  return { type: "secretFetch", secret, extraInfo: remaining };
}
