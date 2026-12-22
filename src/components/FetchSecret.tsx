import { useEffect, useState } from "react";
import submit from "@/src/formHandler/fetch";
import SecretForm from "./SecretForm";

export default function FetchSecret({ uuid }: { uuid: string }) {
  const [hash, setHash] = useState<string>();
  useEffect(() => setHash(window.location.hash), [uuid]);
  if (hash === undefined) return <title>Secret abrufen – SecretShare</title>;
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
        <title>Link unvollständig – SecretShare</title>
        <h1>Link unvollständig</h1>
        <p>Bitte die Absenderin oder den Absender um den vollständigen Link.</p>
      </main>
    );
  }
  return (
    <SecretForm
      title="Secret abrufen"
      action="Secret abrufen"
      describedBy={key ? "views" : "views warning"}
      loading="Wird abgerufen …"
      submit={(data) => submit(data, uuid, key)}
    >
      {(field) => (
        <>
          <p id="views">
            Erst wenn du auf „Secret abrufen“ drückst, zählt ein Abruf. Beim letzten
            Abruf wird das Secret auf dem Server gelöscht.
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
              <small id="warning">Auch eine falsche Passphrase verbraucht einen Abruf.</small>
            </>
          )}
        </>
      )}
    </SecretForm>
  );
}
