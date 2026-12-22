import { safeParse } from "valibot";
import {
  MAX_DAYS,
  MAX_DURATION,
  MAX_SECRET_BYTES,
  MAX_SECRET_KB,
  MAX_VIEWS,
  linkResponse,
} from "@/src/api.ts";
import { DerivationError, encrypt } from "@/src/utils/crypt.ts";
import type { FormResult } from "./result";

export default async function onSubmit(
  formData: FormData,
): Promise<FormResult> {
  const secret = formData.get("secret") as string;

  if (!secret) {
    return {
      type: "error",
      field: "secret",
      text: "Gib ein Secret ein.",
    };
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
    return {
      type: "error",
      field: "h",
      text: `Wähle eine gültige Dauer zwischen einer Minute und ${MAX_DAYS} Tagen.`,
    };
  }
  if (new TextEncoder().encode(secret).length > MAX_SECRET_BYTES) {
    return {
      type: "error",
      field: "secret",
      text: `Das Secret ist zu groß. Kürze es auf weniger als ${MAX_SECRET_KB} KB.`,
    };
  }

  let generatedKey = false;
  let encryptionKey = formData.get("passphrase") as string | null;

  if (formData.get("usePassphrase") == "on") {
    if (!encryptionKey) {
      return {
        type: "error",
        field: "passphrase",
        text: "Gib eine Passphrase ein.",
      };
    }
  } else {
    // generate a random key
    encryptionKey = btoa(
      String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24))),
    );
    generatedKey = true;
  }

  let encryptedData;
  try {
    encryptedData = await encrypt(encryptionKey, secret, generatedKey ? "generated" : "passphrase");
  } catch (error) {
    if (error instanceof DerivationError) return { type: "error", text: error.message };
    throw error;
  }
  if (encryptedData == undefined) {
    return {
      type: "error",
      text: "Das Secret konnte nicht verschlüsselt werden.",
    };
  }
  const { encryptedSecret, iv } = encryptedData;

  const allowedViews = Number(formData.get("viewCount") || 1);

  if (!Number.isInteger(allowedViews) || allowedViews < 1 || allowedViews > MAX_VIEWS) {
    return {
      type: "error",
      field: "viewCount",
      text: `Wähle zwischen 1 und ${MAX_VIEWS.toLocaleString("de-DE")} Abrufen.`,
    };
  }

  const response = await fetch("/api/create", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ encryptedSecret, expireIn, allowedViews, iv }),
  });
  if (response.status === 429) {
    return {
      type: "error",
      text: "Zu viele Secrets auf einmal erstellt. Bitte warte eine Minute und versuche es erneut.",
    };
  }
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
  return {
    type: "secretCreate",
    secretLink,
    extraInfo: `Gültig für ${durationText} oder bis zum Abruflimit (${limit}). ${generatedKey ? "Der Link enthält den Schlüssel. Teile ihn vertraulich." : "Teile die Passphrase getrennt vom Link."}`,
  };
}
