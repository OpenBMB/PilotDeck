import { postFormDataWithProgress } from './uploadFormData';
import { IS_PLATFORM } from "../constants/config";
import { clientRequestHeaders, rememberRequestUser, requestAuthToken } from './requestContext';

const firstPartyFetch = (url, options = {}) => {
  const dispatchedToken = requestAuthToken();
  const headers = new Headers(clientRequestHeaders(url, options.body));
  new Headers(options.headers).forEach((value, name) => headers.set(name, value));
  return fetch(url, { ...options, headers: Object.fromEntries(headers) }).then(response => {
    rememberRequestUser(url, response, options.body, dispatchedToken);
    return response;
  });
};

const normalizePathForUrl = (value) => String(value || '').replace(/\\/g, '/');

const getProjectRelativePath = (filePath, projectRoot) => {
  const normalizedFilePath = normalizePathForUrl(filePath);
  const normalizedRoot = normalizePathForUrl(projectRoot).replace(/\/+$/, '');

  if (normalizedRoot && normalizedFilePath === normalizedRoot) {
    return '';
  }

  if (normalizedRoot && normalizedFilePath.startsWith(normalizedRoot + '/')) {
    return normalizedFilePath.slice(normalizedRoot.length + 1);
  }

  return normalizedFilePath.replace(/^\/+/, '');
};

const encodePathSegments = (relativePath) =>
  String(relativePath || '')
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');

