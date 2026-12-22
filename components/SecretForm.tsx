import { useState, useRef, useEffect, type ReactNode } from "react";
import type { FieldName, FormResult } from "@/src/formHandler/result";

type Submit = (data: FormData) => Promise<FormResult>;

type Field = (name: FieldName, hint?: string) => {
  name: FieldName;
  "aria-invalid": boolean | undefined;
  "aria-describedby": string | undefined;
};

export default function SecretForm({
  children,
  title,
  describedBy,
  submit,
  action,
  loading,
}: {
  children: (field: Field) => ReactNode;
  title: string;
  describedBy?: string;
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
  const invalid = msg?.type === "error" ? msg.field : undefined;
  const form = useRef<HTMLFormElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const field: Field = (name, hint) => {
    const failed = invalid === name || (invalid === "h" && name === "m");
    return {
      name,
      "aria-invalid": failed || undefined,
      "aria-describedby": failed ? ["form-error", hint].filter(Boolean).join(" ") : hint,
    };
  };
  const alert = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!error) return;
    const target = invalid && form.current?.elements.namedItem(invalid);
    if (target instanceof HTMLElement) target.focus();
    else alert.current?.focus();
  }, [msg, error, invalid]);
  if (msg?.type === "error" && msg.terminal) {
    return (
      <main>
        <title>Secret nicht verfügbar – SecretShare</title>
        <h1>Secret nicht verfügbar</h1>
        <p ref={alert} tabIndex={-1} role="alert">{msg.text}</p>
        <a href="/create">Neues Secret erstellen</a>
      </main>
    );
  }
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
      <title>{title + " – SecretShare"}</title>
      <h1>{title}</h1>
      <form
        ref={form}
        onChange={() => { if (invalid) setMessage(undefined); }}
        method="post"
        autoComplete="off"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!hydrated || busy) return;
          button.current?.focus();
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
        <fieldset disabled={!hydrated || busy}>{children(field)}</fieldset>
        {error && (
          <p id="form-error" ref={alert} tabIndex={-1} role="alert">
            {error}
          </p>
        )}
        <span className="sr-only" role="status">{busy ? loading : ""}</span>
        <button
          ref={button}
          type="submit"
          disabled={!hydrated}
          aria-disabled={busy}
          aria-describedby={describedBy}
        >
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
  const [revealed, setRevealed] = useState(false);
  const [copyBlocked, setCopyBlocked] = useState(false);
  const autoCopied = useRef(false);
  const masked = link && !revealed;
  const [status, setStatus] = useState({ text: "", sequence: 0 });
  function announce(text: string) {
    setStatus((previous) => ({ text, sequence: previous.sequence + 1 }));
  }
  const name = link ? "Link" : "Secret";
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopyBlocked(false);
      announce(name + " kopiert.");
    } catch {
      setCopyBlocked(true);
      announce("Kopieren blockiert.");
    }
  }
  useEffect(() => {
    title.current?.focus();
    if (link && !autoCopied.current) {
      autoCopied.current = true;
      void copy();
    }
  }, []);
  return (
    <main>
      <title>{link ? "Link erstellt – SecretShare" : "Secret entschlüsselt – SecretShare"}</title>
      <h1 ref={title} tabIndex={-1}>
        {link ? "Link erstellt" : "Secret entschlüsselt"}
      </h1>
      <p>{info}</p>
      <label>
        {name}
        <textarea
          rows={link ? 3 : 6}
          readOnly
          value={masked ? "****************" : value}
          aria-label={masked ? "Link verborgen" : undefined}
          spellCheck={false}
          onFocus={(e) => { if (!masked) e.currentTarget.select(); }}
          onCopy={masked ? (e) => e.preventDefault() : undefined}
        />
      </label>
      {link && (
        <label className="check">
          <input
            type="checkbox"
            checked={revealed}
            onChange={(e) => setRevealed(e.currentTarget.checked)}
          />
          Link anzeigen
        </label>
      )}
      <button onClick={copy}>{name} kopieren</button>
      <p role="status">
        <span key={status.sequence}>{status.text}</span>
        {copyBlocked && (masked
          ? " Blende den Link ein und kopiere ihn manuell."
          : " Markiere den Text und kopiere ihn manuell.")}
      </p>
      {link && revealed && (
        <a href={value} target="_blank" rel="noreferrer">
          Link öffnen (neuer Tab)
        </a>
      )}
      <a href="/create">Neues Secret erstellen</a>
    </main>
  );
}
