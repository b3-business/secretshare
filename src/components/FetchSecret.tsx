import { usePageTranslation } from "../i18n";
import { useEffect, useState } from "react";
import submit from "@/src/formHandler/fetch";
import SecretForm from "./SecretForm";

export default function FetchSecret({ uuid }: { uuid: string }) {
  const { t } = usePageTranslation();
  const [hash, setHash] = useState<string>();
  useEffect(() => {
    const sync = () => setHash(window.location.hash);
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [uuid]);
  if (hash === undefined) return <title>{t("fetch") + " – SecretShare"}</title>;
  const encoded = new URLSearchParams(hash.slice(1)).get(
    "encryptionKey",
  );
  let key = "";
  try {
    if (hash && encoded === null) throw new Error();
    if (encoded !== null) {
      key = atob(encoded);
      // The legacy fragment wraps a 24-byte Base64 key in another Base64 layer.
      if (btoa(key) !== encoded || !/^[A-Za-z0-9+/]{32}$/.test(key)) {
        throw new Error();
      }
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
      key={uuid + hash}
      title={t("fetch")}
      action={t("fetch")}
      describedBy={key ? "views" : "views warning"}
      loading={t("loading")}
      submit={(data) => {
        if (window.location.hash !== hash) throw new Error();
        return submit(data, uuid, key).catch(() => ({
          type: "error" as const,
          text: (translate) => translate("retrievalFailed"),
        }));
      }}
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
