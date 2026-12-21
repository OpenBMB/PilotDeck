import './components/desktop/desktop.css';
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom';
import { I18nextProvider, useTranslation } from 'react-i18next';
import { useEffect, useRef } from 'react';
import { ThemeProvider, useTheme } from './contexts/ThemeContext';
import { AuthProvider, ProtectedRoute } from './components/auth';
import { TaskMasterProvider } from './contexts/TaskMasterContext';
import { TasksSettingsProvider } from './contexts/TasksSettingsContext';
import { WebSocketProvider } from './contexts/WebSocketContext';
import { PluginsProvider } from './contexts/PluginsContext';
import { ToastProvider, useToast } from './contexts/ToastContext';
import AppShell from './components/app-shell/AppShell';
import ZoomIndicator from './components/desktop/ZoomIndicator';
import { ConfirmProvider } from './components/ui/ConfirmDialog';
import i18n from './i18n/config.js';

function DesktopAppearanceSync() {
  const { i18n, t } = useTranslation('settings');
  const { themeMode, setThemeMode } = useTheme();
  const { addToast } = useToast();
  const language = i18n.resolvedLanguage?.startsWith('zh') ? 'zh-CN' : 'en';
  const saved = useRef({ language, themeMode });
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    // The caption observes the same resolved language as the application menu.
    document.documentElement.lang = language;
    const save = window.pilotdeckDesktop?.setAppearance;
    if (!save) return;
    let current = true;
    queue.current = queue.current.then(async () => {
      // Do not rewrite the user's appearance file on startup or after rollback.
      if (!current || (saved.current.language === language && saved.current.themeMode === themeMode)) return;
      try {
        await save({ language, themeMode });
        saved.current = { language, themeMode };
      } catch {
        if (!current) return;
        setThemeMode(saved.current.themeMode);
        if (language !== saved.current.language) void i18n.changeLanguage(saved.current.language);
        addToast('error', t('lightAppearance.saveFailed'));
      }
    });
    return () => { current = false; };
  }, [language, themeMode, i18n, setThemeMode, addToast, t]);
  return null;
}

export default function App() {
  // Single wildcard so URL changes don't remount the shell. Params are
  // resolved inside AppShell via useMatch so navigation between
  // /, /p/:name, /p/:name/c/:id, /session/:id, /cron, and /skills preserves all state.
  return (
    <I18nextProvider i18n={i18n}>
      <ThemeProvider>
        <ZoomIndicator />
        <ToastProvider>
          <DesktopAppearanceSync />
          <ConfirmProvider>
            <AuthProvider>
              <WebSocketProvider>
                <PluginsProvider>
                  <TasksSettingsProvider>
                    <TaskMasterProvider>
                      <Router basename={window.__ROUTER_BASENAME__ || ''}>
                        <ProtectedRoute>
                          <Routes>
                            <Route path="*" element={<AppShell />} />
                          </Routes>
                        </ProtectedRoute>
                      </Router>
                    </TaskMasterProvider>
                  </TasksSettingsProvider>
                </PluginsProvider>
              </WebSocketProvider>
            </AuthProvider>
          </ConfirmProvider>
        </ToastProvider>
      </ThemeProvider>
    </I18nextProvider>
  );
}
