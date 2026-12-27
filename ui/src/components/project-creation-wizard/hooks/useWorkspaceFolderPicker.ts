import { useEffect, useRef, useState } from 'react';

export function useWorkspaceFolderPicker(initialPath: string | undefined, onSelect: (path: string) => void) {
  const [mode, setMode] = useState<'idle' | 'native' | 'browser'>('idle');
  const pending = useRef(false);
  const nativeTrigger = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    // The trigger is disabled until the native dialog (or its fallback) closes.
    if (mode === 'idle') {
      nativeTrigger.current?.focus();
      nativeTrigger.current = null;
    }
  }, [mode]);
  useEffect(() => () => { pending.current = false; }, []);

  const open = async (target: 'local' | 'ssh' = 'local') => {
    if (pending.current || mode !== 'idle') return;
    const pick = window.pilotdeckDesktop?.pickFolder;
    if (target === 'ssh' || typeof pick !== 'function') {
      setMode('browser');
      return;
    }

    nativeTrigger.current = document.activeElement instanceof HTMLButtonElement ? document.activeElement : null;
    pending.current = true;
    setMode('native');
    let folder: string | null;
    try {
      folder = await pick(initialPath || undefined);
    } catch {
      // Only an invocation failure should open a second dialog. Cancel leaves the draft intact.
      if (pending.current) setMode('browser');
      pending.current = false;
      return;
    }
    if (!pending.current) return;
    pending.current = false;
    setMode('idle');
    if (folder) onSelect(folder);
  };

  return {
    open,
    picking: mode === 'native',
    browserProps: {
      isOpen: mode === 'browser',
      initialPath,
      autoAdvanceOnSelect: false,
      onClose: () => setMode('idle'),
      onFolderSelected: (path: string) => { setMode('idle'); onSelect(path); },
    },
  };
}
