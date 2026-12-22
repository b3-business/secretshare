import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { createInstance } from "i18next";
import de from "./locales/de.json";
import en from "./locales/en.json";

export function createI18n() {
  const instance = createInstance();
  void instance.init({
    resources: { de: { translation: de }, en: { translation: en } },
    lng: "de",
    fallbackLng: "de",
    initAsync: false,
    interpolation: { escapeValue: false },
  });
  return instance;
}

function preferredLanguage() {
  try {
    const saved = localStorage.getItem("language");
    if (saved === "de" || saved === "en") return saved;
  } catch { /* Storage is optional. */ }

  for (const locale of navigator.languages.length ? navigator.languages : [navigator.language]) {
    const language = locale.split("-")[0].toLowerCase();
    if (language === "de" || language === "en") return language;
  }
  return "de";
}

// Wait for the route's own Suspense boundary to hydrate before changing its text.
export function usePageTranslation() {
  const translation = useTranslation();
  const { i18n } = translation;
  useEffect(() => {
    const language = preferredLanguage();
    if (i18n.language !== language) void i18n.changeLanguage(language);
  }, [i18n]);
  return translation;
}
