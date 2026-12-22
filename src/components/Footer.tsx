import { useTranslation } from "react-i18next";
declare const __BUILD_TIME__: { iso: string; label: string; english: string };

export default function Footer() {
  const { t, i18n } = useTranslation();
  return (
    <footer className="mx-auto mt-4 flex max-w-[640px] flex-wrap items-center justify-between gap-x-4 text-sm text-[#465f70]">
      <a
        className="inline-flex min-h-11 items-center gap-2 font-semibold"
        href="https://github.com/b3-business/secretshare"
        rel="noreferrer"
      >
        <img src="/github.svg" alt="" width="20" height="20" />
        {t("source")}
      </a>
      <span>
        {t("build")}{" "}
        <time dateTime={__BUILD_TIME__.iso} className="inline-block">
          {i18n.language === "en" ? __BUILD_TIME__.english : __BUILD_TIME__.label}
        </time>
      </span>
    </footer>
  );
}
