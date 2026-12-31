export type WizardStep = 1 | 2 | 3;

export type WorkspaceType = 'existing' | 'new';

export type TokenMode = 'stored' | 'new' | 'none';

export type FolderSuggestion = {
  name: string;
  path: string;
  type?: 'directory' | 'drive' | 'file' | 'other';
  size?: number;
};

export type FolderPreview = { name: string; path: string; size: number; kind: 'text' | 'image' | 'unavailable'; content?: string; truncated?: boolean };
export type FolderBrowserSource = {
  key: string;
  label: string;
  browse(path: string, offset?: number): Promise<{ path: string; suggestions: FolderSuggestion[]; rootsPath?: string; nextOffset?: number }>;
  /** Returns the created directory path, or null for a name conflict. */
  createFolder(path: string): Promise<string | null>;
  preview(path: string): Promise<FolderPreview>;
};

export type GithubTokenCredential = {
  id: number;
  credential_name: string;
  is_active: boolean;
};

export type CredentialsResponse = {
  credentials?: GithubTokenCredential[];
  error?: string;
};

export type BrowseFilesystemResponse = {
  path?: string;
  suggestions?: FolderSuggestion[];
  rootsPath?: string;
  error?: string;
};

export type NativeFolderPickerResponse = {
  path?: string;
  cancelled?: boolean;
  error?: string;
};

export type CreateFolderResponse = {
  success?: boolean;
  path?: string;
  error?: string;
  details?: string;
};

export type CreateWorkspacePayload = {
  workspaceType: WorkspaceType;
  path: string;
  displayName?: string;
};

export type CreateWorkspaceResponse = {
  success?: boolean;
  project?: Record<string, unknown>;
  error?: string;
  details?: string;
};

export type CloneProgressEvent = {
  type?: string;
  message?: string;
  project?: Record<string, unknown>;
};

export type WizardFormState = {
  workspaceType: WorkspaceType;
  workspacePath: string;
  githubUrl: string;
  tokenMode: TokenMode;
  selectedGithubToken: string;
  newGithubToken: string;
};
