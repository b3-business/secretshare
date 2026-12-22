import { useState, useRef, useEffect, type ReactNode } from "react";
import type { FieldName, FormResult } from "@/src/formHandler/result";
import NewSecretLink from "./NewSecretLink";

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
        <NewSecretLink />
        <h1>Secret nicht verfügbar</h1>
        <p ref={alert} tabIndex={-1} role="alert">{msg.text}</p>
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
  const toggleLabel = masked ? "Link anzeigen" : "Link verbergen";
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
      <NewSecretLink />
      <h1 ref={title} tabIndex={-1}>
        {link ? "Link erstellt" : "Secret entschlüsselt"}
      </h1>
      <p>{info}</p>
      <label htmlFor="result-value">{name}</label>
      <div className={link ? "link-field" : undefined}>
        <textarea
          id="result-value"
          rows={link ? 3 : 6}
          readOnly
          value={masked ? "****************" : value}
          aria-label={masked ? "Link verborgen" : undefined}
          spellCheck={false}
          onFocus={(e) => { if (!masked) e.currentTarget.select(); }}
          onCopy={masked ? (e) => e.preventDefault() : undefined}
        />
        {link && (
          <button
            type="button"
            aria-label={toggleLabel}
            title={toggleLabel}
            aria-controls="result-value"
            onClick={() => setRevealed((visible) => !visible)}
          >
            <svg
              aria-hidden="true"
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {masked ? (
                <>
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                  <circle cx="12" cy="12" r="3" />
                </>
              ) : (
                <path d="M3 3l18 18M9.5 5.3A10 10 0 0 1 12 5c6.5 0 10 7 10 7a19 19 0 0 1-3 4M6 6.8A18 18 0 0 0 2 12s3.5 7 10 7a10 10 0 0 0 5-1.3M10 10a3 3 0 0 0 4 4" />
              )}
            </svg>
          </button>
        )}
      </div>
      <button onClick={copy} className="flex items-center justify-center gap-2">
        <svg
          aria-hidden="true"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <rect x="8" y="8" width="13" height="13" rx="2" />
          <path d="M15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2" />
        </svg>
        {name} kopieren
      </button>
      <p role="status">
        <span key={status.sequence}>{status.text}</span>
        {copyBlocked && (masked
          ? " Blende den Link ein und kopiere ihn manuell."
          : " Markiere den Text und kopiere ihn manuell.")}
      </p>
      {link && (
        <div className="mt-4">
          <a
            role="link"
            href={masked ? undefined : value}
            target={masked ? undefined : "_blank"}
            rel={masked ? undefined : "noreferrer"}
            aria-disabled={masked || undefined}
            aria-describedby={masked ? "open-link-hint" : undefined}
            className={`mt-0 inline-flex items-center gap-1.5 ${masked ? "cursor-not-allowed text-slate-500 no-underline" : ""}`}
          >
            Link öffnen (neuer Tab)
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M14 4h6v6M20 4 10 14M10 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5" />
            </svg>
          </a>
          {masked && (
            <small id="open-link-hint" className="mt-1">
              Der Link ist verborgen. Blende ihn mit dem Auge ein, um ihn zu öffnen.
            </small>
          )}
        </div>
      )}
    </main>
  );
}
