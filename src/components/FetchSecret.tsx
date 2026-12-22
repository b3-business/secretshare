import { usePageTranslation } from "../i18n";
import { useEffect, useState } from "react";
import submit from "@/src/formHandler/fetch";
import SecretForm from "./SecretForm";

export default function FetchSecret({ uuid }: { uuid: string }) {
  const { t } = usePageTranslation();
  const [hash, setHash] = useState<string>();
  useEffect(() => setHash(window.location.hash), [uuid]);
  if (hash === undefined) return <title>{t("fetch") + " – SecretShare"}</title>;
  const encoded = new URLSearchParams(hash.slice(1)).get(
    "encryptionKey",
  );
  let key = "";
  try {
    if (encoded !== null) {
      key = atob(encoded);
      if (!key) throw new Error();
    }
  } catch {
    return (
      <main>
        <title>{t("incomplete") + " – SecretShare"}</title>
        <h1>{t("incomplete")}</h1>
        <p>{t("ask")}</p>
      </main>
    );
  }
  return (
    <SecretForm
      title={t("fetch")}
      action={t("fetch")}
      describedBy={key ? "views" : "views warning"}
      loading={t("loading")}
      submit={(data) => submit(data, uuid, key)}
    >
      {(field) => (
        <>
          <p id="views">
            {t("views")}
          </p>
          {!key && (
            <>
              <label>
                Passphrase
                <input
                  required
                  type="password"
                  {...field("passphrase", "warning")}
                  autoComplete="off"
                />
              </label>
              <small id="warning">{t("warning")}</small>
            </>
          )}
        </>
      )}
    </SecretForm>
  );
}
