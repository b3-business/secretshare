import { useTranslation } from "react-i18next";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
export default function Header() {
  const { t, i18n } = useTranslation();
  return (
    <header className="flex flex-wrap items-center justify-between gap-2">
      <a href="/create">
        <svg
          aria-hidden="true"
          width="44"
          height="44"
          viewBox="0 0 44 44"
          fill="none"
          strokeWidth="5.5"
          strokeLinecap="round"
        >
          <path
            className="stroke-primary"
            d="m22 13 5-5a7 7 0 0 1 10 10l-7 7q-4 4-9 1"
          />
          <path stroke="#15334a" d="m22 31-5 5A7 7 0 0 1 7 26l7-7q4-4 9-1" />
        </svg>
        SecretShare
      </a>
      <Select value={i18n.language} onValueChange={(language) => {
          void i18n.changeLanguage(language);
          try { localStorage.setItem("language", language); } catch { /* Storage is optional. */ }
        }}>
        <SelectTrigger aria-label={t("language")}>
          <SelectValue>{i18n.language === "en" ? "English" : "Deutsch"}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem lang="de" value="de">Deutsch</SelectItem>
          <SelectItem lang="en" value="en">English</SelectItem>
        </SelectContent>
      </Select>
    </header>
  );
}
