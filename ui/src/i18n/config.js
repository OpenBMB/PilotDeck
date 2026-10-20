import { logUiCatch } from "../lib/catchLog";
/**
 * i18n Configuration
 *
 * Configures i18next for internationalization support.
 * Features:
 * - Language detection from localStorage
 * - Fallback to English for missing translations
 * - Development mode warnings for missing keys
 *
 * Supported locales: en, zh-CN. Other locales were retired during the
 * V1 cleanup; add new locale bundles in `./locales/<lang>/` and register
 * them in `resources` + `./languages.js` to bring them back.
 */

import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
// eslint-disable-next-line import-x/order
import LanguageDetector from 'i18next-browser-languagedetector';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { authenticatedFetch } from '../utils/api';

import enCommon from './locales/en/common.json';
import enSettings from './locales/en/settings.json';
import enAuth from './locales/en/auth.json';
import enSidebar from './locales/en/sidebar.json';
import enChat from './locales/en/chat.json';
import enCodeEditor from './locales/en/codeEditor.json';
import enAlwaysOn from './locales/en/alwaysOn.json';
import enRouting from './locales/en/routing.json';
import enOnboarding from './locales/en/onboarding.json';
import enStaffDeck from './locales/en/staffdeck.json';
// eslint-disable-next-line import-x/order
import enTasks from './locales/en/tasks.json';

import zhCommon from './locales/zh-CN/common.json';
import zhSettings from './locales/zh-CN/settings.json';
import zhAuth from './locales/zh-CN/auth.json';
import zhSidebar from './locales/zh-CN/sidebar.json';
import zhChat from './locales/zh-CN/chat.json';
import zhAlwaysOn from './locales/zh-CN/alwaysOn.json';
import zhRouting from './locales/zh-CN/routing.json';
import zhOnboarding from './locales/zh-CN/onboarding.json';
// eslint-disable-next-line import-x/order
import zhCodeEditor from './locales/zh-CN/codeEditor.json';
import zhStaffDeck from './locales/zh-CN/staffdeck.json';

import { languages } from './languages.js';

const getSavedLanguage = () => {
  try {
    const desktopLanguage = window.pilotdeckDesktop?.getAppearance?.()?.language;
    if (desktopLanguage && languages.some(lang => lang.value === desktopLanguage)) return desktopLanguage;
    const saved = localStorage.getItem('userLanguage');
    if (saved && languages.some(lang => lang.value === saved)) {
      return saved;
    }
    return 'en';
  } catch (__pilotdeckCaught) {
      logUiCatch("ui.ui/src/i18n/config.js:58", __pilotdeckCaught);
    return 'en';
  }
};

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: {
        common: enCommon,
        settings: enSettings,
        auth: enAuth,
        sidebar: enSidebar,
        chat: enChat,
        codeEditor: enCodeEditor,
        tasks: enTasks,
        alwaysOn: enAlwaysOn,
        routing: enRouting,
        onboarding: enOnboarding,
        staffdeck: enStaffDeck,
      },
      'zh-CN': {
        common: zhCommon,
        settings: zhSettings,
        auth: zhAuth,
        sidebar: zhSidebar,
        chat: zhChat,
        codeEditor: zhCodeEditor,
        alwaysOn: zhAlwaysOn,
        routing: zhRouting,
        onboarding: zhOnboarding,
        staffdeck: zhStaffDeck,
      },
    },

    lng: getSavedLanguage(),
    fallbackLng: 'en',
    debug: import.meta.env.DEV,

    ns: ['common', 'settings', 'auth', 'sidebar', 'chat', 'codeEditor', 'tasks', 'alwaysOn', 'routing', 'onboarding', 'staffdeck'],
    defaultNS: 'common',
    keySeparator: '.',
    nsSeparator: ':',
    saveMissing: false,

    interpolation: {
      escapeValue: false,
    },

    react: {
      useSuspense: true,
      bindI18n: 'languageChanged',
      bindI18nStore: false,
    },

    detection: {
      order: ['localStorage'],
      lookupLocalStorage: 'userLanguage',
      caches: ['localStorage'],
    },
  });

i18n.on('languageChanged', (lng) => {
  try {
    localStorage.setItem('userLanguage', lng);
  } catch (error) {
    console.error('Failed to save language preference:', error);
  }
  syncAlwaysOnLanguage(lng);
});

function syncAlwaysOnLanguage(lng) {
  const alwaysOnLang = lng === 'zh-CN' ? 'zh-CN' : 'en';
  authenticatedFetch('/api/config')
    .then((r) => r.json())
    .then((data) => {
      const raw = typeof data?.raw === 'string' ? data.raw : '';
      if (!raw) return;
      let parsed;
      try { parsed = parseYaml(raw); } catch (__pilotdeckCaught) {
      logUiCatch("ui.ui/src/i18n/config.js:139", __pilotdeckCaught); return; }
      if (!parsed || typeof parsed !== 'object') return;
      if (!parsed.alwaysOn || typeof parsed.alwaysOn !== 'object') return;
      if (parsed.alwaysOn.language === alwaysOnLang) return;
      parsed.alwaysOn.language = alwaysOnLang;
      const updated = stringifyYaml(parsed, { lineWidth: 0 });
      return authenticatedFetch('/api/config', {
        method: 'PUT',
        body: JSON.stringify({ raw: updated }),
      });
    })
    .catch((__pilotdeckCaught) => { logUiCatch("ui/src/i18n/config.js:135", __pilotdeckCaught); });
}

export default i18n;
