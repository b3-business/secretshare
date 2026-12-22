import { useState } from "react";
import { MAX_DAYS, MAX_SECRET_KB, MAX_VIEWS } from "@/src/api";
import submit from "@/src/formHandler/create";
import SecretForm from "./SecretForm";

export default function CreateSecret() {
  const [custom, setCustom] = useState(false);
  const [password, setPassword] = useState(false);
  return (
    <SecretForm
      title="Secret teilen"
      submit={submit}
      action="Link erstellen"
      loading="Wird verschlüsselt …"
    >
      {(field) => (
        <>
          <p>Dein Browser verschlüsselt den Inhalt vor dem Senden.</p>
          <label>
            Secret
            <textarea
              required
              {...field("secret", "size")}
              rows={5}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              placeholder="Passwort, Token oder Nachricht"
            />
          </label>
          <small id="size">{`Bis zu etwa ${MAX_SECRET_KB} KB`}</small>
          <div className="pair">
            <label>
              Gültig für
              <select
                name="duration"
                aria-describedby="limits"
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
                {...field("viewCount", "limits")}
                type="number"
                min="1"
                max={MAX_VIEWS}
                defaultValue="1"
                required
              />
            </label>
          </div>
          {custom && (
            <div className="pair">
              <label>
                Stunden
                <input {...field("h")} type="number" max={MAX_DAYS * 24} min="0" defaultValue="0" />
              </label>
              <label>
                Minuten
                <input {...field("m")} type="number" min="0" max="59" defaultValue="30" />
              </label>
            </div>
          )}
          <p id="limits">
            Das Secret wird gelöscht, sobald die Zeit abläuft oder das Abruflimit
            erreicht ist.
          </p>
          <label className="check">
            <input
              type="checkbox"
              name="usePassphrase"
              aria-describedby="key-info"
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
                {...field("passphrase", "key-info")}
                required
                autoComplete="new-password"
              />
            </label>
          )}
          <small id="key-info">
            {password
              ? "Teile die Passphrase getrennt vom Link."
              : "Der Link enthält den Schlüssel. Wer ihn hat, kann das Secret lesen."}
          </small>
        </>
      )}
    </SecretForm>
  );
}
