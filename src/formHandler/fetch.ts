import type { TFunction } from "i18next";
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
    return { type: "error", terminal: true, text: (t) => t("invalid") };
  }
  const response = await fetch(`/api/secret/${uuid}`, {
    method: "POST",
    cache: "no-store",
  });

  if (response.status === 404) {
    return {
      type: "error",
      terminal: true,
      text: (t) => t("expired"),
    };
  }
  if (response.status === 429) {
    return {
      type: "error",
      text: (t) => t("fetchLimit"),
    };
  }
  if (response.status !== 200) throw new Error();
  const result = safeParse(secretResponse, await response.json());
  if (!result.success) throw new Error();
  const data = result.output;
  const remaining = (t: TFunction) => t("remaining", { count: data.viewsLeft });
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
      text: (t) => [t("argon"), t("counted"), remaining(t)].join(" "),
    };
  }
  if (!secret) {
    return {
      type: "error",
      terminal: data.viewsLeft === 0,
      field: encryptionKey ? undefined : "passphrase",
      text: (t) => [
        t("failed"),
        remaining(t),
        t(data.viewsLeft === 0 ? "retry" : encryptionKey ? "checkLink" : "checkPassword"),
      ].join(" "),
    };
  }
  return { type: "secretFetch", secret, extraInfo: remaining };
}
