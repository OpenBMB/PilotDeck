import { logUiCatch } from "../lib/catchLog";
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { authenticatedFetch } from '../utils/api';
import { useWebSocket } from '../contexts/WebSocketContext';
import {
  notifySettingsSaveSuccess,
  takeSettingsSaveSuccess,
} from '../components/settings/shared/SettingsSuccessToast';

type ConfigValidation = {
  valid: boolean;
  errors: string[];
  warnings: string[];
};

type SubsystemResult = {
  reloaded?: boolean;
  skipped?: boolean;
  reason?: string;
  error?: string;
  note?: string;
  configPath?: string;
};

export type ConfigReload = {
  processEnv?: SubsystemResult;
  memory?: SubsystemResult;
  router?: SubsystemResult;
  gateway?: SubsystemResult;
  proxy?: SubsystemResult;
} & Record<string, unknown>;

export type ConfigResponse = {
  exists: boolean;
  path: string;
  raw: string;
  revision?: string;
  configDisabled?: boolean;
  parseError?: string | null;
  validation: ConfigValidation;
  reload?: ConfigReload;
};

export type ConfigProviderRename = {
  from: string;
  to: string;
};

export type ConfigSaveOptions = {
  providerRenames?: ConfigProviderRename[];
  modelTestBindings?: Array<{ testId: string }>;
};

export type ConfigSaveResult =
  | { ok: true }
  | { ok: false; error: string };

type ReloadSource = 'ui-save' | 'ui-reload' | 'gateway-save' | 'watcher' | 'refresh';

type ReloadInfo = {
  source: ReloadSource;
  at: number;
};

function configSaveError(data: unknown): string {
  const payload = data && typeof data === 'object'
    ? data as { error?: unknown; validation?: { errors?: unknown } }
    : {};
  const validationErrors = Array.isArray(payload.validation?.errors)
    ? payload.validation.errors.filter((item: unknown) => typeof item === 'string' && item.trim())
    : [];
  if (validationErrors.length > 0) return validationErrors.join(', ');
  if (typeof payload.error === 'string' && payload.error.trim()) return payload.error;
  return 'Failed to save config';
}

