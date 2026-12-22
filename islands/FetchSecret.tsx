import submit from "@/src/formHandler/fetch";
import SecretForm from "./Log";

export default function FetchSecret({ uuid }: { uuid: string }) {
  const encoded = new URLSearchParams(location.hash.slice(1)).get(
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
        <h1>Link unvollständig</h1>
        <p>Bitte die Absenderin oder den Absender um den vollständigen Link.</p>
      </main>
    );
  }
  return (
    <SecretForm
      action="Secret abrufen"
      loading="Wird abgerufen …"
      submit={(e) => submit(e, uuid, key)}
    >
      <h1>Secret abrufen</h1>
      <p>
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
              name="passphrase"
              autocomplete="off"
            />
          </label>
          <small>Auch eine falsche Passphrase verbraucht einen Abruf.</small>
        </>
      )}
    </SecretForm>
  );
}
