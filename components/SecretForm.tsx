import { useState, useRef, useEffect, type ReactNode } from "react";
import type { FormResult } from "@/src/formHandler/result";

type Submit = (data: FormData) => Promise<FormResult>;

export default function SecretForm({
  children,
  submit,
  action,
  loading,
}: {
  children: ReactNode;
  submit: Submit;
  action: string;
  loading: string;
}) {
  // Never enable native submission of plaintext before React takes over.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const [busy, setBusy] = useState(false);
  const [msg, setMessage] = useState<FormResult>();
  const error = msg?.type === "error" ? msg.text : null;
  const alert = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) alert.current?.focus();
  }, [msg]);
  if (msg?.type === "secretCreate" || msg?.type === "secretFetch") {
    const created = msg.type === "secretCreate";
    return (
      <Result
        link={created}
        value={created ? msg.secretLink : msg.secret}
        info={msg.extraInfo}
      />
    );
  }
  return (
    <main>
      <form
        method="post"
        autoComplete="off"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          setMessage(undefined);
          try {
            setMessage(await submit(new FormData(e.currentTarget)));
          } catch {
            setMessage({
              type: "error",
              text:
                action +
                " fehlgeschlagen. Prüfe deine Verbindung und versuche es erneut.",
            });
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={!hydrated || busy}>{children}</fieldset>
        {error && (
          <p ref={alert} tabIndex={-1} role="alert">
            {error}
          </p>
        )}
        <button type="submit" disabled={!hydrated || busy}>
          {busy ? loading : action}
        </button>
      </form>
    </main>
  );
}

function Result({
  link,
  value,
  info,
}: {
  link: boolean;
  value: string;
  info?: string;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  const [status, setStatus] = useState("");
  const name = link ? "Link" : "Secret";
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus(name + " kopiert.");
    } catch {
      setStatus(
        "Kopieren blockiert. Markiere den Text und kopiere ihn manuell.",
      );
    }
  }
  useEffect(() => {
    title.current?.focus();
    if (link) void copy();
  }, []);
  return (
    <main>
      <h1 ref={title} tabIndex={-1}>
        {link ? "Link erstellt" : "Secret entschlüsselt"}
      </h1>
      <p>{info}</p>
      <label>
        {name}
        <textarea
          rows={link ? 3 : 6}
          readOnly
          value={value}
          spellCheck={false}
          onFocus={(e) => e.currentTarget.select()}
        />
      </label>
      <button onClick={copy}>{name} kopieren</button>
      <p role="status">{status}</p>
      {link && (
        <a href={value} target="_blank" rel="noreferrer">
          Link öffnen (neuer Tab)
        </a>
      )}
      <a href="/create">Neues Secret erstellen</a>
    </main>
  );
}
