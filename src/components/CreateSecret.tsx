import { usePageTranslation } from "../i18n";
import { useState } from "react";
import { MAX_DAYS, MAX_SECRET_KB, MAX_VIEWS } from "@/src/api";
import submit from "@/src/formHandler/create";
import SecretForm from "./SecretForm";

export default function CreateSecret() {
  const { t } = usePageTranslation();
  const [custom, setCustom] = useState(false);
  const [password, setPassword] = useState(false);
  return (
    <SecretForm
      title={t("share")}
      submit={submit}
      action={t("create")}
      loading={t("encrypting")}
    >
      {(field) => (
        <>
          <p>{t("intro")}</p>
          <label>
            Secret
            <textarea
              required
              {...field("secret", "size")}
              rows={5}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              placeholder={t("placeholder")}
            />
          </label>
          <small id="size">{t("size", { kb: MAX_SECRET_KB })}</small>
          <div className="pair">
            <label>
              {t("duration")}
              <select
                name="duration"
                aria-describedby="limits"
                onChange={(e) => setCustom(e.currentTarget.value === "custom")}
              >
                <option value="24">{t("day")}</option>
                <option value="1">{t("hour")}</option>
                <option value="168">{t("week")}</option>
                <option value="custom">{t("custom")}</option>
              </select>
            </label>
            <label>
              {t("maxViews")}
              <input
                {...field("viewCount", "limits")}
                type="number"
                min="1"
                max={MAX_VIEWS}
                defaultValue="1"
                required
              />
            </label>
          </div>
          {custom && (
            <div className="pair">
              <label>
                {t("hours")}
                <input {...field("h")} type="number" max={MAX_DAYS * 24} min="0" defaultValue="0" />
              </label>
              <label>
                {t("minutes")}
                <input {...field("m")} type="number" min="0" max="59" defaultValue="30" />
              </label>
            </div>
          )}
          <p id="limits">
            {t("limits")}
          </p>
          <label className="check">
            <input
              type="checkbox"
              name="usePassphrase"
              aria-describedby="key-info"
              checked={password}
              onChange={(e) => setPassword(e.currentTarget.checked)}
            />
            {t("password")}
          </label>
          {password && (
            <label>
              Passphrase
              <input
                type="password"
                {...field("passphrase", "key-info")}
                required
                autoComplete="new-password"
              />
            </label>
          )}
          <small id="key-info">
            {password
              ? t("separate")
              : t("key")}
          </small>
        </>
      )}
    </SecretForm>
  );
}