export const appendAuthToken = (url) => {
  const token = localStorage.getItem('auth-token');
  if (!token) return url;
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}token=${encodeURIComponent(token)}`;
};

// Utility function for authenticated API calls
export const authenticatedFetch = (url, options = {}) => {
  const token = localStorage.getItem('auth-token');
  const {
    suppressServerErrorToast = false,
    ...fetchOptions
  } = options;

  const defaultHeaders = {};

  // Only set Content-Type for non-FormData requests
  if (!(fetchOptions.body instanceof FormData)) {
    defaultHeaders['Content-Type'] = 'application/json';
  }

  if (!IS_PLATFORM && token) {
    defaultHeaders['Authorization'] = `Bearer ${token}`;
  }

  const mergedHeaders = new Headers(defaultHeaders);
  new Headers(fetchOptions.headers).forEach((value, name) => mergedHeaders.set(name, value));
  return firstPartyFetch(url, {
    ...fetchOptions,
    headers: mergedHeaders,
  }).then((response) => {
    const refreshedToken = response.headers.get('X-Refreshed-Token');
    if (refreshedToken && token === requestAuthToken()) {
      localStorage.setItem('auth-token', refreshedToken);
    }
    if (!suppressServerErrorToast && response.status >= 500) {
      window.dispatchEvent(new CustomEvent('pilotdeck:toast', {
        detail: { kind: 'error', message: `Server error (${response.status}): ${response.statusText || 'Internal Server Error'}` },
      }));
    }
    return response;
  });
};

export const createWebHttpAgentStatus = ({
  event = 'web_http_request_failed',
  message,
  code,
  status,
  statusText,
  userHint,
  scope = 'http',
  detail = {},
} = {}) => ({
  type: 'agent_status',
  event,
  detail: Object.fromEntries(Object.entries({
    message: message || `Request failed${status ? ` (${status})` : ''}.`,
    code: code || event,
    severity: 'error',
    visible: true,
    userHint: userHint || defaultWebHttpUserHint(status),
    scope,
    source: 'web_http',
    status,
    statusText,
    ...detail,
  }).filter(([, value]) => value !== undefined)),
});

export const extractAgentStatusFromBody = (body) => {
  if (!body || typeof body !== 'object') return null;
  const status = body.agent_status || body.agentStatus;
  if (
    status &&
    status.type === 'agent_status' &&
    typeof status.event === 'string' &&
    status.detail &&
    typeof status.detail === 'object'
  ) {
    return status;
  }
  return null;
};

export const readAgentStatusErrorFromResponse = async (response, options = {}) => {
  let body = null;
  try {
    body = await response.clone().json();
  } catch {
    body = null;
  }
  const status = extractAgentStatusFromBody(body) || createWebHttpAgentStatus({
    event: options.event || 'web_http_request_failed',
    code: options.code,
    message: options.message || response.statusText || `Request failed with HTTP ${response.status}.`,
    status: response.status,
    statusText: response.statusText,
    userHint: options.userHint,
    scope: options.scope || 'http',
  });
  return {
    status,
    message: formatAgentStatusForDisplay(status),
  };
};

export const formatAgentStatusForDisplay = (status) => {
  const detail = status?.detail || {};
  const message = typeof detail.message === 'string' && detail.message.trim()
    ? detail.message.trim()
    : 'Request failed.';
  const hint = typeof detail.userHint === 'string' && detail.userHint.trim()
    ? detail.userHint.trim()
    : '';
  return hint ? `${message}\n${hint}` : message;
};

function defaultWebHttpUserHint(status) {
  if (status === 401 || status === 403) return 'Check authentication and permissions, then retry.';
  if (status === 429) return 'Wait for the current request or rate limit to clear, then retry.';
  if (status === 413) return 'Reduce the request size and retry.';
  if (status && status >= 500) return 'The local server or gateway is unavailable. Retry after it recovers.';
  return 'Check the request and retry.';
}

// API endpoints
export const api = {
  // Auth endpoints (no token required)
  auth: {
    status: () => firstPartyFetch('/api/auth/status'),
    login: (username, password) => firstPartyFetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    }),
    register: (username, password) => firstPartyFetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    }),
    user: () => authenticatedFetch('/api/auth/user'),
    logout: () => authenticatedFetch('/api/auth/logout', { method: 'POST' }),
  },

  // Protected endpoints
  // config endpoint removed - no longer needed (frontend uses window.location)
  projects: (options = {}) => authenticatedFetch('/api/projects', options),
  alwaysOnDashboardEvents: (limit = 200, since) =>
    authenticatedFetch(`/api/always-on/events?limit=${encodeURIComponent(limit)}${since ? `&since=${encodeURIComponent(since)}` : ''}`),
  allCronJobs: (options = {}) =>
    authenticatedFetch('/api/always-on/cron-jobs', options),
  cronCreate: (payload) =>
    authenticatedFetch('/api/always-on/cron-jobs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  cronUpdate: (taskId, payload) =>
    authenticatedFetch(`/api/always-on/cron-jobs/${encodeURIComponent(taskId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  cronPreview: (payload, options = {}) => authenticatedFetch('/api/always-on/cron-preview', {
    method: 'POST', body: JSON.stringify(payload), ...options,
  }),
  cronOptions: (projectKey) => authenticatedFetch(`/api/always-on/cron-options?${new URLSearchParams({ projectKey })}`),
  cronDetail: (taskId, projectKey, beforeRunId) => authenticatedFetch(`/api/always-on/cron-jobs/${encodeURIComponent(taskId)}?${new URLSearchParams({ ...(projectKey ? { projectKey } : {}), ...(beforeRunId ? { beforeRunId } : {}) })}`),
  cronRunNow: (taskId, payload) =>
    authenticatedFetch(`/api/always-on/cron-jobs/${encodeURIComponent(taskId)}/run-now`, { method: 'POST', ...(payload ? { body: JSON.stringify(payload) } : {}) }),
  cronStop: (taskId) =>
    authenticatedFetch(`/api/always-on/cron-jobs/${encodeURIComponent(taskId)}/stop`, { method: 'POST' }),
  cronDelete: (taskId, projectKey) =>
    authenticatedFetch(`/api/always-on/cron-jobs/${encodeURIComponent(taskId)}`, {
      method: 'DELETE',
      ...(projectKey ? { body: JSON.stringify({ projectKey }) } : {}),
    }),
  projectDiscoveryContext: (projectName) =>
    authenticatedFetch(`/api/projects/${encodeURIComponent(projectName)}/discovery-context`),
  projectDiscoveryPlans: (projectName) =>
    authenticatedFetch(`/api/projects/${encodeURIComponent(projectName)}/discovery-plans`),
  executeProjectDiscoveryPlan: (projectName, planId, body = {}) =>
    authenticatedFetch(`/api/projects/${encodeURIComponent(projectName)}/discovery-plans/${encodeURIComponent(planId)}/execute`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  discoveryPlanReport: (projectName, planId) =>
    authenticatedFetch(`/api/projects/${encodeURIComponent(projectName)}/discovery-plans/${encodeURIComponent(planId)}/report`),
  projectWorkCycles: (projectName) =>
    authenticatedFetch(`/api/projects/${encodeURIComponent(projectName)}/work-cycles`),
  applyWorkCycle: (projectName, cycleId) =>
    authenticatedFetch(`/api/projects/${encodeURIComponent(projectName)}/work-cycles/${encodeURIComponent(cycleId)}/apply`, {
      method: 'POST',
    }),
  archiveWorkCycle: (projectName, cycleId) =>
    authenticatedFetch(`/api/projects/${encodeURIComponent(projectName)}/work-cycles/${encodeURIComponent(cycleId)}/archive`, {
      method: 'POST',
    }),
  sessions: (projectName, limit = 5, offset = 0) =>
    authenticatedFetch(`/api/projects/${projectName}/sessions?limit=${limit}&offset=${offset}`),
  // Unified endpoint — all providers through one URL
  unifiedSessionMessages: (sessionId, provider = 'claude', { projectName = '', projectPath = '', limit = null, offset = 0 } = {}) => {
    const params = new URLSearchParams();
    params.append('provider', provider);
    if (projectName) params.append('projectName', projectName);
    if (projectPath) params.append('projectPath', projectPath);
    if (limit !== null) {
      params.append('limit', String(limit));
      params.append('offset', String(offset));
    }
    const queryString = params.toString();
    return authenticatedFetch(`/api/sessions/${encodeURIComponent(sessionId)}/messages${queryString ? `?${queryString}` : ''}`);
  },
  renameProject: (projectName, displayName) =>
    authenticatedFetch(`/api/projects/${projectName}/rename`, {
      method: 'PUT',
      body: JSON.stringify({ displayName }),
    }),
  deleteSession: (projectName, sessionId, opts = {}) => {
    const params = new URLSearchParams();
    if (opts.sessionKind) params.append('sessionKind', opts.sessionKind);
    if (opts.parentSessionId) params.append('parentSessionId', opts.parentSessionId);
    if (opts.relativeTranscriptPath) params.append('relativeTranscriptPath', opts.relativeTranscriptPath);
    const query = params.toString();
    return authenticatedFetch(`/api/projects/${encodeURIComponent(projectName)}/sessions/${encodeURIComponent(sessionId)}${query ? `?${query}` : ''}`, {
      method: 'DELETE',
    });
  },
  renameSession: (sessionId, summary, provider) =>
    authenticatedFetch(`/api/sessions/${sessionId}/rename`, {
      method: 'PUT',
      body: JSON.stringify({ summary, provider }),
    }),
  forkSession: (sessionId, { projectPath, fromEntryId }) =>
    authenticatedFetch(`/api/sessions/${encodeURIComponent(sessionId)}/fork`, {
      method: 'POST',
      body: JSON.stringify({ projectPath, fromEntryId }),
    }),
  deleteProject: (projectName, force = false) =>
    authenticatedFetch(`/api/projects/${projectName}${force ? '?force=true' : ''}`, {
      method: 'DELETE',
    }),
  searchConversationsUrl: (query, limit = 50) => {
    const token = localStorage.getItem('auth-token');
    const params = new URLSearchParams({ q: query, limit: String(limit) });
    if (token) params.set('token', token);
    return `/api/search/conversations?${params.toString()}`;
  },
  globalSearch: (body, { signal } = {}) => authenticatedFetch('/api/search/global', {
    method: 'POST', body: JSON.stringify(body), signal,
  }),
  createProject: (path) =>
    authenticatedFetch('/api/projects/create', {
      method: 'POST',
      body: JSON.stringify({ path }),
    }),
  createWorkspace: (workspaceData) =>
    authenticatedFetch('/api/projects/create-workspace', {
      method: 'POST',
      body: JSON.stringify(workspaceData),
    }),
  readFile: (projectName, filePath) =>
    authenticatedFetch(`/api/projects/${encodeURIComponent(projectName)}/file?filePath=${encodeURIComponent(filePath)}`),
  fileContentUrl: (projectName, filePath, options = {}) => {
    const params = new URLSearchParams({ path: filePath });
    if (options.download) params.set('download', '1');
    if (options.cacheKey !== undefined && options.cacheKey !== null) {
      params.set('_', String(options.cacheKey));
    }
    return appendAuthToken(`/api/projects/${encodeURIComponent(projectName)}/files/content?${params.toString()}`);
  },
  readFileBlob: (projectName, filePath) =>
    authenticatedFetch(api.fileContentUrl(projectName, filePath), { suppressServerErrorToast: true }),
  // OOXML document lane: persist viewer-serialized bytes with a concurrent-edit guard.
  // baseSha256 is required (passed via the query for raw binary bodies); the server
  // returns 412 when the file on disk drifted since it was loaded.
  writeDocument: (projectName, filePath, bytes, baseSha256) =>
    authenticatedFetch(
      `/api/projects/${encodeURIComponent(projectName)}/documents/write?path=${encodeURIComponent(filePath)}&baseSha256=${encodeURIComponent(baseSha256 ?? '')}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: bytes,
      },
    ),
  fileMetadata: (projectName, filePath, { signal } = {}) =>
    authenticatedFetch(api.fileContentUrl(projectName, filePath), { method: 'HEAD', cache: 'no-store', signal, suppressServerErrorToast: true }),
  fileContentSha256: (projectName, filePath) => {
    const params = new URLSearchParams({ path: filePath, sha256: '1' });
    return authenticatedFetch(
      `/api/projects/${encodeURIComponent(projectName)}/files/content?${params.toString()}`,
      { method: 'HEAD', cache: 'no-store' },
    );
  },
  officePdfPreviewUrl: (projectName, filePath, options = {}) => {
    const params = new URLSearchParams({ path: filePath });
    if (options.force) {
      params.set('force', '1');
    }
    if (options.cacheKey !== undefined && options.cacheKey !== null) {
      params.set('_', String(options.cacheKey));
    }
    return appendAuthToken(`/api/projects/${encodeURIComponent(projectName)}/files/preview/pdf?${params.toString()}`);
  },
  readOfficePdfPreviewBlob: (projectName, filePath, options = {}) => {
    return authenticatedFetch(api.officePdfPreviewUrl(projectName, filePath, {
      force: options.force,
      cacheKey: options.force ? Date.now() : options.cacheKey,
    }), {
      cache: 'no-store',
      suppressServerErrorToast: true,
    });
  },
  preflightOfficePdfPreview: (projectName, filePath, options = {}) =>
    authenticatedFetch(api.officePdfPreviewUrl(projectName, filePath, {
      force: options.force,
      cacheKey: options.cacheKey,
    }), {
      cache: 'no-store',
      headers: {
        Range: 'bytes=0-0',
      },
      signal: options.signal,
      suppressServerErrorToast: true,
    }),
  spreadsheetPreviewManifest: (projectName, filePath, options = {}) => {
    const params = new URLSearchParams({ path: filePath });
    if (options.force) params.set('force', '1');
    if (options.cacheKey !== undefined && options.cacheKey !== null) {
      params.set('_', String(options.cacheKey));
    }
    return authenticatedFetch(
      `/api/projects/${encodeURIComponent(projectName)}/files/preview/spreadsheet/manifest?${params.toString()}`,
      { cache: 'no-store', signal: options.signal, suppressServerErrorToast: true },
    );
  },
  spreadsheetInteractivePreview: (projectName, filePath, options = {}) => {
    const params = new URLSearchParams({ path: filePath });
    if (options.force) params.set('force', '1');
    if (options.cacheKey !== undefined && options.cacheKey !== null) {
      params.set('_', String(options.cacheKey));
    }
    return authenticatedFetch(
      `/api/projects/${encodeURIComponent(projectName)}/files/preview/spreadsheet/data?${params.toString()}`,
      { cache: 'no-store', signal: options.signal, suppressServerErrorToast: true },
    );
  },
  spreadsheetSheetPreviewUrl: (projectName, filePath, sheetIndex, options = {}) => {
    const params = new URLSearchParams({
      path: filePath,
      sheet: String(sheetIndex),
    });
    if (options.force) params.set('force', '1');
    if (options.cacheKey !== undefined && options.cacheKey !== null) {
      params.set('_', String(options.cacheKey));
    }
    return appendAuthToken(
      `/api/projects/${encodeURIComponent(projectName)}/files/preview/spreadsheet/sheet?${params.toString()}`,
    );
  },
  preflightSpreadsheetSheetPreview: (projectName, filePath, sheetIndex, options = {}) =>
    authenticatedFetch(api.spreadsheetSheetPreviewUrl(projectName, filePath, sheetIndex, {
      force: options.force,
      cacheKey: options.cacheKey,
    }), {
      cache: 'no-store',
      headers: {
        Range: 'bytes=0-0',
      },
      signal: options.signal,
      suppressServerErrorToast: true,
    }),
  officePreviewStatus: (options = {}) => {
    const params = new URLSearchParams();
    if (options.refresh) params.set('refresh', '1');
    const query = params.toString();
    return authenticatedFetch(`/api/office-preview/status${query ? `?${query}` : ''}`);
  },
  pilotDeckConfig: () =>
    authenticatedFetch('/api/config'),
  saveFile: (projectName, filePath, content, expectedHash, expectedContent) =>
    authenticatedFetch(`/api/projects/${encodeURIComponent(projectName)}/file`, {
      method: 'PUT',
      body: JSON.stringify({ filePath, content, expectedHash, expectedContent }),
    }),
  getFiles: (projectName, options = {}) =>
    authenticatedFetch(`/api/projects/${projectName}/files`, options),

  // File operations
  createFile: (projectName, { path, type, name }) =>
    authenticatedFetch(`/api/projects/${projectName}/files/create`, {
      method: 'POST',
      body: JSON.stringify({ path, type, name }),
    }),

  renameFile: (projectName, { oldPath, newName }) =>
    authenticatedFetch(`/api/projects/${projectName}/files/rename`, {
      method: 'PUT',
      body: JSON.stringify({ oldPath, newName }),
    }),

  deleteFile: (projectName, { path, type }) =>
    authenticatedFetch(`/api/projects/${projectName}/files`, {
      method: 'DELETE',
      body: JSON.stringify({ path, type }),
    }),

  uploadLimits: (signal) => authenticatedFetch('/api/uploads/limits', { signal }),

  checkWorkspaceUpload: (projectName, manifest, signal) =>
    authenticatedFetch(`/api/projects/${encodeURIComponent(projectName)}/files/upload/check`, {
      method: 'POST', body: JSON.stringify(manifest), signal,
    }),

  uploadFiles: (projectName, formData, options) => postFormDataWithProgress({
    ...options,
    url: `/api/projects/${encodeURIComponent(projectName)}/files/upload`,
    formData,
  }),

  projectPreviewUrl: (projectName, filePath, projectRoot) => {
    const relativePath = getProjectRelativePath(filePath, projectRoot);
    const encoded = encodePathSegments(relativePath);
    return appendAuthToken(
      `/api/projects/${encodeURIComponent(projectName)}/preview/${encoded}`,
    );
  },

  downloadProjectZip: (projectName) =>
    authenticatedFetch(`/api/projects/${encodeURIComponent(projectName)}/download`),

  fileDownloadUrl: (projectName, filePath) =>
    api.fileContentUrl(projectName, filePath, { download: true }),

  // TaskMaster endpoints
  taskmaster: {
    // Initialize TaskMaster in a project
    init: (projectName) =>
      authenticatedFetch(`/api/taskmaster/init/${projectName}`, {
        method: 'POST',
      }),

    // Add a new task
    addTask: (projectName, { prompt, title, description, priority, dependencies }) =>
      authenticatedFetch(`/api/taskmaster/add-task/${projectName}`, {
        method: 'POST',
        body: JSON.stringify({ prompt, title, description, priority, dependencies }),
      }),

    // Parse PRD to generate tasks
    parsePRD: (projectName, { fileName, numTasks, append }) =>
      authenticatedFetch(`/api/taskmaster/parse-prd/${projectName}`, {
        method: 'POST',
        body: JSON.stringify({ fileName, numTasks, append }),
      }),

    // Get available PRD templates
    getTemplates: () =>
      authenticatedFetch('/api/taskmaster/prd-templates'),

    // Apply a PRD template
    applyTemplate: (projectName, { templateId, fileName, customizations }) =>
      authenticatedFetch(`/api/taskmaster/apply-template/${projectName}`, {
        method: 'POST',
        body: JSON.stringify({ templateId, fileName, customizations }),
      }),

    // Update a task
    updateTask: (projectName, taskId, updates) =>
      authenticatedFetch(`/api/taskmaster/update-task/${projectName}/${taskId}`, {
        method: 'PUT',
        body: JSON.stringify(updates),
      }),
  },

  // Browse filesystem for project suggestions
  browseFilesystem: (dirPath = null) => {
    const params = new URLSearchParams();
    if (dirPath) params.append('path', dirPath);

    return authenticatedFetch(`/api/browse-filesystem?${params}`);
  },

  createFolder: (folderPath) =>
    authenticatedFetch('/api/create-folder', {
      method: 'POST',
      body: JSON.stringify({ path: folderPath }),
    }),

  // User endpoints
  user: {
    gitConfig: () => authenticatedFetch('/api/user/git-config'),
    updateGitConfig: (gitName, gitEmail) =>
      authenticatedFetch('/api/user/git-config', {
        method: 'POST',
        body: JSON.stringify({ gitName, gitEmail }),
      }),
    onboardingStatus: () => authenticatedFetch('/api/user/onboarding-status'),
    runtimeStatus: () => authenticatedFetch('/api/user/runtime-status'),
    retryGateway: () => authenticatedFetch('/api/user/runtime/gateway/retry', {
      method: 'POST',
    }),
    completeOnboarding: () =>
      authenticatedFetch('/api/user/complete-onboarding', {
        method: 'POST',
      }),
  },

  // Generic GET method for any endpoint
  get: (endpoint) => authenticatedFetch(`/api${endpoint}`),

  // Generic POST method for any endpoint
  post: (endpoint, body) => authenticatedFetch(`/api${endpoint}`, {
    method: 'POST',
    ...(body instanceof FormData ? { body } : { body: JSON.stringify(body) }),
  }),

  // Generic PUT method for any endpoint
  put: (endpoint, body) => authenticatedFetch(`/api${endpoint}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  }),

  // Generic DELETE method for any endpoint
  delete: (endpoint, options = {}) => authenticatedFetch(`/api${endpoint}`, {
    method: 'DELETE',
    ...options,
  }),
};
