import { useTranslation } from "react-i18next";
export default function NewSecretLink() {
  const { t } = useTranslation();
  return (
    <a
      href="/create"
      className="mt-0 mb-4 inline-flex items-center gap-1.5 font-semibold no-underline hover:underline focus-visible:underline"
    >
      <svg
        aria-hidden="true"
        className="shrink-0"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M20 12H4m7-7-7 7 7 7" />
      </svg>
      {t("new")}
    </a>
  );
}
