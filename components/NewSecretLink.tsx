export default function NewSecretLink() {
  return (
    <a href="/create" className="mt-0 mb-4 inline-flex items-center gap-2 font-semibold">
      <svg
        aria-hidden="true"
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M20 12H4m7-7-7 7 7 7" />
      </svg>
      Neues Secret erstellen
    </a>
  );
}
