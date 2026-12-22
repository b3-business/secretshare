import { safeParse } from "valibot";
import { secretId, secretResponse } from "@/src/api.ts";
import { decrypt, DerivationError } from "@/src/utils/crypt.ts";
import type { FormResult } from "./result";

export default async function onSubmit(
  formData: FormData,
  uuid: string,
  encryptionKey: string | null,
): Promise<FormResult> {
  if (!secretId.test(uuid)) {
    return { type: "error", terminal: true, text: "Der Link ist ungültig." };
  }
  const response = await fetch(`/api/secret/${uuid}`, {
    method: "POST",
    cache: "no-store",
  });

  if (response.status === 404) {
    return {
      type: "error",
      terminal: true,
      text: "Der Link ist ungültig, abgelaufen oder aufgebraucht. Bitte um einen neuen Link.",
    };
  }
  if (response.status === 429) {
    return {
      type: "error",
      text: "Zu viele Abrufe. Bitte warte eine Minute und versuche es erneut.",
    };
  }
  if (response.status !== 200) throw new Error();
  const result = safeParse(secretResponse, await response.json());
  if (!result.success) throw new Error();
  const data = result.output;
  const remaining =
    data.viewsLeft === 0
      ? "Keine weiteren Abrufe möglich."
      : `Verbleibende Abrufe: ${data.viewsLeft}`;
  let secret: string | false | undefined;
  try {
    secret = await decrypt(
      data.secret,
      new Uint8Array(Object.values(data.iv)),
      encryptionKey || String(formData.get("passphrase")),
      Boolean(encryptionKey),
    );
  } catch (error) {
    if (!(error instanceof DerivationError)) throw error;
    return {
      type: "error",
      terminal: data.viewsLeft === 0,
      text: `${error.message} Dieser Abruf wurde gezählt. ${remaining}`,
    };
  }
  if (!secret) {
    return {
      type: "error",
      terminal: data.viewsLeft === 0,
      field: encryptionKey ? undefined : "passphrase",
      text: `Entschlüsselung fehlgeschlagen. ${remaining} ${data.viewsLeft === 0 ? "Bitte um einen neuen Link." : encryptionKey ? "Prüfe den Link." : "Prüfe die Passphrase."}`,
    };
  }
  return { type: "secretFetch", secret, extraInfo: remaining };
}
