import { logUiCatch } from "../../../lib/catchLog";
import type { WorkspaceType } from '../types';

const SSH_PREFIXES = ['git@', 'ssh://'];
const WINDOWS_DRIVE_PATTERN = /^[A-Za-z]:[\\/]?$/;

export const isSshGitUrl = (url: string): boolean => {
  const trimmedUrl = url.trim();
  return SSH_PREFIXES.some((prefix) => trimmedUrl.startsWith(prefix));
};

export const shouldShowGithubAuthentication = (
  workspaceType: WorkspaceType,
  githubUrl: string,
): boolean => {
  if (workspaceType !== 'new' || isSshGitUrl(githubUrl)) return false;
  try {
    const parsed = new URL(githubUrl.trim());
    return parsed.protocol === 'https:' && parsed.hostname.toLowerCase() === 'github.com';
  } catch (__pilotdeckCaught) {
      logUiCatch("ui.ui/src/components/project-creation-wizard/utils/pathUtils.ts:19", __pilotdeckCaught);
    return false;
  }
};

export const isCloneWorkflow = (workspaceType: WorkspaceType, githubUrl: string): boolean =>
  workspaceType === 'new' && githubUrl.trim().length > 0;

export const getSuggestionRootPath = (inputPath: string): string => {
  const trimmedPath = inputPath.trim();
  if (/^[A-Za-z]:$/.test(trimmedPath)) {
    return `${trimmedPath}\\`;
  }

  const lastSeparatorIndex = Math.max(trimmedPath.lastIndexOf('/'), trimmedPath.lastIndexOf('\\'));
  if (lastSeparatorIndex === 2 && /^[A-Za-z]:/.test(trimmedPath)) {
    return `${trimmedPath.slice(0, 2)}\\`;
  }

  return lastSeparatorIndex > 0 ? trimmedPath.slice(0, lastSeparatorIndex) : '~';
};

// Handles root edge cases for Unix-like and Windows paths.
export const getParentPath = (currentPath: string): string | null => {
  if (currentPath === '/') {
    return null;
  }
  if (WINDOWS_DRIVE_PATTERN.test(currentPath)) {
    return '/';
  }
  if (currentPath === '~') {
    return '/';
  }

  const lastSeparatorIndex = Math.max(currentPath.lastIndexOf('/'), currentPath.lastIndexOf('\\'));
  if (lastSeparatorIndex <= 0) {
    return '/';
  }

  if (lastSeparatorIndex === 2 && /^[A-Za-z]:/.test(currentPath)) {
    return `${currentPath.slice(0, 2)}\\`;
  }

  return currentPath.slice(0, lastSeparatorIndex);
};

export const joinFolderPath = (basePath: string, folderName: string): string => {
  const normalizedBasePath = basePath.trim().replace(/[\\/]+$/, '');
  const separator =
    WINDOWS_DRIVE_PATTERN.test(normalizedBasePath) ||
    (normalizedBasePath.includes('\\') && !normalizedBasePath.includes('/'))
      ? '\\'
      : '/';
  return `${normalizedBasePath}${separator}${folderName.trim()}`;
};
