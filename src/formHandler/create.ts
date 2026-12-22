import { safeParse } from "valibot";
import { MAX_DURATION, MAX_VIEWS, linkResponse } from "@/src/api.ts";
import { encrypt } from "@/src/utils/crypt.ts";
import { lastMessage } from "@/src/utils/log.ts";
import { JSX } from "preact";

export default async function onSubmit(
  event: JSX.TargetedEvent<HTMLFormElement, Event>,
) {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const secret = formData.get("secret") as string;

  if (!secret || secret.length < 1) {
    lastMessage.value = {
      type: "string",
      text: "Gib ein Secret ein.",
    };
    return;
  }

  const duration = formData.get("duration");
  const minutes =
    duration === "custom"
      ? Number(formData.get("h")) * 60 + Number(formData.get("m"))
      : Number(duration) * 60;
  const expireIn = minutes * 60000;
  if (
    minutes < 1 ||
    !Number.isSafeInteger(expireIn) ||
    expireIn > MAX_DURATION
  ) {
    lastMessage.value = {
      type: "error",
      text: "Wähle eine gültige Dauer zwischen einer Minute und 365 Tagen.",
    };
    return;
  }
  if (new TextEncoder().encode(secret).length > (65000 / 4) * 3 - 16) {
    lastMessage.value = {
      type: "error",
      text: "Das Secret ist zu groß. Kürze es auf weniger als 48 KB.",
    };
    return;
  }

  let encryptedSecret = secret;
  let iv = undefined;
  let generatedKey = false;
  let encryptionKey = formData.get("passphrase") as string | null;

  if (formData.get("usePassphrase") == "on") {
    if (!encryptionKey) {
      lastMessage.value = {
        type: "string",
        text: "Gib eine Passphrase ein.",
      };
      return;
    }
  } else {
    // generate a random key
    encryptionKey = btoa(
      String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24))),
    );
    generatedKey = true;
  }

  const encryptedData = await encrypt(encryptionKey, secret);
  if (encryptedData == undefined) {
    lastMessage.value = {
      type: "error",
      text: "Das Secret konnte nicht verschlüsselt werden.",
    };
    return;
  }
  encryptedSecret = encryptedData.encryptedSecret;
  iv = encryptedData.iv;

  const allowedViews = Number(formData.get("viewCount") || 1);

  if (!Number.isInteger(allowedViews) || allowedViews < 1 || allowedViews > MAX_VIEWS) {
    lastMessage.value = {
      type: "error",
      text: "Wähle zwischen 1 und 10.000 Abrufen.",
    };
    return;
  }

  const response = await fetch("/api/create", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ encryptedSecret, expireIn, allowedViews, iv }),
  });
  if (response.status !== 201) throw new Error();
  const result = safeParse(linkResponse, await response.json());
  if (!result.success) throw new Error();
  const data = result.output;
  const secretLink = `${location.origin}/secret/${data.link}${
    generatedKey ? `#&encryptionKey=${btoa(encryptionKey)}` : ""
  }`;
  const durationText =
    minutes % 60 === 0
      ? minutes === 60
        ? "1 Stunde"
        : minutes / 60 + " Stunden"
      : minutes === 1
        ? "1 Minute"
        : minutes + " Minuten";
  const limit = allowedViews === 1 ? "1 Abruf" : allowedViews + " Abrufe";
  lastMessage.value = {
    type: "secretCreate",
    secretLink,
    extraInfo: `Gültig für ${durationText} oder bis zum Abruflimit (${limit}). ${generatedKey ? "Der Link enthält den Schlüssel. Teile ihn vertraulich." : "Teile die Passphrase getrennt vom Link."}`,
  };
}
