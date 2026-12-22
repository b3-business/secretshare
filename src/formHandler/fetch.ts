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
    method: "GET",
  });

  if (response.status === 404) {
    lastMessage.value = {
      type: "error",
      text: "Der Link ist ungültig, abgelaufen oder aufgebraucht. Bitte um einen neuen Link.",
    };
    return;
  }
  if (!response.ok) throw new Error();
  const data = await response.json();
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