function usePilotDeckConfigState() {
  const [path, setPath] = useState('');
  const [raw, setRaw] = useState('');
  const [revision, setRevision] = useState('');
  const [exists, setExists] = useState(false);
  const [validation, setValidation] = useState<ConfigValidation | null>(null);
  const [reload, setReload] = useState<ConfigReload | null>(null);
  const [configDisabled, setConfigDisabled] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [lastReloadInfo, setLastReloadInfo] = useState<ReloadInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [externalChangeNotice, setExternalChangeNotice] = useState<string | null>(null);

  // Users may be typing in the <textarea> when an external edit arrives.
  // Track local edits so we don't clobber unsaved input.
  const savedRawRef = useRef<string>('');
  const rawRef = useRef(raw);
  rawRef.current = raw;
  const revisionRef = useRef(revision);
  revisionRef.current = revision;

  // Derive dirty from the draft vs last-saved snapshot so the Save button
  // can't desync from the textarea (especially in Raw YAML mode).
  const isDirty = raw !== savedRawRef.current;

  // Mirror dirty into a ref so the WS subscriber can read the current
  // value WITHOUT subscribing to `raw` (which would re-apply stale payloads
  // on every keystroke).
  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;

  const { subscribe } = useWebSocket();
  const initialLoadDoneRef = useRef(false);
  const validateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const saveSequenceRef = useRef(0);
  const pendingSaveCountRef = useRef(0);

  const applyResponse = useCallback((data: ConfigResponse, source: ReloadSource = 'refresh') => {
    setPath(data.path);
    setRaw(data.raw);
    savedRawRef.current = data.raw;
    if (typeof data.revision === 'string') {
      revisionRef.current = data.revision;
      setRevision(data.revision);
    }
    setExists(data.exists);
    setConfigDisabled(data.configDisabled === true);
    setParseError(data.parseError ?? null);
    setValidation(data.validation);
    setReload((data.reload as ConfigReload | undefined) ?? null);
    setLastReloadInfo({ source, at: Date.now() });
  }, []);

  const applyResponseRef = useRef(applyResponse);
  applyResponseRef.current = applyResponse;

  const scheduleValidation = useCallback((value: string) => {
    if (validateTimerRef.current) {
      clearTimeout(validateTimerRef.current);
    }
    validateTimerRef.current = setTimeout(() => {
      void (async () => {
        try {
          const response = await authenticatedFetch('/api/config/validate', {
            method: 'POST',
            body: JSON.stringify({ raw: value }),
          });
          const data = await response.json();
          if (data && typeof data.valid === 'boolean') {
            setValidation(data as ConfigValidation);
          }
        } catch (__pilotdeckCaught) {
      logUiCatch("ui.ui/src/hooks/usePilotDeckConfig.ts:161", __pilotdeckCaught);
          // Validation is advisory for the editor — save still goes to PUT.
        }
      })();
    }, 400);
  }, []);

  const updateRaw = useCallback((value: string) => {
    rawRef.current = value;
    setRaw(value);
    scheduleValidation(value);
  }, [scheduleValidation]);

  const restoreRawIfCurrent = useCallback((
    expected: string,
    previous: string,
  ): boolean => {
    if (rawRef.current !== expected) return false;
    updateRaw(previous);
    return true;
  }, [updateRaw]);

  const refreshRef = useRef<() => Promise<void>>();

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await authenticatedFetch('/api/config');
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to load config');
      applyResponse(data, 'refresh');
      initialLoadDoneRef.current = true;
    } catch (caught) {
      logUiCatch("ui.ui/src/hooks/usePilotDeckConfig.ts:194", caught);
      setError(caught instanceof Error ? caught.message : 'Failed to load config');
    } finally {
      setLoading(false);
    }
  }, [applyResponse]);

  refreshRef.current = refresh;

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => () => {
    if (validateTimerRef.current) {
      clearTimeout(validateTimerRef.current);
    }
  }, []);

  // Use the synchronous subscribe mechanism instead of latestMessage state
  // to guarantee config:reloaded events are never lost to React 18
  // auto-batching when other WS messages arrive in the same task.
  useEffect(() => {
    const unsub = subscribe((msg: any) => {
      if (msg?.type === 'websocket-reconnected') {
        if (initialLoadDoneRef.current) {
          void refreshRef.current?.();
        }
        return;
      }

      if (msg?.type !== 'config:reloaded') return;
      if (!initialLoadDoneRef.current) return;

      const payload = msg as ConfigResponse & {
        source?: ReloadSource;
        timestamp?: string;
      };
      const source: ReloadSource = payload.source ?? 'watcher';
      const changedOutsideEditor = source === 'watcher' || source === 'gateway-save';

      const keepLocalDraft = (
        isDirtyRef.current
        && changedOutsideEditor
      ) || (
        source === 'ui-save'
        && payload.raw !== rawRef.current
        && (
          pendingSaveCountRef.current > 0
          || isDirtyRef.current
        )
      );

      if (keepLocalDraft) {
        if (changedOutsideEditor) {
          setExternalChangeNotice(
            source === 'gateway-save'
              ? 'Config was changed by channel settings. Your unsaved draft is kept — click Refresh before applying more changes.'
              : 'Config was changed on disk by an external edit. Your unsaved draft is kept — click Refresh to discard and load the new version.',
          );
        }
        setValidation(payload.validation);
        setReload((payload.reload as ConfigReload | undefined) ?? null);
        setConfigDisabled(payload.configDisabled === true);
        setParseError(payload.parseError ?? null);
        setPath(payload.path);
        setExists(true);
        setLastReloadInfo({ source, at: Date.now() });
        return;
      }

      applyResponseRef.current(
        {
          exists: true,
          path: payload.path,
          raw: payload.raw ?? '',
          revision: payload.revision,
          configDisabled: payload.configDisabled,
          parseError: payload.parseError,
          validation: payload.validation,
          reload: payload.reload as ConfigReload | undefined,
        },
        source,
      );
      if (changedOutsideEditor) {
        setExternalChangeNotice(
          source === 'gateway-save'
            ? null
            : 'Config was updated on disk — the new version is now loaded.',
        );
      } else {
        setExternalChangeNotice(null);
      }
    });
    return unsub;
  }, [subscribe]);

  const enqueueSave = useCallback((
    options: ConfigSaveOptions = {},
    rollbackDraft?: string,
  ): Promise<ConfigSaveResult> => {
    const draft = rawRef.current;
    const successMessage = takeSettingsSaveSuccess();
    const sequence = ++saveSequenceRef.current;
    pendingSaveCountRef.current += 1;
    setSaving(true);
    setError(null);
    setMessage(null);

    const run = async (): Promise<ConfigSaveResult> => {
      let confirmedUnwritten = false;
      try {
        const baseRevision = revisionRef.current;
        const response = await authenticatedFetch('/api/config', {
          method: 'PUT',
          body: JSON.stringify({
            raw: draft,
            ...(baseRevision ? { baseRevision } : {}),
            ...(options.providerRenames?.length
              ? { providerRenames: options.providerRenames }
              : {}),
            ...(options.modelTestBindings?.length
              ? { modelTestBindings: options.modelTestBindings }
              : {}),
          }),
        });
        confirmedUnwritten = !response.ok
          && response.status >= 400
          && response.status < 500;
        const data = await response.json();
        if (!response.ok) {
          throw new Error(configSaveError(data));
        }

        // Every successful queued write advances the disk snapshot, even when
        // a newer local draft means this response must not replace the editor.
        // Keeping this snapshot current ensures `isDirty` still compares the
        // draft with what is actually on disk after an in-flight edit.
        if (typeof data.raw === 'string') {
          savedRawRef.current = data.raw;
          isDirtyRef.current = rawRef.current !== data.raw;
        }
        if (typeof data.revision === 'string') {
          revisionRef.current = data.revision;
          setRevision(data.revision);
        }
        notifySettingsSaveSuccess(successMessage);

        // Immediate-mode fields can enqueue another draft before this request
        // finishes. Only the newest response may replace the editor state;
        // every queued write still reaches disk in order.
        if (
          sequence === saveSequenceRef.current
          && rawRef.current === draft
        ) {
          applyResponse(data, 'ui-save');
          setMessage('Saved and reloaded');
          setExternalChangeNotice(null);
        }
        return { ok: true };
      } catch (caught) {
      logUiCatch("ui.ui/src/hooks/usePilotDeckConfig.ts:354", caught);
        const message = caught instanceof Error
          ? caught.message
          : 'Failed to save config';
        if (sequence === saveSequenceRef.current) {
          setError(message);
          if (
            caught instanceof Error
            && caught.message.toLowerCase().includes('config changed')
          ) {
            setExternalChangeNotice(
              'Config changed while this draft was being saved. Your draft was not written — refresh before saving again.',
            );
          }
        }
        // A 4xx response is an authoritative pre-write rejection from the
        // config API. Network failures and 5xx responses are ambiguous because
        // the server may already have committed the file before the response
        // was lost or a reload step failed; keep that draft until it can be
        // reconciled instead of replacing it with a stale snapshot.
        if (
          confirmedUnwritten
          && rollbackDraft !== undefined
          && rawRef.current === rollbackDraft
        ) {
          updateRaw(savedRawRef.current);
        }
        return { ok: false, error: message };
      } finally {
        pendingSaveCountRef.current = Math.max(
          0,
          pendingSaveCountRef.current - 1,
        );
        if (pendingSaveCountRef.current === 0) {
          setSaving(false);
        }
      }
    };

    const result = saveQueueRef.current.then(run, error => {
      logUiCatch('ui.config.previous-save', error);
      return run();
    });
    saveQueueRef.current = result.then(
      () => undefined,
      error => {
        logUiCatch('ui.config.save-queue', error);
        return undefined;
      },
    );
    return result;
  }, [applyResponse, updateRaw]);

  const save = useCallback((
    options: ConfigSaveOptions = {},
  ): Promise<ConfigSaveResult> => enqueueSave(options), [enqueueSave]);

  // Structured settings use optimistic updates for responsiveness, but a
  // rejected write must never leave that invalid draft in the shared config
  // context. Restore the latest confirmed disk snapshot only when this is
  // still the current draft, so a newer user edit is never overwritten.
  const commitRaw = useCallback((
    nextRaw: string,
    options: ConfigSaveOptions = {},
  ): Promise<ConfigSaveResult> => {
    updateRaw(nextRaw);
    return enqueueSave(options, nextRaw);
  }, [enqueueSave, updateRaw]);

  const reloadConfig = useCallback(async () => {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const response = await authenticatedFetch('/api/config/reload', { method: 'POST' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to reload config');
      applyResponse(data, 'ui-reload');
      setMessage('Reloaded current config');
    } catch (caught) {
      logUiCatch("ui.ui/src/hooks/usePilotDeckConfig.ts:427", caught);
      setError(caught instanceof Error ? caught.message : 'Failed to reload config');
    } finally {
      setSaving(false);
    }
  }, [applyResponse]);

  const openFile = useCallback(async () => {
    setOpening(true);
    setError(null);
    try {
      const response = await authenticatedFetch('/api/config/open', { method: 'POST' });
      const data = await response.json();
      if (!data.success && data.error) throw new Error(data.error);
      setMessage(`Config file: ${data.path}`);
    } catch (caught) {
      logUiCatch("ui.ui/src/hooks/usePilotDeckConfig.ts:442", caught);
      setError(caught instanceof Error ? caught.message : 'Failed to open config file');
    } finally {
      setOpening(false);
    }
  }, []);

  const dismissExternalNotice = useCallback(() => setExternalChangeNotice(null), []);

  // Adopt a config the server already wrote through a dedicated endpoint
  // (e.g. atomic model removal) without another round-trip.
  const acceptServerConfig = useCallback((data: ConfigResponse) => {
    setError(null);
    applyResponse(data, 'ui-save');
  }, [applyResponse]);

  return {
    path,
    raw,
    revision,
    setRaw: updateRaw,
    restoreRawIfCurrent,
    exists,
    validation,
    reload,
    configDisabled,
    parseError,
    lastReloadInfo,
    isDirty,
    externalChangeNotice,
    dismissExternalNotice,
    loading,
    saving,
    opening,
    error,
    message,
    refresh,
    save,
    commitRaw,
    acceptServerConfig,
    reloadConfig,
    openFile,
  };
}

type PilotDeckConfigController = ReturnType<typeof usePilotDeckConfigState>;

const PilotDeckConfigContext = createContext<PilotDeckConfigController | null>(null);

export function PilotDeckConfigProvider({ children }: { children: ReactNode }) {
  const controller = usePilotDeckConfigState();
  return createElement(
    PilotDeckConfigContext.Provider,
    { value: controller },
    children,
  );
}

export function usePilotDeckConfig(): PilotDeckConfigController {
  const controller = useContext(PilotDeckConfigContext);
  if (!controller) {
    throw new Error('usePilotDeckConfig must be used within PilotDeckConfigProvider');
  }
  return controller;
}
