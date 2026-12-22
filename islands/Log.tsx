import { lastMessage } from "@/src/utils/log";
import { useState, useRef, useEffect } from "preact/hooks";
import type { ComponentChildren, JSX } from "preact";

type Submit = (
  event: JSX.TargetedEvent<HTMLFormElement, Event>,
) => Promise<void>;

export default function SecretForm({
  children,
  submit,
  action,
  loading,
}: {
  children: ComponentChildren;
  submit: Submit;
  action: string;
  loading: string;
}) {
  const [busy, setBusy] = useState(false);
  const msg = lastMessage.value;
  const error =
    msg?.type === "error" || msg?.type === "string" ? msg.text : null;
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
        autocomplete="off"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          lastMessage.value = undefined;
          try {
            await submit(e);
          } catch {
            lastMessage.value = {
              type: "error",
              text:
                action +
                " fehlgeschlagen. Prüfe deine Verbindung und versuche es erneut.",
            };
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy}>{children}</fieldset>
        {error && (
          <p ref={alert} tabIndex={-1} role="alert">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy}>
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
          spellcheck={false}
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
