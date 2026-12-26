import type { i18n } from 'i18next';

// A languageChanged event also updates local storage and the Always On config.
// Publish it only after the desktop preference has been committed.
export async function changeInterfaceLanguage(instance: i18n, language: string) {
  if (language !== 'zh-CN' && language !== 'en') return false;
  try {
    await window.pilotdeckDesktop?.setAppearance?.({ language });
    await instance.changeLanguage(language);
    return true;
  } catch {
    window.dispatchEvent(new CustomEvent('pilotdeck:toast', {
      detail: { kind: 'error', message: instance.t('settings:saveStatus.error') },
    }));
    return false;
  }
}
