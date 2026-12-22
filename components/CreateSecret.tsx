import { useState } from "react";
import submit from "@/src/formHandler/create";
import SecretForm from "./SecretForm";

export default function CreateSecret() {
  const [custom, setCustom] = useState(false);
  const [password, setPassword] = useState(false);
  return (
    <SecretForm
      submit={submit}
      action="Link erstellen"
      loading="Wird verschlüsselt …"
    >
      <h1>Secret teilen</h1>
      <p>Dein Browser verschlüsselt den Inhalt vor dem Senden.</p>
      <label>
        Secret
        <textarea
          required
          name="secret"
          rows={5}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          placeholder="Passwort, Token oder Nachricht"
        />
      </label>
      <small>Bis zu etwa 48 KB</small>
      <div className="pair">
        <label>
          Gültig für
          <select
            name="duration"
            onChange={(e) => setCustom(e.currentTarget.value === "custom")}
          >
            <option value="24">24 Stunden</option>
            <option value="1">1 Stunde</option>
            <option value="168">7 Tage</option>
            <option value="custom">Eigene Dauer</option>
          </select>
        </label>
        <label>
          Maximale Abrufe
          <input
            name="viewCount"
            type="number"
            min="1"
            max="10000"
            defaultValue="1"
            required
          />
        </label>
      </div>
      {custom && (
        <div className="pair">
          <label>
            Stunden
            <input name="h" type="number" max="8760" min="0" defaultValue="0" />
          </label>
          <label>
            Minuten
            <input name="m" type="number" min="0" max="59" defaultValue="30" />
          </label>
        </div>
      )}
      <p>
        Das Secret wird gelöscht, sobald die Zeit abläuft oder das Abruflimit
        erreicht ist.
      </p>
      <label className="check">
        <input
          type="checkbox"
          name="usePassphrase"
          checked={password}
          onChange={(e) => setPassword(e.currentTarget.checked)}
        />
        Eigene Passphrase verwenden
      </label>
      {password && (
        <label>
          Passphrase
          <input
            type="password"
            name="passphrase"
            required
            autoComplete="new-password"
          />
        </label>
      )}
      <small>
        {password
          ? "Teile die Passphrase getrennt vom Link."
          : "Der Link enthält den Schlüssel. Wer ihn hat, kann das Secret lesen."}
      </small>
    </SecretForm>
  );
}
