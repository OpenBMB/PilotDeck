import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SettingsToggle } from "../../shared/view";
import { GeneralSelectControl } from "../../shared/view/GeneralSettingsPrimitives";
import { editorFontSizes, saveCodeEditorSetting, useCodeEditorSettings } from "../../../code-editor/hooks/useCodeEditorSettings";
import { showSettingsSuccess } from "../../shared/SettingsSuccessToast";
import { GENERAL_CODE_EDITOR_ICON } from "./icons";

export default function CodeEditorSection() {
  const { t } = useTranslation("settings");
  const preferences = useCodeEditorSettings();
  const [saveError, setSaveError] = useState(false);

  const reportSave = async (pending: Promise<boolean>, message?: string) => {
    const saved = await pending;
    setSaveError(!saved);
    if (saved) showSettingsSuccess(message);
  };

  return (
    <section className="general-section general-code-section">
      <article className="general-card">
        <header className="general-card-header">
          <span
            className="general-card-header-icon"
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: GENERAL_CODE_EDITOR_ICON }}
          />
          <h2>{t("appearanceSettings.codeEditor.title")}</h2>
        </header>

        {(["wordWrap", "showMinimap", "lineNumbers"] as const).map(key => {
          const label = t(`appearanceSettings.codeEditor.${key}.label`);
          return (
            <div key={key} className="general-setting-row general-toggle-row">
              <div className="general-setting-copy">
                <strong className="general-setting-title">{label}</strong>
                <p>{t(`appearanceSettings.codeEditor.${key}.description`)}</p>
              </div>
              <SettingsToggle
                checked={preferences[key]}
                ariaLabel={label}
                showSuccessToast={false}
                onChange={value => reportSave(saveCodeEditorSetting(key, value),
                  t(value ? "saveStatus.enabled" : "saveStatus.disabled", { label }))}
              />
            </div>
          );
        })}

        <div className="general-setting-row general-font-row">
          <div className="general-setting-copy">
            <strong className="general-setting-title">
              {t("appearanceSettings.codeEditor.fontSize.label")}
            </strong>
            <p>{t("appearanceSettings.codeEditor.fontSize.description")}</p>
          </div>
          <GeneralSelectControl
            compact
            ariaLabel={t("appearanceSettings.codeEditor.fontSize.label")}
            value={preferences.fontSize}
            onChange={value => reportSave(saveCodeEditorSetting("fontSize", value))}
            options={editorFontSizes.map(size => ({ value: size, label: `${size}px` }))}
          />
        </div>
        {saveError && <p role="alert">{t("saveStatus.error")}</p>}
      </article>
    </section>
  );
}
