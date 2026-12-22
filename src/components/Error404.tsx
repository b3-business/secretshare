import { usePageTranslation } from "../i18n";
import NewSecretLink from "./NewSecretLink";

export default function Error404() {
  const { t } = usePageTranslation();
  return (
    <main>
      <title>{t("missing") + " – SecretShare"}</title>
      <NewSecretLink />
      <h1>{t("missing")}</h1>
      <p>{t("check")}</p>
    </main>
  );
}
