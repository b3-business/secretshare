import { safeParse } from "valibot";
import { secretResponse } from "@/src/api.ts";
import { decrypt } from "@/src/utils/crypt.ts";
import { lastMessage } from "@/src/utils/log.ts";
import { JSX } from "preact";

export default async function onSubmit(
  event: JSX.TargetedEvent<HTMLFormElement, Event>,
  uuid: string,
  encryptionKey: string | null,
) {
  event.preventDefault();

  const formData = new FormData(event.currentTarget);

  const response = await fetch(`/api/secret/${uuid}`, {
    method: "POST",
    cache: "no-store",
  });

  if (response.status === 404) {
    lastMessage.value = {
      type: "error",
      text: "Der Link ist ungültig, abgelaufen oder aufgebraucht. Bitte um einen neuen Link.",
    };
    return;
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
    lastMessage.value = {
      type: "error",
      text: `Entschlüsselung fehlgeschlagen. Prüfe ${encryptionKey ? "den Link" : "die Passphrase"}. ${remaining}`,
    };
    return;
  }
  lastMessage.value = { type: "secretFetch", secret, extraInfo: remaining };
}
