import { logUiCatch } from "../lib/catchLog";
function fallbackCopyToClipboard(text: string): boolean {
  if (!text || typeof document === 'undefined') {
    return false;
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  textarea.style.pointerEvents = 'none';

  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();

  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch (__pilotdeckCaught) {
      logUiCatch("ui.ui/src/utils/clipboard.ts:20", __pilotdeckCaught);
    copied = false;
  } finally {
    document.body.removeChild(textarea);
  }

  return copied;
}

// Supply both representations so document editors receive a table while plain
// text editors receive tab-separated cells. Older browsers retain text copying.
export async function copyHtmlToClipboard(html: string, text: string): Promise<boolean> {
  try {
    if (typeof window !== 'undefined' && window.isSecureContext &&
        typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' }),
      })]);
      return true;
    }
  } catch (__pilotdeckCaught) {
      logUiCatch("ui.ui/src/utils/clipboard.ts:41", __pilotdeckCaught); /* Fall back to text if rich clipboard access is unavailable. */ }
  return copyTextToClipboard(text);
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) {
    return false;
  }

  let copied = false;

  try {
    if (
      typeof window !== 'undefined' &&
      window.isSecureContext &&
      typeof navigator !== 'undefined' &&
      navigator.clipboard?.writeText
    ) {
      await navigator.clipboard.writeText(text);
      copied = true;
    }
  } catch (__pilotdeckCaught) {
      logUiCatch("ui.ui/src/utils/clipboard.ts:62", __pilotdeckCaught);
    copied = false;
  }

  if (!copied) {
    copied = fallbackCopyToClipboard(text);
  }

  return copied;
}
