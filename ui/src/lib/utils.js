import { logUiCatch } from "./catchLog";
import { clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs) {
  return twMerge(clsx(inputs))
}

export function safeJsonParse(value) {
  if (!value || typeof value !== 'string') return null;
  try {
    return JSON.parse(value);
  } catch (__pilotdeckCaught) {
      logUiCatch("ui.ui/src/lib/utils.js:12", __pilotdeckCaught);
    return null;
  }
}
