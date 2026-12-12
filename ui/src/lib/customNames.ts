import { useCallback, useEffect, useState } from 'react';
import type { Project, ProjectSession } from '../types/app';
import { stripDocumentSelectionPromptBlock } from '../types/documentSelection';

/**
 * UI-only rename overlay for project + session display names.
 *
 * Folder names on disk (`project.name`, `session.id`) stay the source of
 * truth — every API call, route, and persistence layer keeps using them.
 * This module just stores a per-user "preferred label" map in localStorage
 * and surfaces it through `projectDisplayName` / `sessionDisplayTitle`,
 * which the UI calls instead of touching the raw fields directly.
 *
 * Renames trigger a `customnames:changed` window event and a `storage` event
 * (cross-tab) so every consumer can re-read the override on the next render
 * via `useCustomNamesVersion()`.
 */

const PROJECT_KEY = 'pilotdeck:customProjectNames';
const SESSION_KEY = 'pilotdeck:customSessionTitles';
const CHANGE_EVENT = 'customnames:changed';

type NameMap = Record<string, string>;

function readMap(key: string): NameMap {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as NameMap) : {};
  } catch {
    return {};
  }
}

export function getSearchNameOverrides(): { projectNames: NameMap; sessionTitles: NameMap } {
  return { projectNames: readMap(PROJECT_KEY), sessionTitles: readMap(SESSION_KEY) };
}

function writeMap(key: string, map: NameMap): void {
  localStorage.setItem(key, JSON.stringify(map));
  // Dispatch a synthetic event so same-tab listeners can refresh — the
  // native `storage` event only fires across tabs, so we always emit our
  // own here and additionally listen to `storage` for the cross-tab case.
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

// ── Project names ────────────────────────────────────────────────────────

function getProjectCustomName(name: string, names: NameMap): string | null {
  const value = names[name];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/**
 * Pass `null` or an empty string to clear an override and fall back to
 * `displayName || name`.
 */
export function setProjectCustomName(name: string, override: string | null): void {
  const map = readMap(PROJECT_KEY);
  const trimmed = override?.trim();
  if (trimmed) {
    map[name] = trimmed;
  } else {
    delete map[name];
  }
  writeMap(PROJECT_KEY, map);
}

/** Read the label any UI surface should show for a project row/breadcrumb. */
export function projectDisplayName(project: Project, names = readMap(PROJECT_KEY)): string {
  return (
    getProjectCustomName(project.name, names) ||
    project.displayName ||
    project.name
  );
}

// ── Session titles ───────────────────────────────────────────────────────

export function getSessionCustomTitle(sessionId: string): string | null {
  const value = readMap(SESSION_KEY)[sessionId];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export function setSessionCustomTitle(sessionId: string, override: string | null): void {
  const map = readMap(SESSION_KEY);
  const trimmed = override?.trim();
  if (trimmed) {
    map[sessionId] = trimmed;
  } else {
    delete map[sessionId];
  }
  writeMap(SESSION_KEY, map);
}

/** Built-in fallback chain for the original session title. */
function cleanSessionTitleCandidate(value: unknown): string {
  if (typeof value !== 'string') return '';
  return stripDocumentSelectionPromptBlock(value).trim();
}

function nativeSessionTitle(session: ProjectSession): string {
  const summary = cleanSessionTitleCandidate(session.summary);
  const title = cleanSessionTitleCandidate(session.title);
  const name = cleanSessionTitleCandidate(session.name);
  return summary || title || name || session.id;
}

/** Read the label any UI surface should show for a session row/header. */
export function sessionDisplayTitle(session: ProjectSession): string {
  return cleanSessionTitleCandidate(getSessionCustomTitle(session.id)) || nativeSessionTitle(session);
}

// ── React subscription hook ──────────────────────────────────────────────

function subscribeToNames(handler: () => void) {
  const storageHandler = (event: StorageEvent) => {
    if (event.key === null || event.key === PROJECT_KEY || event.key === SESSION_KEY) handler();
  };
  window.addEventListener(CHANGE_EVENT, handler);
  window.addEventListener('storage', storageHandler);
  return () => {
    window.removeEventListener(CHANGE_EVENT, handler);
    window.removeEventListener('storage', storageHandler);
  };
}

export function useCustomNamesVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => subscribeToNames(() => setVersion(v => v + 1)), []);
  return version;
}

/** Reuse one name map across sorting, filtering and rendering a project list. */
export function useProjectDisplayName() {
  const [names, setNames] = useState(() => readMap(PROJECT_KEY));
  useEffect(() => subscribeToNames(() => setNames(readMap(PROJECT_KEY))), []);
  return useCallback((project: Project) => projectDisplayName(project, names), [names]);
}
